import { beforeEach, describe, expect, it } from "bun:test";
import type { InputEvent, MouseEvent } from "../../src/driver/contract";
import type { MouseTracking } from "../../src/driver/io";
import {
	configureDesktopToastForTest,
	desktopToastInput,
	desktopToastSettled,
	setDesktopToastMouse,
	showDesktopToast,
} from "../../src/vith/desktop-toast";

const NOTIFY = "org.freedesktop.Notifications.Notify";
const CLOSE = "org.freedesktop.Notifications.CloseNotification";

let calls: string[][];
let pending: { resolve: () => void } | null;
let holdNext: boolean;

async function fakeRun(cmd: string[]): Promise<string> {
	calls.push(cmd);
	if (holdNext) {
		holdNext = false;
		const { promise, resolve } = Promise.withResolvers<void>();
		pending = { resolve };
		await promise;
	}
	return cmd.includes(NOTIFY) ? "(uint32 7,)\n" : "()\n";
}

const notifies = (): string[][] => calls.filter(cmd => cmd.includes(NOTIFY)).map(cmd => cmd.slice(8, 11));
const closes = (): string[] => calls.filter(cmd => cmd.includes(CLOSE)).map(cmd => cmd[cmd.length - 1]);

const key: InputEvent = { type: "key", key: { id: "a", text: "a", kind: "press", raw: "a" } };
const mouse = (button: MouseEvent["button"], action: MouseEvent["action"]): InputEvent => ({
	type: "mouse",
	mouse: { row: 4, col: 9, button, action, mods: [] },
});

function fakeHost(): { host: { setMouse(tracking: MouseTracking, reportFocus?: boolean): void }; log: unknown[][] } {
	const log: unknown[][] = [];
	return { log, host: { setMouse: (tracking, reportFocus) => log.push([tracking, reportFocus]) } };
}

beforeEach(() => {
	calls = [];
	pending = null;
	holdNext = false;
	configureDesktopToastForTest({ gdbus: "/usr/bin/gdbus", run: fakeRun });
});

describe("desktop toast", () => {
	it("replaces the shown notification with the next one", async () => {
		showDesktopToast("one");
		await desktopToastSettled();
		showDesktopToast("two");
		await desktopToastSettled();
		expect(notifies()).toEqual([
			[NOTIFY, "omp", "0"],
			[NOTIFY, "omp", "7"],
		]);
	});

	it("replaces even when the second show is sent before the first reply", async () => {
		holdNext = true;
		showDesktopToast("one");
		showDesktopToast("two");
		await Bun.sleep(0);
		pending?.resolve();
		await desktopToastSettled();
		expect(notifies()).toEqual([
			[NOTIFY, "omp", "0"],
			[NOTIFY, "omp", "7"],
		]);
	});

	it("closes on a key press and starts fresh afterwards", async () => {
		showDesktopToast("one");
		await desktopToastSettled();
		expect(desktopToastInput(key)).toBe(false);
		await desktopToastSettled();
		expect(closes()).toEqual(["7"]);
		showDesktopToast("two");
		await desktopToastSettled();
		expect(notifies()[1]).toEqual([NOTIFY, "omp", "0"]);
	});

	it("closes on focus-in only", async () => {
		showDesktopToast("one");
		await desktopToastSettled();
		desktopToastInput({ type: "focus", focused: false });
		await desktopToastSettled();
		expect(closes()).toEqual([]);
		desktopToastInput({ type: "focus", focused: true });
		await desktopToastSettled();
		expect(closes()).toEqual(["7"]);
	});

	it("turns on click reporting and swallows the click that clears it", async () => {
		const { host, log } = fakeHost();
		setDesktopToastMouse(host, "off");
		showDesktopToast("one");
		await desktopToastSettled();
		expect(log.at(-1)).toEqual(["click", true]);
		expect(desktopToastInput(mouse("left", "press"))).toBe(true);
		await desktopToastSettled();
		expect(closes()).toEqual(["7"]);
		expect(log.at(-1)).toEqual(["click", true]);
		expect(desktopToastInput(mouse("left", "release"))).toBe(true);
		expect(log.at(-1)).toEqual(["off", true]);
	});

	it("resets click reporting right after a swallowed wheel event", async () => {
		const { host, log } = fakeHost();
		setDesktopToastMouse(host, "off");
		showDesktopToast("one");
		await desktopToastSettled();
		expect(desktopToastInput(mouse("wheel-up", "press"))).toBe(true);
		expect(log.at(-1)).toEqual(["off", true]);
	});

	it("leaves the app's own mouse mode alone and passes its clicks on", async () => {
		const { host, log } = fakeHost();
		setDesktopToastMouse(host, "any");
		showDesktopToast("one");
		await desktopToastSettled();
		expect(log.every(([tracking]) => tracking === "any")).toBe(true);
		expect(desktopToastInput(mouse("left", "press"))).toBe(false);
		await desktopToastSettled();
		expect(closes()).toEqual(["7"]);
	});

	it("declines without gdbus", () => {
		configureDesktopToastForTest({ gdbus: null, run: fakeRun });
		expect(showDesktopToast("one")).toBe(false);
		expect(calls).toEqual([]);
	});

	it("closes a notification whose send was still pending at the key press", async () => {
		holdNext = true;
		showDesktopToast("one");
		desktopToastInput(key);
		await Bun.sleep(0);
		pending?.resolve();
		await desktopToastSettled();
		expect(closes()).toEqual(["7"]);
	});
});
