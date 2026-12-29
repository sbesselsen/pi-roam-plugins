// Reading a process group's CPU ticks and memory from /proc (Linux): the usage the rail's VS Code box shows.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { it } from "node:test";
import { processGroupUsage } from "../manager.ts";

it(
	"reads CPU ticks and memory of a process group",
	{ skip: process.platform !== "linux" ? "reads /proc on Linux" : false },
	async () => {
		const child = spawn(
			process.execPath,
			[
				"-e",
				"const a=[]; let x=0; const end=Date.now()+5000; while(Date.now()<end){x+=Math.sqrt(x+1); if(a.length<2000) a.push(Buffer.alloc(1024));}",
			],
			{ detached: true, stdio: "ignore" },
		);
		try {
			assert.ok(child.pid !== undefined);
			await new Promise((resolve) => setTimeout(resolve, 300));
			const usage = await processGroupUsage(child.pid);
			assert.ok(usage !== undefined);
			assert.ok(usage.memoryBytes > 0, `memory ${usage.memoryBytes}`);
			assert.ok((usage.ticks ?? 0) > 0, `ticks ${usage.ticks}`);
		} finally {
			if (child.pid !== undefined) {
				try {
					process.kill(-child.pid, "SIGKILL");
				} catch {}
			}
		}
	},
);

it("answers zero for a process group that has no processes", { skip: process.platform !== "linux" }, async () => {
	const usage = await processGroupUsage(2 ** 22 + 12345);
	assert.deepEqual(usage, { ticks: 0, memoryBytes: 0 });
});
