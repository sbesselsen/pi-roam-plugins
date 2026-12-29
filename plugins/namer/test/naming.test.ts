// The naming rules: the first-message name (as the sessions plugin's `nameFrom` makes it), the prompt's cut of a long
// message, and the cleanup of a model's answer.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanTitle, FIRST_MESSAGE_NAME_MAX, nameFromFirstMessage, PROMPT_MAX, titlePrompt } from "../naming.ts";

describe("namer naming", () => {
	it("names from the first message as the sessions plugin does", () => {
		assert.equal(nameFromFirstMessage("  Fix\nthe\tlogin bug  "), "Fix the login bug");
		assert.equal(nameFromFirstMessage("a\u0000b"), "a b");
		const long = "x".repeat(FIRST_MESSAGE_NAME_MAX + 20);
		assert.equal(nameFromFirstMessage(long), "x".repeat(FIRST_MESSAGE_NAME_MAX));
	});
	it("cuts at the bound without splitting a surrogate pair", () => {
		const said = "😀".repeat(FIRST_MESSAGE_NAME_MAX);
		const name = nameFromFirstMessage(said);
		assert.equal(name.length <= FIRST_MESSAGE_NAME_MAX, true);
		assert.equal(/[\uD800-\uDBFF]$/.test(name), false);
	});
	it("reads at most PROMPT_MAX characters of the message", () => {
		const prompt = titlePrompt("y".repeat(PROMPT_MAX + 100));
		assert.equal(prompt.includes("y".repeat(PROMPT_MAX)), true);
		assert.equal(prompt.includes("y".repeat(PROMPT_MAX + 1)), false);
	});
	it("cleans quotes, prefixes, emphasis, punctuation and extra lines from a model's answer", () => {
		assert.equal(cleanTitle('"Fix the login bug"'), "Fix the login bug");
		assert.equal(cleanTitle("Title: Fix the login bug."), "Fix the login bug");
		assert.equal(cleanTitle("**Session name:** Fix the login bug"), "Fix the login bug");
		assert.equal(cleanTitle("“Fix the login bug”\n\nThis title names the task."), "Fix the login bug");
		assert.equal(cleanTitle("  "), "");
	});
	it("keeps a short title as it is", () => {
		assert.equal(cleanTitle("Auto-name sessions plugin"), "Auto-name sessions plugin");
	});
});
