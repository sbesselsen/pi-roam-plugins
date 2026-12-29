// The code-server install and process on This device, and the browser's gateway sessions for the proxy. The server
// facet owns one manager for the plugin's life; its child stops when the facet unloads, and a stale pid left by a
// crashed server is stopped on the next start. code-server listens on a free loopback port only; the browser reaches
// it only through the plugin's authenticated HTTP and WebSocket routes.

import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { constants, createWriteStream } from "node:fs";
import { access, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { delimiter, dirname, join } from "node:path";
import type { PiRoamPrincipal, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { VscodeStatus } from "./contract.ts";

/** How long a one-time entry token lasts. */
const ENTRY_MS = 60_000;

/** How long a gateway session lives after its last request. */
const GATEWAY_MS = 30 * 24 * 60 * 60 * 1000;

/** How long `authorize` trusts its last access check for a gateway. */
export const ACCESS_CHECK_MS = 1_000;

/** The maximum request body proxied to code-server (code-server's own uploads may be large). */
export const BODY_LIMIT = 1024 * 1024 * 1024;

/** A one-time entry token's payload. */
export type Entry = {
	readonly principal: PiRoamPrincipal;
	readonly workspace: WorkspaceId;
	readonly target: string;
	readonly expiresAt: number;
};

/** A browser's gateway session: one person, one place, and its last access check. */
export type Gateway = {
	readonly id: string;
	readonly principal: PiRoamPrincipal;
	readonly workspace: WorkspaceId;
	readonly createdAt: number;
	lastUsedAt: number;
	checkedAt: number;
	allowed: boolean;
};

/** How often the running code-server process group's CPU and memory are sampled. */
const SAMPLE_MS = 2_000;

/** Linux's `USER_HZ`, the unit of the times in `/proc/<pid>/stat`. */
const CLOCK_TICKS = 100;

/** The status before anything is looked up. */
export const INITIAL_STATUS: VscodeStatus = {
	installed: false,
	installing: false,
	received: 0,
	total: 0,
	version: "",
	binary: "",
	running: false,
	cpuPercent: 0,
	memoryBytes: 0,
	error: "",
};

/** The code-server manager of one server facet's life. */
export class Manager {
	readonly #home: string;
	readonly #installRoot: string;
	readonly #setStatus: (status: VscodeStatus) => void;
	#status: VscodeStatus = INITIAL_STATUS;
	#binary = "";
	#child: ChildProcess | undefined;
	#port: number | undefined;
	#starting: Promise<number> | undefined;
	#stoppingChild: Promise<void> | undefined;
	#stopping = false;
	#installing = false;
	#sampler: ReturnType<typeof setInterval> | undefined;
	#lastTicks: { readonly ticks: number; readonly at: number } | undefined;
	#logs: string[] = [];
	#entries = new Map<string, Entry>();
	#gateways = new Map<string, Gateway>();

	constructor(home: string, setStatus: (status: VscodeStatus) => void) {
		this.#home = home;
		this.#installRoot = join(home, ".local", "share", "pi-vscode");
		this.#setStatus = setStatus;
	}

	/** Finds an existing code-server (or our own install) and stops a stale process left by a crashed server. */
	async init(): Promise<void> {
		await this.#stopStale();
		const found = await this.#findBinary();
		if (found !== undefined) {
			this.#binary = found.binary;
			this.#patch({ installed: true, version: found.version, binary: found.binary, error: "" });
		} else {
			this.#binary = "";
			this.#patch({ installed: false, version: "", binary: "" });
		}
	}

	/** Looks for code-server again (on PATH, in common folders, or our own install), updating the status. */
	async rescan(): Promise<boolean> {
		const found = await this.#findBinary();
		if (found !== undefined) {
			this.#binary = found.binary;
			this.#patch({ installed: true, version: found.version, binary: found.binary, error: "" });
			return true;
		}
		if (this.#binary !== "") {
			this.#binary = "";
			this.#patch({ installed: false, version: "", binary: "" });
		}
		return false;
	}

	/** Starts installing code-server if it is not already found; answers whether an install started. */
	install(): boolean {
		if (this.#installing) return false;
		if (this.#binary !== "") return false;
		this.#installing = true;
		this.#patch({ installing: true, received: 0, total: 0, error: "" });
		void this.#doInstall().finally(() => {
			this.#installing = false;
			this.#patch({ installing: false });
		});
		return true;
	}

	/** The port of the running code-server, starting it if needed. */
	async ensure(): Promise<number> {
		if (this.#stoppingChild !== undefined) await this.#stoppingChild;
		if (this.#child !== undefined && this.#child.exitCode === null && this.#port !== undefined) return this.#port;
		if (this.#starting !== undefined) return this.#starting;
		this.#starting = this.#start().finally(() => {
			this.#starting = undefined;
		});
		return this.#starting;
	}

	/** Stops code-server for a person's Stop button, keeping the browser's gateway sessions. */
	async stopServer(): Promise<void> {
		if (this.#starting !== undefined) await this.#starting.catch(() => {});
		if (this.#stoppingChild !== undefined) await this.#stoppingChild;
		const stopping = this.#stopChild();
		this.#stoppingChild = stopping;
		try {
			await stopping;
		} finally {
			if (this.#stoppingChild === stopping) this.#stoppingChild = undefined;
		}
	}

	/** Stops and starts code-server again for a person's Restart (or Start) button. */
	async restartServer(): Promise<void> {
		await this.stopServer();
		await this.ensure();
	}

	/** Stops code-server and forgets the browser's gateway sessions (the plugin unloading or the server stopping). */
	async stop(): Promise<void> {
		this.#stopping = true;
		await this.stopServer();
		this.#entries.clear();
		this.#gateways.clear();
		this.#patch({ running: false, cpuPercent: 0, memoryBytes: 0 });
	}

	/** Stops a child process, killing its group; the exit handler does not report it as a crash. */
	async #stopChild(): Promise<void> {
		const child = this.#child;
		if (child === undefined) return;
		this.#child = undefined;
		this.#port = undefined;
		if (child.exitCode === null) {
			const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
			killTree(child, "SIGTERM");
			await Promise.race([exited, delay(2_000)]);
			if (child.exitCode === null) killTree(child, "SIGKILL");
			await Promise.race([exited, delay(1_000)]);
		}
		await rm(this.#pidFile(), { force: true }).catch(() => {});
		this.#stopSampling();
		this.#patch({ running: false, cpuPercent: 0, memoryBytes: 0 });
	}

	/** A one-time entry token for `target`, bound to `principal` and `workspace`. */
	grant(principal: PiRoamPrincipal, workspace: WorkspaceId, target: string): string {
		this.#sweep();
		const token = randomBytes(24).toString("base64url");
		this.#entries.set(token, { principal, workspace, target, expiresAt: Date.now() + ENTRY_MS });
		return token;
	}

	/** Redeems a one-time entry token; `null` when unknown or expired. */
	redeem(token: string): Entry | null {
		this.#sweep();
		const entry = this.#entries.get(token);
		if (entry === undefined) return null;
		this.#entries.delete(token);
		if (entry.expiresAt < Date.now()) return null;
		const { principal, workspace, target, expiresAt } = entry;
		return { principal, workspace, target, expiresAt };
	}

	/** Starts a gateway session for `principal` at `workspace`; returns its id (the cookie's value). */
	session(principal: PiRoamPrincipal, workspace: WorkspaceId): string {
		this.#sweep();
		const id = randomBytes(24).toString("base64url");
		const now = Date.now();
		this.#gateways.set(id, {
			id,
			principal,
			workspace,
			createdAt: now,
			lastUsedAt: now,
			checkedAt: 0,
			allowed: false,
		});
		return id;
	}

	/** Gateway `id` if live, bound to `workspace`; touches its use. */
	gateway(id: string, workspace: WorkspaceId): Gateway | undefined {
		this.#sweep();
		const gateway = this.#gateways.get(id);
		if (gateway === undefined || gateway.workspace !== workspace) return undefined;
		gateway.lastUsedAt = Date.now();
		return gateway;
	}

	/** Forgets gateway `id` (for a denial that should not be retried blindly). */
	forget(id: string): void {
		this.#gateways.delete(id);
	}

	/** A short tail of code-server's output for an error. */
	logTail(): string {
		return this.#logs.slice(-8).join("\n");
	}

	#patch(part: Partial<VscodeStatus>): void {
		this.#status = { ...this.#status, ...part };
		this.#setStatus(this.#status);
	}

	#pidFile(): string {
		return join(this.#installRoot, "code-server.pid");
	}

	async #stopStale(): Promise<void> {
		const pidFile = this.#pidFile();
		try {
			const pid = Number((await readFile(pidFile, "utf8")).trim());
			if (Number.isSafeInteger(pid) && pid > 0 && pid !== process.pid) {
				if (process.platform === "linux") {
					const cmdline = await readFile(`/proc/${pid}/cmdline`, "utf8").catch(() => "");
					if (cmdline.includes("code-server") || cmdline.includes("server-main.js")) {
						try {
							process.kill(-pid, "SIGTERM");
						} catch {
							try {
								process.kill(pid, "SIGTERM");
							} catch {}
						}
					}
				} else {
					try {
						process.kill(-pid, "SIGTERM");
					} catch {
						try {
							process.kill(pid, "SIGTERM");
						} catch {}
					}
				}
			}
		} catch {}
		await rm(pidFile, { force: true }).catch(() => {});
	}

	async #findBinary(): Promise<{ binary: string; version: string } | undefined> {
		const candidates: string[] = [];
		if (process.env.PI_VSCODE_SERVER) candidates.push(process.env.PI_VSCODE_SERVER);
		if (process.env.CODE_SERVER) candidates.push(process.env.CODE_SERVER);
		candidates.push(...(await this.#installedBinaries()));
		const names =
			process.platform === "win32" ? ["code-server.cmd", "code-server.exe", "code-server"] : ["code-server"];
		for (const dir of (process.env.PATH ?? "").split(delimiter)) {
			if (dir === "") continue;
			for (const name of names) candidates.push(join(dir, name));
		}
		candidates.push(
			join(this.#home, ".local", "bin", "code-server"),
			"/usr/local/bin/code-server",
			"/opt/homebrew/bin/code-server",
		);
		for (const candidate of candidates) {
			if (!(await isExecutable(candidate))) continue;
			const version = await versionOf(candidate);
			return { binary: candidate, version };
		}
		return undefined;
	}

	async #installedBinaries(): Promise<string[]> {
		try {
			const real = await realpath(join(this.#installRoot, "code-server")).catch(() => "");
			if (real === "") return [];
			const bin = join(real, "bin");
			const names =
				process.platform === "win32" ? ["code-server.cmd", "code-server.exe", "code-server"] : ["code-server"];
			return names.map((name) => join(bin, name));
		} catch {
			return [];
		}
	}

	async #doInstall(): Promise<void> {
		let tmpTar = "";
		let tmpDir = "";
		try {
			const release = await this.#latestRelease();
			await mkdir(this.#installRoot, { recursive: true });
			const suffix = randomBytes(6).toString("hex");
			tmpTar = join(this.#installRoot, `download-${suffix}.tar.gz`);
			tmpDir = join(this.#installRoot, `extract-${suffix}`);
			const response = await fetch(release.url, { headers: { "User-Agent": "pi-roam-vscode-plugin" } });
			if (!response.ok || response.body === null)
				throw new Error(`The code-server download failed (HTTP ${response.status}).`);
			const total = Number(response.headers.get("content-length")) || 0;
			let received = 0;
			let lastReport = 0;
			const out = createWriteStream(tmpTar);
			const finished = new Promise<void>((resolve, reject) => {
				out.once("finish", () => resolve());
				out.once("error", (error) => reject(error));
			});
			try {
				const body = response.body as unknown as AsyncIterable<Uint8Array>;
				for await (const chunk of body) {
					received += chunk.byteLength;
					if (!out.write(chunk)) await once(out, "drain");
					const now = Date.now();
					if (now - lastReport > 400) {
						lastReport = now;
						this.#patch({ received, total });
					}
				}
				out.end();
				await finished;
			} catch (error) {
				out.destroy();
				throw error;
			}
			await mkdir(tmpDir, { recursive: true });
			await run("tar", ["-xzf", tmpTar, "-C", tmpDir, "--strip-components=1"]);
			const binNames =
				process.platform === "win32" ? ["code-server.cmd", "code-server.exe", "code-server"] : ["code-server"];
			let binName = "";
			for (const name of binNames) {
				if (await isExecutable(join(tmpDir, "bin", name))) {
					binName = name;
					break;
				}
			}
			if (binName === "") throw new Error("The code-server archive had no runnable bin/code-server.");
			const target = join(this.#installRoot, "code-server");
			await rm(target, { recursive: true, force: true });
			await rename(tmpDir, target);
			tmpDir = "";
			const binary = join(target, "bin", binName);
			const version = await versionOf(binary);
			this.#binary = binary;
			this.#patch({
				installed: true,
				installing: false,
				received,
				total: total || received,
				version,
				binary,
				error: "",
			});
		} catch (error) {
			this.#patch({
				installing: false,
				error: error instanceof Error ? error.message : String(error),
			});
		} finally {
			if (tmpTar !== "") await rm(tmpTar, { force: true }).catch(() => {});
			if (tmpDir !== "") await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
		}
	}

	async #latestRelease(): Promise<{ url: string; version: string }> {
		const response = await fetch("https://api.github.com/repos/coder/code-server/releases/latest", {
			headers: { "User-Agent": "pi-roam-vscode-plugin", Accept: "application/vnd.github+json" },
		});
		if (!response.ok) throw new Error(`GitHub answered HTTP ${response.status} for the code-server release.`);
		const release = (await response.json()) as {
			readonly tag_name?: unknown;
			readonly assets?: readonly { readonly name?: unknown; readonly browser_download_url?: unknown }[];
		};
		const tag = typeof release.tag_name === "string" ? release.tag_name : "";
		const version = tag.replace(/^v/, "");
		const platform =
			process.platform === "linux"
				? "linux"
				: process.platform === "darwin"
					? "macos"
					: process.platform === "win32"
						? "windows"
						: "";
		const arch =
			process.arch === "x64" ? "amd64" : process.arch === "arm64" ? "arm64" : process.arch === "arm" ? "armv7l" : "";
		const name = `code-server-${version}-${platform}-${arch}.tar.gz`;
		const asset = (release.assets ?? []).find((one) => one.name === name);
		if (asset === undefined || typeof asset.browser_download_url !== "string")
			throw new Error(`code-server ${version} has no build for ${platform}/${arch} (${name}).`);
		return { url: asset.browser_download_url, version };
	}

	async #start(): Promise<number> {
		if (this.#binary === "" || !(await isExecutable(this.#binary))) {
			const found = await this.#findBinary();
			if (found === undefined) throw new Error("code-server is not installed.");
			this.#binary = found.binary;
			this.#patch({ installed: true, version: found.version, binary: found.binary, error: "" });
		}
		const port = await freePort();
		const args = [
			"--bind-addr",
			`127.0.0.1:${port}`,
			"--auth",
			"none",
			"--disable-telemetry",
			"--disable-update-check",
			"--disable-proxy",
			"--disable-workspace-trust",
			"--disable-getting-started-override",
			"--ignore-last-opened",
			"--trusted-origins",
			"*",
			"--vscode-option",
			"disable-websocket-compression",
		];
		const child = spawn(this.#binary, args, {
			cwd: this.#home,
			env: { ...process.env, HOME: this.#home },
			stdio: ["ignore", "pipe", "pipe"],
			windowsHide: true,
			detached: process.platform !== "win32",
		});
		this.#child = child;
		this.#port = port;
		this.#stopping = false;
		this.#logs = [];
		child.stdout?.on("data", (chunk: Buffer) => this.#pushLog(chunk.toString()));
		child.stderr?.on("data", (chunk: Buffer) => this.#pushLog(chunk.toString()));
		child.once("error", (error) => {
			if (this.#child === child) {
				this.#child = undefined;
				this.#port = undefined;
				this.#stopSampling();
				this.#patch({ running: false, cpuPercent: 0, memoryBytes: 0, error: error.message });
			}
		});
		child.once("exit", (code, signal) => {
			if (this.#child !== child) return;
			this.#child = undefined;
			this.#port = undefined;
			void rm(this.#pidFile(), { force: true }).catch(() => {});
			// A crashed parent can leave its extension host and helpers behind; clean up its group.
			killTree(child, "SIGKILL");
			const tail = this.#logs.slice(-6).join(" ");
			this.#stopSampling();
			this.#patch({
				running: false,
				cpuPercent: 0,
				memoryBytes: 0,
				error: this.#stopping ? "" : `code-server stopped (${code ?? signal ?? "?"}). ${tail}`.trim(),
			});
		});
		await writeFile(this.#pidFile(), `${child.pid ?? ""}\n`).catch(() => {});
		await waitListening(port, child, () => this.#logs.slice(-8).join("\n"));
		this.#patch({ running: true, cpuPercent: 0, memoryBytes: 0, error: "" });
		this.#startSampling();
		return port;
	}

	/** Samples the running child's process group for CPU and memory every `SAMPLE_MS`. */
	#startSampling(): void {
		this.#stopSampling();
		const pid = this.#child?.pid;
		if (pid === undefined) return;
		this.#lastTicks = undefined;
		void this.#sample(pid);
		this.#sampler = setInterval(() => void this.#sample(pid), SAMPLE_MS);
		this.#sampler.unref?.();
	}

	#stopSampling(): void {
		if (this.#sampler !== undefined) {
			clearInterval(this.#sampler);
			this.#sampler = undefined;
		}
		this.#lastTicks = undefined;
	}

	async #sample(pid: number): Promise<void> {
		if (this.#child?.pid !== pid) return;
		const usage = await processGroupUsage(pid);
		if (this.#child?.pid !== pid || !this.#status.running) return;
		if (usage === undefined) {
			this.#patch({ cpuPercent: 0, memoryBytes: 0 });
			return;
		}
		const now = Date.now();
		let cpuPercent = this.#status.cpuPercent;
		if (usage.ticks !== undefined) {
			const last = this.#lastTicks;
			this.#lastTicks = { ticks: usage.ticks, at: now };
			if (last !== undefined && now > last.at) {
				const seconds = (now - last.at) / 1000;
				const delta = Math.max(0, usage.ticks - last.ticks);
				cpuPercent = round1((delta / CLOCK_TICKS / seconds) * 100);
			} else {
				cpuPercent = 0;
			}
		} else if (usage.cpuPercent !== undefined) {
			cpuPercent = round1(usage.cpuPercent);
		}
		if (this.#status.cpuPercent !== cpuPercent || this.#status.memoryBytes !== usage.memoryBytes) {
			this.#patch({ cpuPercent, memoryBytes: usage.memoryBytes });
		}
	}

	#pushLog(text: string): void {
		for (const line of text.split(/\r?\n/)) {
			if (line.trim() === "") continue;
			this.#logs.push(line);
		}
		if (this.#logs.length > 80) this.#logs.splice(0, this.#logs.length - 80);
	}

	#sweep(): void {
		const now = Date.now();
		for (const [token, entry] of this.#entries) if (entry.expiresAt < now) this.#entries.delete(token);
		for (const [id, gateway] of this.#gateways) if (now - gateway.lastUsedAt > GATEWAY_MS) this.#gateways.delete(id);
	}
}

/** Rounds a percentage to one decimal for the status. */
function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

/**
 * CPU and memory of the process group `pgid` (the detached code-server and every helper it started). On Linux it reads
 * `/proc` and answers counted CPU ticks (`ticks`) for the caller to difference; elsewhere POSIX `ps` answers `%cpu`
 * directly. `undefined` when the platform gives no way to read it.
 */
export async function processGroupUsage(
	pgid: number,
): Promise<{ readonly ticks?: number; readonly cpuPercent?: number; readonly memoryBytes: number } | undefined> {
	if (process.platform === "linux") {
		let entries: string[];
		try {
			entries = await readdir("/proc");
		} catch {
			return undefined;
		}
		let ticks = 0;
		let memoryBytes = 0;
		let found = false;
		for (const entry of entries) {
			if (!/^\d+$/.test(entry)) continue;
			const stat = await readFile(`/proc/${entry}/stat`, "utf8").catch(() => undefined);
			if (stat === undefined) continue;
			const close = stat.lastIndexOf(")");
			if (close < 0 || stat.slice(close + 1, close + 2) !== " ") continue;
			const fields = stat.slice(close + 2).split(" ");
			// After the command: state, ppid, pgrp, …, utime (14th field, index 11 here), stime (15th, index 12).
			if (Number(fields[2]) !== pgid) continue;
			found = true;
			ticks += Number(fields[11] ?? 0) + Number(fields[12] ?? 0);
			const status = await readFile(`/proc/${entry}/status`, "utf8").catch(() => "");
			const rss = /^VmRSS:\s+(\d+)\s+kB$/m.exec(status);
			if (rss !== null) memoryBytes += Number(rss[1]) * 1024;
		}
		return found ? { ticks, memoryBytes } : { ticks: 0, memoryBytes: 0 };
	}
	if (process.platform === "win32") return undefined;
	const output = await new Promise<string>((resolve) => {
		execFile("ps", ["-o", "%cpu=,rss=", "-g", String(pgid)], { windowsHide: true }, (error, stdout) => {
			resolve(error === null ? stdout : "");
		});
	});
	let cpuPercent = 0;
	let memoryBytes = 0;
	for (const line of output.split(/\r?\n/)) {
		const match = /^\s*([\d.]+)\s+(\d+)\s*$/.exec(line);
		if (match === null) continue;
		cpuPercent += Number(match[1]);
		memoryBytes += Number(match[2]) * 1024;
	}
	return { cpuPercent, memoryBytes };
}

/** Signals the code-server process (and on POSIX its own process group: its extension host and helpers). */
function killTree(child: ChildProcess, signal: NodeJS.Signals): void {
	if (process.platform !== "win32" && child.pid !== undefined) {
		try {
			process.kill(-child.pid, signal);
			return;
		} catch {}
	}
	try {
		child.kill(signal);
	} catch {}
}

/** Whether `path` is an executable file. */
async function isExecutable(path: string): Promise<boolean> {
	try {
		const info = await stat(path);
		if (!info.isFile()) return false;
		if (process.platform === "win32") return true;
		await access(path, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

/** The code-server version from its package.json beside the binary, or "". */
async function versionOf(binary: string): Promise<string> {
	try {
		const real = await realpath(binary);
		const pkg = join(dirname(dirname(real)), "package.json");
		const parsed = JSON.parse(await readFile(pkg, "utf8")) as { readonly version?: unknown };
		return typeof parsed.version === "string" ? parsed.version : "";
	} catch {
		return "";
	}
}

/** A free loopback port. */
function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const probe = createServer();
		probe.once("error", reject);
		probe.listen(0, "127.0.0.1", () => {
			const address = probe.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			probe.close(() => {
				if (port > 0) resolve(port);
				else reject(new Error("No free loopback port."));
			});
		});
	});
}

/** Waits until code-server listens on `port`, or rejects when it exits or 15 s pass. */
async function waitListening(port: number, child: ChildProcess, tail: () => string): Promise<void> {
	const deadline = Date.now() + 15_000;
	for (;;) {
		if (child.exitCode !== null || child.signalCode !== null)
			throw new Error(`code-server stopped before it was ready. ${tail()}`.trim());
		const connected = await canConnect(port);
		if (connected) return;
		if (Date.now() >= deadline) throw new Error(`code-server did not listen on port ${port}. ${tail()}`.trim());
		await delay(200);
	}
}

function canConnect(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = createConnection({ host: "127.0.0.1", port });
		socket.once("connect", () => {
			socket.destroy();
			resolve(true);
		});
		socket.once("error", () => {
			socket.destroy();
			resolve(false);
		});
	});
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Runs `program` with `args` and resolves when it exits 0. */
function run(program: string, args: readonly string[]): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(program, [...args], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
		let stderr = "";
		child.stderr?.on("data", (chunk: Buffer) => {
			stderr = `${stderr}${chunk.toString()}`.slice(-2000);
		});
		child.once("error", reject);
		child.once("exit", (code) => {
			if (code === 0) resolve();
			else reject(new Error(`${program} exited with ${code ?? "?"}: ${stderr.trim()}`));
		});
	});
}
