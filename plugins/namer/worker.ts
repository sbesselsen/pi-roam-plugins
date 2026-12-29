// The worker facet: names a session from its first prompt with a short model-written title, right as the session's
// first request is prepared. An always-installed extension's `beforeRequest` hook of the main conversation reads the
// first input (the same said text the sessions plugin names a session from) and starts the naming in the background.
// The naming waits until the session has that first-message name (the sessions plugin's stand-in naming; a session
// someone or a schedule named never gets it), asks a model for a title of the first message, and renames the session
// through `SessionName` only while its name is still the first-message one. A failed call, a model's empty answer or a
// name changed meanwhile leaves the session's name as it is.

import {
	BACKGROUND_CONTEXT,
	type Context,
	contribute,
	defineFacet,
	reportError,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationKey, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import {
	type Cursor,
	chord,
	defineExtension,
	GenerationTask,
	type HookApi,
	hook,
	type Models,
	WorkerRuntime,
	withChordHost,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, type KnownSettings, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { SessionName } from "./contract.ts";
import { cleanTitle, nameFromFirstMessage, TITLE_SYSTEM_PROMPT, titlePrompt } from "./naming.ts";
import { sessionNamerPlugin } from "./plugin.ts";

/** How many entries one read of the main conversation takes while looking for its first input. */
const PAGE = 20;
/** How long the naming waits for the sessions plugin's first-message name to land. */
const WAIT_FOR_NAME_MS = 5_000;
/** How long the naming call may take before it is dropped (the first-message name stays). */
const TITLE_TIMEOUT_MS = 30_000;
/** The most tokens the title needs: a few words. */
const TITLE_TOKENS = 48;

export default defineFacet((host) => {
	// The settings (which conversation is main, which model it uses) come from a registry: read from an object's
	// `self`, so the extension comes from a host-lifetime object of its own.
	contribute(host, sessionNamerPlugin.id("namer"), (part) => {
		const settings = part.registry(SessionSettings);
		const runtime = part.registry(WorkerRuntime);
		// The plugin's life on this worker, which the naming runs under (it ends the background work when the plugin or
		// the worker goes).
		let lifetime: Context = BACKGROUND_CONTEXT;
		part.onLive(
			(ctx) =>
				new Promise<void>((resolve) => {
					lifetime = ctx;
					if (ctx.abortSignal?.aborted === true) resolve();
					else ctx.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
				}),
		);
		// One naming per worker's life: the first request of the main conversation asks once.
		let asked = false;
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: sessionNamerPlugin.id("namer"),
				hooks: [
					hook(GenerationTask, {
						beforeRequest: async (_request, api, context) => {
							const now = settings.value;
							if (now === undefined || now === null || !now.known || now.ended) return;
							const key = conversationKey(api.conversationId);
							if (key !== now.main || asked) return;
							asked = true;
							let said: string;
							try {
								said = await firstSaid(api, context);
							} catch (error) {
								reportError("namer: reading the first prompt", error, context);
								return;
							}
							if (said.trim() === "") return;
							// In the background: the answer never waits for a title.
							void nameSession(now, key, said, api, runtime, lifetime);
						},
					}),
				],
			}),
		]);
	});
});

/** The said text of the main conversation's first input, reading its entries oldest first; `""` when it says none. */
async function firstSaid(api: Pick<HookApi, "entries">, context: Context): Promise<string> {
	let cursor: Cursor | undefined;
	do {
		const page = await api.entries({ order: "ascending" }, PAGE, cursor, context);
		for (const entry of page.items) {
			if (inputAuthor(entry) === undefined) continue;
			const content = entry.model?.[0]?.content;
			// An input entry's first model message is its user message, always parts: the sender block, the said text,
			// the expansions (as the sessions plugin's `saidOf` reads it).
			if (content === undefined || typeof content === "string") return "";
			return saidParts<{ readonly type: string; readonly text?: string }>(content, entry)[0]?.text ?? "";
		}
		cursor = page.next;
	} while (cursor !== undefined);
	return "";
}

/** Names the session from `said` once its first-message name landed (see the file's head). */
async function nameSession(
	settings: KnownSettings,
	key: ConversationKey,
	said: string,
	api: Pick<HookApi, "models">,
	runtime: { readonly value: WorkerRuntime },
	lifetime: Context,
): Promise<void> {
	const raw = nameFromFirstMessage(said);
	if (raw === "") return;
	const { context: base, cancel } = withCancel(lifetime);
	const context = withChordHost(runtime.value.host, base);
	try {
		// Wait until the session has the name the first message gives (the sessions plugin's stand-in naming).
		const ready = await chord(async (ctx) => {
			const held = await ctx.get(SessionName, {});
			try {
				return await held.waitForName({ expected: raw, waitMs: WAIT_FOR_NAME_MS }, ctx);
			} finally {
				held.release();
			}
		}, context);
		if (!ready.matches) return;
		const model = modelFor(api.models, settings, key);
		if (model === undefined) return;
		const answer = await api.models.completeSimple(
			model,
			{
				systemPrompt: TITLE_SYSTEM_PROMPT,
				messages: [{ role: "user", content: titlePrompt(said), timestamp: Date.now() }],
			},
			{ maxTokens: TITLE_TOKENS, temperature: 0.3, signal: AbortSignal.timeout(TITLE_TIMEOUT_MS) },
		);
		// A provider's error is no throw: the first-message name stays.
		if (answer.stopReason !== "stop") return;
		const name = cleanTitle(textOf(answer.content));
		if (name === "" || name === raw) return;
		await chord(async (ctx) => {
			const held = await ctx.get(SessionName, {});
			try {
				await held.rename({ name, expected: raw }, ctx);
			} finally {
				held.release();
			}
		}, context);
	} catch (error) {
		// The worker or plugin going aborts the naming: nothing to report then.
		if (context.abortSignal?.aborted !== true) reportError("namer: naming the session", error, context);
	} finally {
		cancel();
	}
}

/** The chat model the title call uses: the conversation's own choice, the session's default, else the first offered. */
function modelFor(models: Models, settings: KnownSettings, key: ConversationKey) {
	const choice = settings.conversations.get(key)?.model ?? settings.model;
	if (choice !== null && choice !== undefined) {
		const found = models.getModel(choice.provider, choice.model);
		if (found !== undefined) return found;
	}
	return models.getModels()[0];
}

/** The text parts of an answer's content, joined. */
function textOf(content: readonly { readonly type: string; readonly text?: string }[]): string {
	let text = "";
	for (const part of content) if (part.type === "text" && part.text !== undefined) text += part.text;
	return text;
}
