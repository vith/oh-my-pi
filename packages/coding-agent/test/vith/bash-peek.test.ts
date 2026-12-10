import { describe, expect, it } from "bun:test";
import { Settings } from "../../src/config/settings";
import {
	bashPeek,
	endBashPeek,
	openBashPeek,
	type PeekStreamInfo,
	peekSource,
} from "../../src/vith/bash-peek/registry";

function pipe(n: number, producer: string, consumer: string, open: boolean): PeekStreamInfo {
	return { id: `pipe:${n}`, kind: "pipe", producer, consumer, open };
}

function file(n: number, producer: string, path: string): PeekStreamInfo {
	return { id: `file:${n}`, kind: "file", producer, consumer: path, open: false };
}

describe("endBashPeek", () => {
	it("drops the peek once the run settles, so the card stops drawing it", async () => {
		openBashPeek("call-1", undefined, Settings.isolated());
		const run = Promise.withResolvers<void>();
		endBashPeek("call-1", run.promise);
		expect(bashPeek("call-1")).toBeDefined();
		run.resolve();
		await run.promise;
		expect(bashPeek("call-1")).toBeUndefined();
	});
});
describe("peekSource", () => {
	it("shows the open pipe of a single pipeline", () => {
		const streams = [pipe(1, "make", "tail -n 1", true)];
		expect(peekSource(streams)?.id).toBe("pipe:1");
	});

	it("walks an open later stage back to the closed first stage", () => {
		const streams = [pipe(1, "seq 1 5", "cat", false), pipe(2, "cat", "tail -n 1", true)];
		expect(peekSource(streams)?.id).toBe("pipe:1");
	});

	it("moves to the second pipeline once the first one closed", () => {
		const streams = [pipe(1, "a", "b", false), pipe(2, "c", "d", true)];
		expect(peekSource(streams)?.id).toBe("pipe:2");
	});

	it("keeps the outer pipe of a piped loop while an inner pipe is open", () => {
		const loop = "for x in 1 2; do echo $x | tr 1 2; done";
		const streams = [pipe(1, loop, "tail -n 1", true), pipe(2, "echo $x", "tr 1 2", true)];
		expect(peekSource(streams)?.id).toBe("pipe:1");
	});

	it("keeps the previously shown stream once every pipe closed", () => {
		const streams = [pipe(1, "a", "b", false), pipe(2, "c", "d", false)];
		expect(peekSource(streams, "pipe:1")?.id).toBe("pipe:1");
	});

	it("falls back to the newest pipeline's first stage when nothing was shown", () => {
		const streams = [pipe(1, "a", "b", false), pipe(2, "c", "d", false), pipe(3, "d", "e", false)];
		expect(peekSource(streams)?.id).toBe("pipe:2");
		expect(peekSource(streams, "pipe:9")?.id).toBe("pipe:2");
	});

	it("shows the newest redirected file when the run has no pipes", () => {
		const streams = [file(1, "make", "/tmp/a.log"), file(2, "make test", "/tmp/b.log")];
		expect(peekSource(streams)?.id).toBe("file:2");
		expect(peekSource([])).toBeUndefined();
	});
});
