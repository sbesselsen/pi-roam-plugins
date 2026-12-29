// The plugin's HTTP and WebSocket side: the one-time entry route that sets the gateway cookie, and the reverse proxy
// to code-server on its loopback port. Every proxy request and socket is checked against the gateway cookie and the
// person's Use on This device at the workspace, live. Responses are streamed; HTML is handed back as `html` so it
// renders inline (and framed by Pi's page), and every response carries Pi's frame-ancestors and same-origin framing.

import { once } from "node:events";
import { request as httpRequest, type IncomingMessage } from "node:http";
import {
	type Context,
	type Ctx,
	checkValue,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	type Reference,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Http, type HttpRequest, type HttpResponse, type WebSocketHandle } from "@earendil-works/pi-roam/v1/server";
import { BODY_LIMIT } from "./manager.ts";
import {
	cookieName,
	cookiePath,
	ENTER_PATH,
	PROXY_SEGMENT,
	proxyBaseRaw,
	VscodeHost,
	WORKSPACE_PATH,
} from "./own.server.ts";
import { vscodePlugin } from "./plugin.ts";

type Service = Reference<typeof VscodeHost>;

/** Serves the proxy's routes and sockets on `host`. */
export function serveProxy(host: FacetHost<PiRoamPrincipal>): void {
	const methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;
	const routes: Record<
		string,
		{ readonly public: true; readonly handler: (request: HttpRequest, ctx: Ctx) => Promise<HttpResponse> }
	> = {
		[`GET ${ENTER_PATH}/:token`]: { public: true, handler: enterRoute },
		[`GET ${WORKSPACE_PATH}/:workspace/${PROXY_SEGMENT}`]: { public: true, handler: rootRedirect },
	};
	for (const method of methods) {
		routes[`${method} ${WORKSPACE_PATH}/:workspace/${PROXY_SEGMENT}/*`] = { public: true, handler: proxyRoute };
	}
	contribute(host, vscodePlugin.id("http"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes,
			maxPayload: 64 * 1024 * 1024,
			sockets: {
				[`${WORKSPACE_PATH}/:workspace/${PROXY_SEGMENT}/*`]: { public: true, handler: proxySocket },
			},
		});
	});
}

/** The one-time entry route: redeems its token, checks access and sets the workspace's gateway cookie. */
async function enterRoute(request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	const token = request.params.token;
	if (token === undefined || token === "") return refused(400);
	const service = await ctx.get(VscodeHost, {});
	const entry = await service.redeem(token, ctx);
	if (entry === null) return refused(403, "This VS Code sign-in link expired. Open VS Code again.");
	if (!(await service.usable({ principal: entry.principal, workspace: entry.workspace }, ctx)))
		return refused(403, "You may not use VS Code here.");
	const { gateway } = await service.session({ principal: entry.principal, workspace: entry.workspace }, ctx);
	const attrs = [
		`${cookieName(entry.workspace)}=${gateway}`,
		`Path=${cookiePath(entry.workspace)}`,
		"HttpOnly",
		"SameSite=Lax",
		"Max-Age=2592000",
	];
	if (request.origin.startsWith("https:")) attrs.push("Secure");
	return {
		kind: "redirect",
		to: entry.target,
		status: 302,
		headers: { "Set-Cookie": attrs.join("; ") },
	};
}

/** `/ed` without its trailing slash: redirect to `/ed/`, keeping the query, after the cookie check. */
async function rootRedirect(request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	const workspace = workspaceOf(request);
	if (workspace === undefined) return refused(400);
	const authorized = await authorize(request, workspace, ctx);
	if (authorized.kind === "refused") return authorized.response;
	const query = request.query.toString();
	return {
		kind: "redirect",
		to: `${proxyBaseRaw(workspace)}/${query === "" ? "" : `?${query}`}`,
		status: 302,
	};
}

/** The authenticated reverse proxy for HTTP requests below `/ed/`. */
async function proxyRoute(request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	const workspace = workspaceOf(request);
	if (workspace === undefined) return refused(400);
	const authorized = await authorize(request, workspace, ctx);
	if (authorized.kind === "refused") return authorized.response;
	let port: number;
	try {
		port = (await authorized.service.ensure({}, ctx)).port;
	} catch (error) {
		return refused(503, error instanceof Error ? error.message : "VS Code is not available.");
	}
	try {
		return await forward(request, ctx, workspace, port);
	} catch (error) {
		return refused(502, error instanceof Error ? error.message : "VS Code did not answer.");
	}
}

/** The workspace route's `:workspace` param, checked against its schema. */
function workspaceOf(request: HttpRequest): WorkspaceId | undefined {
	const asked = request.params.workspace;
	if (asked === undefined || checkValue(WorkspaceId, asked) !== undefined) return undefined;
	return asked as WorkspaceId;
}

/** Whether `request` carries a live gateway cookie for `workspace` whose person may still use VS Code there. */
async function authorize(
	request: HttpRequest,
	workspace: WorkspaceId,
	ctx: Ctx,
): Promise<{ kind: "ok"; service: Service } | { kind: "refused"; response: HttpResponse }> {
	const origin = request.headers.get("origin");
	if (origin !== null && origin !== request.origin) {
		return { kind: "refused", response: refused(403, "VS Code refused a request from another site.") };
	}
	const gateway = cookieValue(request, cookieName(workspace));
	if (gateway === undefined) return { kind: "refused", response: refused(403, "Open VS Code from Pi again.") };
	const service = await ctx.get(VscodeHost, {});
	if (!(await service.authorize({ gateway, workspace }, ctx)))
		return { kind: "refused", response: refused(403, "You may not use VS Code here.") };
	return { kind: "ok", service };
}

/** A refused session's answer. */
function refused(status: number, message?: string): HttpResponse {
	return message === undefined ? { kind: "error", status } : { kind: "error", status, message };
}

/** The gateway cookie's value in `request`, undecoded (its id is base64url). */
function cookieValue(request: HttpRequest, name: string): string | undefined {
	const raw = request.headers.get("cookie");
	if (raw === null) return undefined;
	for (const part of raw.split(";")) {
		const eq = part.indexOf("=");
		if (eq <= 0) continue;
		if (part.slice(0, eq).trim() !== name) continue;
		const value = part.slice(eq + 1).trim();
		return value === "" ? undefined : value;
	}
	return undefined;
}

/** The path and query code-server receives for a proxied request below `workspace`'s `/ed`. */
function upstreamPath(request: HttpRequest): string {
	const root = `${WORKSPACE_PATH}/`;
	const afterRoot = request.path.startsWith(root) ? request.path.slice(root.length) : "";
	const slash = afterRoot.indexOf("/");
	const afterWorkspace = slash === -1 ? "" : afterRoot.slice(slash);
	const prefix = `/${PROXY_SEGMENT}`;
	const rest = afterWorkspace.startsWith(prefix) ? afterWorkspace.slice(prefix.length) || "/" : "/";
	const query = request.query.toString();
	return query === "" ? rest : `${rest}?${query}`;
}

const HOP_BY_HOP = new Set([
	"connection",
	"keep-alive",
	"proxy-authenticate",
	"proxy-authorization",
	"te",
	"trailer",
	"transfer-encoding",
	"upgrade",
]);

/** Forwards `request` to code-server at `port` and maps its answer to a Pi Roam response. */
async function forward(request: HttpRequest, ctx: Ctx, workspace: WorkspaceId, port: number): Promise<HttpResponse> {
	const path = upstreamPath(request);
	const headers: Record<string, string> = {};
	for (const [name, value] of request.headers) {
		const lower = name.toLowerCase();
		if (HOP_BY_HOP.has(lower)) continue;
		if (
			lower === "accept-encoding" ||
			lower === "cookie" ||
			lower === "authorization" ||
			lower === "content-length" ||
			lower === "if-none-match" ||
			lower === "if-modified-since" ||
			lower === "range"
		)
			continue;
		headers[lower] = value;
	}
	const upstream = httpRequest({
		host: "127.0.0.1",
		port,
		path,
		method: request.method,
		headers,
	});
	const responsePromise = new Promise<IncomingMessage>((resolve, reject) => {
		upstream.once("response", resolve);
		upstream.once("error", reject);
	});
	const onAbort = () => upstream.destroy();
	ctx.abortSignal?.addEventListener("abort", onAbort, { once: true });

	let bodyFailure: unknown;
	const hasBody = request.method !== "GET" && request.method !== "HEAD";
	if (hasBody) {
		void (async () => {
			try {
				for await (const chunk of request.body(BODY_LIMIT)) {
					if (!upstream.write(chunk)) await once(upstream, "drain");
				}
				upstream.end();
			} catch (error) {
				bodyFailure = error;
				upstream.destroy();
			}
		})();
	} else {
		upstream.end();
	}

	let response: IncomingMessage;
	try {
		response = await responsePromise;
	} catch (error) {
		ctx.abortSignal?.removeEventListener("abort", onAbort);
		if (bodyFailure !== undefined) throw bodyFailure;
		throw error;
	}
	ctx.abortSignal?.removeEventListener("abort", onAbort);
	return answerOf(response, request, ctx, workspace);
}

/** Maps code-server's response to a Pi Roam `HttpResponse`, streaming a non-HTML body. */
async function answerOf(
	response: IncomingMessage,
	request: HttpRequest,
	ctx: Ctx,
	workspace: WorkspaceId,
): Promise<HttpResponse> {
	const status = response.statusCode ?? 502;
	const upstream = response.headers;
	const headers: Record<string, string | readonly string[]> = {};
	for (const [name, value] of Object.entries(upstream) as [string, string | string[] | undefined][]) {
		if (value === undefined) continue;
		if (HOP_BY_HOP.has(name)) continue;
		if (
			name === "content-encoding" ||
			name === "content-length" ||
			name === "content-security-policy" ||
			name === "set-cookie" ||
			name === "x-frame-options" ||
			name === "location"
		)
			continue;
		headers[name] = value;
	}
	const cookies = upstream["set-cookie"];
	if (cookies !== undefined && cookies.length > 0)
		headers["set-cookie"] = cookies.map((cookie) => rewriteCookie(cookie, cookiePath(workspace)));
	const cspHeader = upstream["content-security-policy"];
	const upstreamCsp = Array.isArray(cspHeader) ? cspHeader.join("; ") : cspHeader;
	const ancestors = `frame-ancestors 'self'${request.framer === undefined ? "" : ` ${request.framer}`}`;
	headers["content-security-policy"] =
		upstreamCsp === undefined || upstreamCsp === "" ? ancestors : `${upstreamCsp}; ${ancestors}`;
	if (request.framer === undefined) headers["x-frame-options"] = "SAMEORIGIN";

	const contentType = first(upstream["content-type"]) ?? "";
	if (status === 200 && contentType.toLowerCase().startsWith("text/html")) {
		const body = await readWhole(response, ctx);
		return { kind: "html", body, status, headers };
	}
	const location = first(upstream.location);
	if (status >= 300 && status < 400 && location !== undefined) {
		response.resume();
		return {
			kind: "redirect",
			to: location,
			status: status === 303 ? 303 : status === 307 ? 307 : 302,
			headers,
		};
	}
	if (status === 204 || status === 205 || status === 304) {
		response.resume();
		return { kind: "error", status, headers };
	}
	if (status >= 200 && status < 300) {
		const lengthHeader = first(upstream["content-length"]);
		const size = lengthHeader !== undefined && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : undefined;
		const read = bodyReader(response, ctx);
		return {
			kind: "bytes",
			mime: contentType === "" ? "application/octet-stream" : contentType,
			...(size === undefined ? {} : { size }),
			read,
			headers,
		};
	}
	const plainHeaders = { ...headers };
	delete (plainHeaders as Record<string, unknown>)["content-type"];
	response.resume();
	return { kind: "error", status, headers: plainHeaders };
}

function first(value: string | string[] | undefined): string | undefined {
	return Array.isArray(value) ? value[0] : value;
}

/** Rewrites a code-server cookie to Pi's scope path, keeping it host-only. */
function rewriteCookie(cookie: string, path: string): string {
	const cleaned = cookie.replace(/;\s*path=[^;]*/gi, "").replace(/;\s*domain=[^;]*/gi, "");
	return `${cleaned}; Path=${path}`;
}

/** Reads a whole (HTML) response body as text. */
function readWhole(response: IncomingMessage, ctx: Ctx): Promise<string> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		const onAbort = () => response.destroy(new Error("aborted"));
		ctx.abortSignal?.addEventListener("abort", onAbort, { once: true });
		response.on("data", (chunk: Buffer) => chunks.push(chunk));
		response.once("end", () => {
			ctx.abortSignal?.removeEventListener("abort", onAbort);
			resolve(Buffer.concat(chunks).toString("utf8"));
		});
		response.once("error", (error) => {
			ctx.abortSignal?.removeEventListener("abort", onAbort);
			reject(error);
		});
		response.resume();
	});
}

/** A pull-based reader of a response body for a `bytes` answer (sequential; Chord's reads ignore ranges). */
function bodyReader(
	response: IncomingMessage,
	ctx: Ctx,
): (offset: number, length: number, readCtx: Context) => Promise<Uint8Array> {
	let buffer: Buffer = Buffer.alloc(0);
	let ended = false;
	let failure: unknown;
	const waiting: (() => void)[] = [];
	const wake = () => {
		for (const resolve of waiting.splice(0)) resolve();
	};
	response.pause();
	response.on("data", (chunk: Buffer) => {
		buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);
		response.pause();
		wake();
	});
	response.once("end", () => {
		ended = true;
		wake();
	});
	response.once("error", (error) => {
		failure = error;
		wake();
	});
	const onAbort = () => {
		failure = new Error("aborted");
		response.destroy();
		wake();
	};
	ctx.abortSignal?.addEventListener("abort", onAbort, { once: true });
	return async (_offset, length) => {
		for (;;) {
			if (failure !== undefined) throw failure;
			if (buffer.length >= length) {
				const out = new Uint8Array(buffer.subarray(0, length));
				buffer = buffer.subarray(length);
				if (buffer.length < 262_144 && !ended) response.resume();
				if (ended && buffer.length === 0) ctx.abortSignal?.removeEventListener("abort", onAbort);
				return out;
			}
			if (ended) {
				const out = new Uint8Array(buffer);
				buffer = Buffer.alloc(0);
				ctx.abortSignal?.removeEventListener("abort", onAbort);
				return out;
			}
			await new Promise<void>((resolve) => {
				waiting.push(resolve);
				response.resume();
			});
		}
	};
}

/** The authenticated WebSocket proxy: bridges the browser's socket to code-server's, checking access as it runs. */
async function proxySocket(socket: WebSocketHandle, request: HttpRequest, ctx: Ctx): Promise<void> {
	const origin = request.headers.get("origin");
	if (origin !== null && origin !== request.origin) {
		socket.close(4403, "forbidden");
		return;
	}
	const workspace = workspaceOf(request);
	if (workspace === undefined) {
		socket.close(4403, "forbidden");
		return;
	}
	const gateway = cookieValue(request, cookieName(workspace));
	if (gateway === undefined) {
		socket.close(4403, "forbidden");
		return;
	}
	const service = await ctx.get(VscodeHost, {});
	const allowed = await service.authorize({ gateway, workspace }, ctx);
	if (!allowed) {
		socket.close(4403, "forbidden");
		return;
	}
	let port: number;
	try {
		port = (await service.ensure({}, ctx)).port;
	} catch {
		socket.close(1011, "unavailable");
		return;
	}
	const path = upstreamPath(request);
	const upstream = new WebSocket(`ws://127.0.0.1:${port}${path}`);
	upstream.binaryType = "arraybuffer";

	let closed = false;
	let opened = false;
	let checking = false;
	const queue: { readonly data: string | Uint8Array; readonly isBinary: boolean }[] = [];
	let queuedBytes = 0;
	let timer: ReturnType<typeof setInterval> | undefined;
	const cleanup = () => {
		if (timer !== undefined) clearInterval(timer);
	};
	const closeBoth = (code: number, reason: string) => {
		if (closed) return;
		closed = true;
		cleanup();
		try {
			socket.close(code, reason);
		} catch {}
		try {
			upstream.close(code, reason);
		} catch {}
	};
	const sendUpstream = (message: { readonly data: string | Uint8Array; readonly isBinary: boolean }) => {
		if (message.isBinary) upstream.send(message.data as Uint8Array<ArrayBuffer>);
		else upstream.send(message.data as string);
	};
	timer = setInterval(() => {
		if (closed || checking) return;
		checking = true;
		void service.authorize({ gateway, workspace }, ctx).then(
			(ok) => {
				checking = false;
				if (!ok) closeBoth(4403, "forbidden");
			},
			() => {
				checking = false;
				closeBoth(4403, "forbidden");
			},
		);
	}, 2_000);
	socket.on("message", (data, isBinary) => {
		if (closed) return;
		const message = isBinary ? { data: rawBytes(data), isBinary: true } : { data: rawString(data), isBinary: false };
		if (!opened || upstream.readyState !== WebSocket.OPEN) {
			queuedBytes += typeof message.data === "string" ? message.data.length : message.data.byteLength;
			if (queuedBytes > 1_048_576) {
				closeBoth(1013, "too much");
				return;
			}
			queue.push(message);
			return;
		}
		sendUpstream(message);
	});
	upstream.addEventListener("open", () => {
		if (closed) return;
		opened = true;
		for (const message of queue.splice(0)) sendUpstream(message);
	});
	upstream.addEventListener("message", (event) => {
		if (closed || socket.readyState !== socket.OPEN) return;
		const data = event.data;
		if (typeof data === "string") {
			socket.send(data, { binary: false });
		} else if (data instanceof ArrayBuffer) {
			socket.send(new Uint8Array(data), { binary: true });
		} else if (ArrayBuffer.isView(data)) {
			socket.send(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), { binary: true });
		}
	});
	upstream.addEventListener("error", () => {
		closeBoth(1011, "upstream failed");
	});
	upstream.addEventListener("close", (event) => {
		if (closed) return;
		closed = true;
		cleanup();
		const safe = event.code >= 1000 && event.code <= 4999 ? event.code : 1000;
		try {
			socket.close(safe, event.reason.slice(0, 120));
		} catch {}
	});
	socket.once("close", () => {
		if (closed) return;
		closed = true;
		cleanup();
		try {
			upstream.close();
		} catch {}
	});
}

/** Binary data of a WebSocket message from ws's forms as bytes. */
function rawBytes(data: unknown): Uint8Array<ArrayBuffer> {
	let bytes: Uint8Array;
	if (data instanceof ArrayBuffer) {
		bytes = new Uint8Array(data);
	} else if (ArrayBuffer.isView(data)) {
		bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
	} else if (Array.isArray(data)) {
		const parts = data as Uint8Array[];
		const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
		bytes = new Uint8Array(total);
		let at = 0;
		for (const part of parts) {
			const view = new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
			bytes.set(view, at);
			at += view.byteLength;
		}
	} else if (typeof data === "string") {
		bytes = new TextEncoder().encode(data);
	} else {
		bytes = new Uint8Array(0);
	}
	const out = new Uint8Array(new ArrayBuffer(bytes.byteLength));
	out.set(bytes);
	return out;
}

/** Text of a WebSocket message from ws's forms. */
function rawString(data: unknown): string {
	if (typeof data === "string") return data;
	return new TextDecoder().decode(rawBytes(data));
}
