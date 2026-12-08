/**
 * The `bash` look with the output peek (`./registry.ts`) drawn as a second
 * frame under the card. Wraps the registered `bash` look, so it must load
 * right after `ui/styles/tools/bash.ts`.
 */
import type { UiNode } from "@oh-my-pi/pi-tui";
import type { Block, PaintContext } from "@oh-my-pi/pi-tui/term/paint";
import { ansiLines } from "@oh-my-pi/pi-tui/term/painters/ansi";
import { formatBytes, truncate } from "@oh-my-pi/pi-utils";
import { collapseCommand } from "../../cli/ps-model";
import { frameInner, frameRows, tailRows } from "../../ui/styles/tools/frame";
import { defineToolLook, isExpanded, toolLook, toolProps } from "../../ui/styles/tools/look";
import { shortenPath } from "../../utils/render-utils";
import { bashPeek } from "./registry";

/** Longest command text in the peek's edges. */
const MAX_COMMAND_CHARS = 60;

/**
 * The peek's fill: the theme's inset tool background, darker than the
 * unfilled bash card above it so the two frames read as separate.
 */
const PEEK_BG = "toolSuccessBg";

/** How many times the collapsed height an expanded card's peek shows. */
const EXPANDED_FACTOR = 4;

const bash = toolLook("bash");
if (!bash) throw new Error("vith/bash-peek: load this look after the bash look (ui/styles/tools/bash.ts)");

function peekRows(node: UiNode, cx: PaintContext): string[] {
	const toolCallId = (node.props() as { key?: unknown }).key;
	if (typeof toolCallId !== "string") return [];
	const peek = bashPeek(toolCallId);
	if (!peek) return [];
	// A live run repaints the peek on every animation tick; a finished one stays still.
	if (peek.live) cx.now();
	const view = peek.view;
	if (!view) return [];
	const theme = cx.theme;
	let lines: string[];
	if (view.text === undefined) lines = [theme.fg("dim", "binary data")];
	else {
		if (view.text.trim().length === 0) return [];
		const limit = isExpanded(toolProps(node)) ? peek.lines * EXPANDED_FACTOR : peek.lines;
		const output = ansiLines(view.text.trimEnd()).map(line => theme.fg("toolOutput", line));
		lines = tailRows(theme, output, limit, frameInner(cx.width));
	}
	const sep = theme.symbols.symbol("sep.dot");
	const head = `${theme.fg("toolTitle", "Peek")}${theme.fg("dim", `${sep}${truncate(collapseCommand(view.producer), MAX_COMMAND_CHARS)}`)}`;
	const facts = [
		formatBytes(view.bytes),
		view.kind === "pipe"
			? `piped to ${truncate(collapseCommand(view.consumer), MAX_COMMAND_CHARS)}`
			: `written to ${shortenPath(view.consumer)}`,
	];
	if (view.others > 0) facts.push(`${view.others} other ${view.others === 1 ? "stream" : "streams"}`);
	return frameRows(theme, cx.width, {
		head,
		sections: [{ lines }],
		foot: theme.fg("dim", facts.join(sep)),
		bg: PEEK_BG,
	});
}

defineToolLook("bash", {
	...bash,
	paint: (node, cx): Block => {
		const card = bash.paint(node, cx);
		const peek = peekRows(node, cx);
		return peek.length === 0 ? card : { ...card, rows: [...card.rows, ...peek] };
	},
});
