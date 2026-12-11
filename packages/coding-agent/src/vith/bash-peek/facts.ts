/**
 * The facts a peek names beside its `Peek` label, shared by the terminal
 * section (`./section.ts`) and the native node (`./node.tsx`).
 */
import { formatBytes, truncate } from "@oh-my-pi/pi-utils";
import { collapseCommand } from "../../cli/ps-model";
import { shortenPath } from "../../utils/render-utils";
import type { BashPeekView } from "./registry";

/** Longest command text in the label. */
const MAX_COMMAND_CHARS = 60;

/** The command writing the stream, what reads it and how much it wrote, then the run's other streams. */
export function peekFacts(view: BashPeekView): string[] {
	const facts = [
		truncate(collapseCommand(view.producer), MAX_COMMAND_CHARS),
		view.kind === "pipe"
			? `${formatBytes(view.bytes)} piped to ${truncate(collapseCommand(view.consumer), MAX_COMMAND_CHARS)}`
			: `${formatBytes(view.bytes)} written to ${shortenPath(view.consumer)}`,
	];
	if (view.others > 0) facts.push(`${view.others} other ${view.others === 1 ? "stream" : "streams"}`);
	return facts;
}
