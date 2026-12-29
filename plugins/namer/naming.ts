// The naming rules the worker's hook uses, kept apart from the worker for the tests: the name the sessions plugin gives
// a session from its first message (`nameFromFirstMessage`, the same rule as its `nameFrom`, which a person's rename
// or another name wins over), the prompt asking a model for a short title, and the cleanup of the model's answer.

import { NAME_MAX } from "@earendil-works/pi-roam/v1";

/** How many characters the first message's own name keeps, as the sessions plugin's `nameFrom` cuts it. */
export const FIRST_MESSAGE_NAME_MAX = 100;

/** How much of the first message the model reads. */
export const PROMPT_MAX = 4_000;

/** The longest title kept: a session's name bound, and no more than a pithy line. */
export const TITLE_MAX = Math.min(FIRST_MESSAGE_NAME_MAX, NAME_MAX);

/** The system prompt of the naming call: a short title in the message's language, nothing else. */
export const TITLE_SYSTEM_PROMPT =
	"You name chat sessions. Given the first user message of a session, write a short, pithy title for it in the " +
	"message's language: 2 to 6 words, naming the task or topic concretely. No quotes, no emoji, no ending " +
	"punctuation, no prefix like 'Title:'. Reply with the title only.";

/** The name the first message `said` gives a session: the sessions plugin's `nameFrom`. */
export function nameFromFirstMessage(said: string): string {
	const words = said.replace(/[\s\p{Cc}]+/gu, " ").trim();
	if (words.length <= FIRST_MESSAGE_NAME_MAX) return words;
	// A high surrogate at the cut would leave half a character.
	const end = /[\uD800-\uDBFF]/.test(words[FIRST_MESSAGE_NAME_MAX - 1]!)
		? FIRST_MESSAGE_NAME_MAX - 1
		: FIRST_MESSAGE_NAME_MAX;
	return words.slice(0, end).trimEnd();
}

/** The user message the model reads for first message `said`: cut to `PROMPT_MAX` characters. */
export function titlePrompt(said: string): string {
	return `First message of the session:\n\n"""\n${cut(said.replace(/[\s\p{Cc}]+/gu, " ").trim(), PROMPT_MAX)}\n"""`;
}

/**
 * The title the model's answer `answer` gives, cleaned: its first non-empty line, without wrapping quotes, markdown
 * emphasis or a "Title:" prefix, its whitespace collapsed, trailing sentence punctuation taken off, cut to `TITLE_MAX`.
 * `""` when nothing is left.
 */
export function cleanTitle(answer: string): string {
	const line = answer.split(/\r?\n/).find((one) => one.trim() !== "") ?? "";
	let text = line.replace(/[\s\p{Cc}]+/gu, " ").trim();
	text = unwrap(text);
	text = text.replace(/^(?:session\s+)?(?:title|name)\s*[:：-]\s*/i, "");
	text = unwrap(text);
	text = text.replace(/\s*[.,;:]+\s*$/u, "").trim();
	return cut(text, TITLE_MAX);
}

/** `text` without wrapping quotes or markdown emphasis, trimmed. */
function unwrap(text: string): string {
	return text
		.replace(/^[*_`"'“”‘’«»]+/, "")
		.replace(/[*_`"'“”‘’«»]+$/, "")
		.trim();
}

/** `text` cut at `max` characters, never inside a surrogate pair. */
function cut(text: string, max: number): string {
	if (text.length <= max) return text;
	const end = /[\uD800-\uDBFF]/.test(text[max - 1]!) ? max - 1 : max;
	return text.slice(0, end).trimEnd();
}
