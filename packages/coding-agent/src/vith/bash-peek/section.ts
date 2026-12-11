/**
 * The output peek (`./registry.ts`) as a `Peek` section of the bash card,
 * drawn above its `Output` section while the command runs.
 */
import type { UiNode } from "@oh-my-pi/pi-tui";
import type { PaintContext } from "@oh-my-pi/pi-tui/term/paint";
import { ansiLines } from "@oh-my-pi/pi-tui/term/painters/ansi";
import { type FrameSection, frameInner, tailRows } from "../../ui/styles/tools/frame";
import { isExpanded, toolProps } from "../../ui/styles/tools/look";
import { peekFacts } from "./facts";
import { bashPeek } from "./registry";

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
	const sep = theme.symbols.symbol("sep.dot");
	return [
		{ label: `${theme.fg("toolTitle", "Peek")}${theme.fg("dim", `${sep}${peekFacts(view).join(sep)}`)}`, lines },
	];
}
