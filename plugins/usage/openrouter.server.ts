// OpenRouter's remaining account credit through the OpenRouter MCP server. Once a minute the server calls the
// configured "openrouter" MCP server's `execute` tool, which reaches OpenRouter's official `/credits` route:
// remaining credit is `total_credits - total_usage`.

import { setTimeout as delay } from "node:timers/promises";
import {
	type Ctx,
	contribute,
	eq,
	type FacetHost,
	idOf,
	int,
	method,
	nul,
	num,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	queries,
	query,
	reportError,
	str,
	ThingsList,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type McpServerId, McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { OpenRouterCredit, OpenRouterCreditState } from "./contract.ts";
import { usagePlugin } from "./plugin.ts";

/** How often the MCP server is read. */
const POLL_MS = 60_000;
/** The OpenRouter MCP `execute` script: the official `/credits` route, reduced to the remaining credit. */
const QUERY = `
const credits = await openrouter.request({ method: "GET", path: "/credits" });
const c = credits && credits.data && credits.data.data ? credits.data.data : null;
const total = c && typeof c.total_credits === "number" ? c.total_credits : null;
const used = c && typeof c.total_usage === "number" ? c.total_usage : null;
return { remaining: total !== null && used !== null ? Math.max(0, total - used) : null };
`;

/** The latest remaining credit, as one row. */
const CreditRows = usagePlugin.table("or-credit", {
	version: 1,
	columns: { id: str(), remaining: num(), updatedAt: int() },
	key: ["id"],
});

/** The server-local store behind `OpenRouterCredit`: the one row and its writer. */
export const OpenRouterStore = usagePlugin.local("or-store", {
	version: 1,
	params: {},
	members: {
		credit: queries(OpenRouterCreditState, { one: obj({}) }),
		record: method(obj({ remaining: num({ min: 0 }) }), nul()),
	},
});

/** Serves the OpenRouter MCP poller, its store and the owner's live `OpenRouterCredit` object. */
export function serveOpenRouter(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(OpenRouterStore, (_params, self) => {
		const rows = self.table(CreditRows);
		return {
			credit: self.queries(
				rows,
				{ map: (row) => ({ remaining: row.remaining, updatedAt: row.updatedAt }) },
				{ one: (_args: Record<never, never>) => query(CreditRows).where((row) => eq(row.id, "credit")) },
			),
			record: ({ remaining }, ctx) =>
				self.tx(async (tx) => {
					const old = await tx.get(rows, { id: "credit" });
					const next = { remaining, updatedAt: Date.now() };
					if (old === undefined) tx.put(rows, { id: "credit", ...next });
					else tx.update(rows, { id: "credit" }, next);
					return null;
				}, ctx),
		};
	});

	host.serve(
		OpenRouterCredit,
		(_params, _principal, _admitted, self) => {
			const store = self.get(OpenRouterStore, {});
			const rows = self.liveQuery(store.credit.one, {}, { first: 1 });
			return { credit: self.derive([rows], ([{ rows: list }]) => list[0] ?? null) };
		},
		{ admit: admitOwner },
	);

	contribute(host, usagePlugin.id("openrouter-poll"), (self) => {
		self.onLive(async (ctx) => {
			let lastProblem: string | undefined;
			for (;;) {
				if (ctx.abortSignal?.aborted) return;
				try {
					const remaining = await readRemainingCredit(ctx);
					if (remaining !== null) {
						const store = await ctx.get(OpenRouterStore, {});
						await store.record({ remaining }, ctx);
						lastProblem = undefined;
					}
				} catch (error) {
					if (ctx.abortSignal?.aborted) return;
					const problem = error instanceof Error ? error.message : String(error);
					if (problem !== lastProblem) {
						reportError("usage: OpenRouter MCP read failed", error, ctx);
						lastProblem = problem;
					}
				}
				try {
					await delay(POLL_MS, undefined, { signal: ctx.abortSignal });
				} catch {
					return;
				}
			}
		});
	});
}

/**
 * Reads the account's remaining credit through the configured `openrouter` MCP server's `execute` tool; `null` when
 * no such server is listed or the server refuses `execute` or answers no number.
 */
export async function readRemainingCredit(ctx: Ctx<PiRoamPrincipal>): Promise<number | null> {
	const listed = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: McpServerKind.name, from: "" });
	const watch = await listed.list.watch(ctx);
	let server: McpServerId | undefined;
	try {
		for (const row of watch.value.rows) {
			if (row.hidden) continue;
			if (row.name.toLowerCase() !== "openrouter") continue;
			const found = idOf(McpServerKind, row);
			if (found !== undefined) {
				server = found;
				break;
			}
		}
	} finally {
		await watch.stop();
	}
	if (server === undefined) return null;
	const ref = await ctx.get(McpServerKind.contract, { workspace: PI_WORKSPACE, thing: server });
	const use = withTicks(ref, "use");
	if (use === undefined) return null;
	const called = await use.call({ tool: "execute", arguments: { code: QUERY } }, ctx);
	const parsed = parseExecute(called);
	if (parsed === null) return null;
	return finite(parsed.remaining);
}

/** The returned object of an MCP `execute` call: its text content is JSON holding `{ result }`. */
function parseExecute(called: unknown): Record<string, unknown> | null {
	if (called === null || typeof called !== "object") return null;
	const content = (called as { readonly content?: unknown }).content;
	if (Array.isArray(content)) {
		for (const block of content) {
			if (block === null || typeof block !== "object") continue;
			const { type, text } = block as { readonly type?: unknown; readonly text?: unknown };
			if (type !== "text" || typeof text !== "string") continue;
			const value = parseJson(text);
			if (value !== null) return value;
		}
	}
	const structured = (called as { readonly structuredContent?: unknown }).structuredContent;
	return structured !== null && typeof structured === "object" ? (structured as Record<string, unknown>) : null;
}

/** JSON text's object, unwrapping the MCP execute tool's `{ result }`. */
function parseJson(text: string): Record<string, unknown> | null {
	try {
		const value: unknown = JSON.parse(text);
		if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
		const record = value as Record<string, unknown>;
		const inner = record.result;
		return inner !== null && typeof inner === "object" && !Array.isArray(inner)
			? (inner as Record<string, unknown>)
			: record;
	} catch {
		return null;
	}
}

/** A finite non-negative number, else null. */
function finite(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
