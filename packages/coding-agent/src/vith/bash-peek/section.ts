/**
 * The output peek (`./registry.ts`) as a `Peek` section of the bash card,
 * drawn above its `Output` section while the command runs.
 */
import type { UiNode } from "@oh-my-pi/pi-tui";
import type { PaintContext } from "@oh-my-pi/pi-tui/term/paint";
import { ansiLines } from "@oh-my-pi/pi-tui/term/painters/ansi";
import { formatBytes, truncate } from "@oh-my-pi/pi-utils";
import { collapseCommand } from "../../cli/ps-model";
import { type FrameSection, frameInner, tailRows } from "../../ui/styles/tools/frame";
import { isExpanded, toolProps } from "../../ui/styles/tools/look";
import { shortenPath } from "../../utils/render-utils";
import { bashPeek } from "./registry";

/** Longest command text in the section's label. */
const MAX_COMMAND_CHARS = 60;

/** How many times the collapsed height an expanded card's peek shows. */
const EXPANDED_FACTOR = 4;

/** The bash card's `Peek` section for `node`'s running command; none when the run shows no hidden output. */
export function bashPeekSections(node: UiNode, cx: PaintContext): FrameSection[] {
	const toolCallId = (node.props() as { key?: unknown }).key;
	if (typeof toolCallId !== "string") return [];
	const peek = bashPeek(toolCallId);
	if (!peek) return [];
	// The stream changes without the card's own props changing: repaint on every animation tick.
	cx.now();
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
	const facts = [
		truncate(collapseCommand(view.producer), MAX_COMMAND_CHARS),
		view.kind === "pipe"
			? `${formatBytes(view.bytes)} piped to ${truncate(collapseCommand(view.consumer), MAX_COMMAND_CHARS)}`
			: `${formatBytes(view.bytes)} written to ${shortenPath(view.consumer)}`,
	];
	if (view.others > 0) facts.push(`${view.others} other ${view.others === 1 ? "stream" : "streams"}`);
	const sep = theme.symbols.symbol("sep.dot");
	return [{ label: `${theme.fg("toolTitle", "Peek")}${theme.fg("dim", `${sep}${facts.join(sep)}`)}`, lines }];
}
