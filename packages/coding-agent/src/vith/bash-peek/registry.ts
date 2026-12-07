/**
 * Bash output peek: what a bash call's command wrote before a later pipe stage
 * (`| tail`, `| grep`) or a file redirect (`> log`) hid it from the card.
 *
 * The executor taps each run's pipes and redirected files ({@link openBashPeek});
 * the bash look reads the tap by tool call id ({@link bashPeek}) and draws it
 * under the card. The agent's own output is unchanged. Text is masked with the
 * run's secret masker, like the card's output.
 */
import { PipeStreams } from "@oh-my-pi/pi-natives";
import type { Settings } from "../../config/settings";
import { nativeShellStreams, type ShellStream } from "../../tools/shell-steps";
import { cfgBashPeekEnabled, cfgBashPeekKeep, cfgBashPeekLines } from "./settings";

/** Peeks remembered at once; the oldest is dropped first. */
const MAX_PEEKS = 256;

/** Characters of the shown text a peek keeps (from a whole line on). */
const MAX_TEXT_CHARS = 16 * 1024;

/** The facts {@link peekSource} reads of a stream. */
export type PeekStreamInfo = Pick<ShellStream, "id" | "kind" | "producer" | "consumer" | "open">;

/** What a peek shows: one stream of the run, masked. */
export interface BashPeekView {
	readonly kind: "pipe" | "file";
	/** Source text of the command writing the stream. */
	readonly producer: string;
	/** Source text of the stage reading a pipe; a file's absolute path. */
	readonly consumer: string;
	readonly bytes: number;
	/** The stream's newest text; undefined when it carries binary data. */
	readonly text: string | undefined;
	/** Streams of the run besides the shown one. */
	readonly others: number;
}

/** A call's peek as the look reads it. */
export interface BashPeek {
	/** The run is still going: the stream can still change. */
	readonly live: boolean;
	/** Rows the collapsed peek shows. */
	readonly lines: number;
	/** Undefined until the run opened a stream. */
	readonly view: BashPeekView | undefined;
}

interface PeekEntry {
	/** The run's tap; dropped once the run settled. */
	streams: PipeStreams | undefined;
	readonly sanitize: ((text: string) => string) | undefined;
	readonly settings: Settings;
	view: BashPeekView | undefined;
	/** Id of the shown stream and its byte count when its text was read. */
	shownId: string | undefined;
	shownBytes: number;
}

const peeks = new Map<string, PeekEntry>();

/** The run's streams to tap: the caller's own when it passed one, else a new one for the peek. */
export function openBashPeek(
	toolCallId: string | undefined,
	options: { readonly streams?: PipeStreams; readonly sanitizeOutput?: (text: string) => string } | undefined,
	settings: Settings,
): PipeStreams | undefined {
	if (!toolCallId || !cfgBashPeekEnabled.get(settings)) return options?.streams;
	const streams = options?.streams ?? new PipeStreams();
	peeks.delete(toolCallId);
	peeks.set(toolCallId, {
		streams,
		sanitize: options?.sanitizeOutput,
		settings,
		view: undefined,
		shownId: undefined,
		shownBytes: -1,
	});
	if (peeks.size > MAX_PEEKS) peeks.delete(peeks.keys().next().value!);
	return streams;
}

/** Once `run` settles: keep the last shown text and drop the tap, or forget the call (`bash.peek.keep` off). */
export function endBashPeek(toolCallId: string | undefined, run: Promise<unknown>, settings: Settings): void {
	const entry = toolCallId ? peeks.get(toolCallId) : undefined;
	if (!toolCallId || !entry?.streams) return;
	const end = (): void => {
		if (peeks.get(toolCallId) !== entry) return;
		if (!cfgBashPeekKeep.get(settings)) {
			peeks.delete(toolCallId);
			return;
		}
		refresh(entry);
		entry.streams = undefined;
	};
	void run.then(end, end);
}

/** The peek of a tool call, refreshed from its live run. */
export function bashPeek(toolCallId: string): BashPeek | undefined {
	const entry = peeks.get(toolCallId);
	if (!entry) return undefined;
	refresh(entry);
	return { live: entry.streams !== undefined, lines: cfgBashPeekLines.get(entry.settings), view: entry.view };
}

function refresh(entry: PeekEntry): void {
	if (!entry.streams) return;
	const streams = nativeShellStreams(entry.streams);
	const source = peekSource(streams, entry.shownId);
	if (!source) return;
	let text = entry.view?.text;
	if (source.id !== entry.shownId || source.bytes !== entry.shownBytes) {
		text = clipText(source.tail(), entry.sanitize);
		entry.shownId = source.id;
		entry.shownBytes = source.bytes;
	}
	const mask = entry.sanitize ?? ((value: string) => value);
	entry.view = {
		kind: source.kind,
		producer: mask(source.producer),
		consumer: mask(source.consumer),
		bytes: source.bytes,
		text,
		others: streams.length - 1,
	};
}

/** Masked text cut to its last {@link MAX_TEXT_CHARS}, from a whole line on. */
function clipText(text: string | undefined, sanitize: ((text: string) => string) | undefined): string | undefined {
	if (text === undefined) return undefined;
	const masked = sanitize ? sanitize(text) : text;
	if (masked.length <= MAX_TEXT_CHARS) return masked;
	const start = masked.length - MAX_TEXT_CHARS;
	const lineStart = masked.indexOf("\n", start);
	return lineStart === -1 ? masked.slice(start) : masked.slice(lineStart + 1);
}

/** The stream `pipes` continues backwards to: the pipe before it when that pipe's reader is this pipe's writer. */
function firstStage<T extends PeekStreamInfo>(pipes: readonly T[], index: number): T {
	let at = index;
	while (at > 0 && pipes[at - 1]!.consumer === pipes[at]!.producer) at--;
	return pipes[at]!;
}

/**
 * The stream a peek shows among a run's streams (oldest first): the lowest-numbered pipe still open,
 * walked back to the first stage of its pipeline. When no pipe is open: the stream shown before
 * (`previousId`) while the run keeps it, else the newest pipeline's first stage. Without pipes: the
 * newest redirected file.
 */
export function peekSource<T extends PeekStreamInfo>(streams: readonly T[], previousId?: string): T | undefined {
	const pipes = streams.filter(stream => stream.kind === "pipe");
	const open = pipes.findIndex(pipe => pipe.open);
	if (open !== -1) return firstStage(pipes, open);
	const previous = previousId === undefined ? undefined : streams.find(stream => stream.id === previousId);
	if (previous) return previous;
	if (pipes.length > 0) return firstStage(pipes, pipes.length - 1);
	return streams.findLast(stream => stream.kind === "file");
}
