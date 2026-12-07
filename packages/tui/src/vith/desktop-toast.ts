/**
 * One replaceable, self-clearing desktop notification per process (fork patch).
 *
 * Upstream sends every bell-only notification as a new D-Bus entry and never
 * removes it. Here each new notification replaces the previous one in place
 * (`replaces_id`), and it is closed when the user types or pastes, when the
 * terminal (or multiplexer pane) gains focus, or when the user clicks in it.
 *
 * A focused terminal sends no focus change, so while a notification is live
 * and the app itself asked for no mouse reporting, click reporting is switched
 * on; that click only clears the notification and never reaches the app.
 */
import { $which } from "@oh-my-pi/pi-utils";
import { isBunTestRuntime } from "@oh-my-pi/pi-utils/env";
import type { InputEvent } from "../driver/contract";
import { buildDesktopNotifyCommand } from "../driver/desktop-notify";
import type { MouseTracking } from "../driver/io";
import type { TerminalNotification } from "../driver/notify";

/** The part of the terminal driver that sets mouse and focus reporting. */
export interface MouseHost {
	setMouse(tracking: MouseTracking, reportFocus?: boolean): void;
}

/** Runs a command; resolves with its stdout, `""` on any failure. */
type Run = (cmd: string[]) => Promise<string>;

/** Index of `replaces_id` in the `gdbus` argv from `buildDesktopNotifyCommand`. */
const REPLACES_ID_ARG = 10;
const GDBUS_TIMEOUT_MS = 2000;
const NOTIFY_REPLY = /\(uint32 (\d+),\)/;

let gdbus: string | null | undefined;
let run: Run = runGdbus;
/** Id the notification service gave the shown notification; 0 = none. */
let liveId = 0;
/** A notification is shown or being sent. */
let live = false;
/** This module asked for click reporting. */
let armed = false;
let host: MouseHost | null = null;
/** The mouse reporting the app last asked for. */
let wanted: MouseTracking = "off";
/** Serializes `gdbus` calls so a close always follows the send it closes. */
let chain: Promise<void> = Promise.resolve();

function resolveGdbus(): string | null {
	if (gdbus === undefined) gdbus = isBunTestRuntime() ? null : $which("gdbus");
	return gdbus;
}

async function runGdbus(cmd: string[]): Promise<string> {
	try {
		const child = Bun.spawn({ cmd, stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: GDBUS_TIMEOUT_MS });
		child.unref();
		return await new Response(child.stdout as ReadableStream<Uint8Array>).text();
	} catch {
		return "";
	}
}

function enqueue(step: () => Promise<void>): void {
	chain = chain.then(step).catch(() => {});
}

function applyMouse(): void {
	host?.setMouse(armed && wanted === "off" ? "click" : wanted, true);
}

function setArmed(next: boolean): void {
	if (armed === next) return;
	armed = next;
	applyMouse();
}

function clearToast(): void {
	if (!live) return;
	live = false;
	enqueue(async () => {
		if (liveId === 0) return;
		const id = liveId;
		liveId = 0;
		await run([
			gdbus as string,
			"call",
			"--session",
			"--dest",
			"org.freedesktop.Notifications",
			"--object-path",
			"/org/freedesktop/Notifications",
			"--method",
			"org.freedesktop.Notifications.CloseNotification",
			String(id),
		]);
	});
}

/**
 * Show `message` as this process's desktop notification, replacing the one
 * already shown. Returns false when no `gdbus` is available (the caller then
 * falls back to a one-shot notification).
 */
export function showDesktopToast(message: string | TerminalNotification): boolean {
	const path = resolveGdbus();
	if (!path) return false;
	live = true;
	setArmed(true);
	enqueue(async () => {
		const cmd = buildDesktopNotifyCommand({ kind: "gdbus", path }, message);
		cmd[REPLACES_ID_ARG] = String(liveId);
		const match = NOTIFY_REPLY.exec(await run(cmd));
		if (match) {
			liveId = Number(match[1]);
		} else if (liveId === 0) {
			live = false;
			setArmed(false);
		}
	});
	return true;
}

/** Set the app's mouse reporting on `driver`; focus reports are always on. */
export function setDesktopToastMouse(driver: MouseHost, tracking: MouseTracking): void {
	host = driver;
	wanted = tracking;
	applyMouse();
}

/** Clear the notification on user activity; true when `event` must not reach the app. */
export function desktopToastInput(event: InputEvent): boolean {
	switch (event.type) {
		case "key":
		case "paste":
			clearToast();
			setArmed(false);
			return false;
		case "focus":
			// `armed` stays: the click that focused the terminal follows this report and is still swallowed.
			if (event.focused) clearToast();
			return false;
		case "mouse": {
			const { button, action } = event.mouse;
			if (!(armed && wanted === "off")) {
				if (action === "press") {
					clearToast();
					setArmed(false);
				}
				return false;
			}
			clearToast();
			// A button press waits for its release, so the release is swallowed too.
			const buttonPress = action === "press" && (button === "left" || button === "middle" || button === "right");
			if (!buttonPress) setArmed(false);
			return true;
		}
		default:
			return false;
	}
}

/** Reset all state and install test doubles. */
export function configureDesktopToastForTest(deps: { gdbus: string | null; run: Run }): void {
	gdbus = deps.gdbus;
	run = deps.run;
	liveId = 0;
	live = false;
	armed = false;
	host = null;
	wanted = "off";
	chain = Promise.resolve();
}

/** Resolves once every queued `gdbus` call has finished. */
export function desktopToastSettled(): Promise<void> {
	return chain;
}
