/** @jsxImportSource @oh-my-pi/pi-tui */
/**
 * The output peek (`./registry.ts`) as a `Peek` section of the bash card a
 * native host (Tern) draws, above the card's output while the command runs.
 * Terminals draw the peek from the card's look instead (`./section.ts`), so
 * this node exists only while a host renders natively.
 */
import { computed, effect, type JSXNode, nativeRendering, onCleanup, signal } from "@oh-my-pi/pi-tui";
import type { TspSpan } from "@oh-my-pi/pi-wire";
import { peekFacts } from "./facts";
import { type BashPeekView, bashPeek } from "./registry";

/** How often a native peek reads its run's streams again. */
const POLL_MS = 250;

function sameView(a: BashPeekView | undefined, b: BashPeekView | undefined): boolean {
	if (a === b) return true;
	if (a === undefined || b === undefined) return false;
	return (
		a.kind === b.kind &&
		a.producer === b.producer &&
		a.consumer === b.consumer &&
		a.bytes === b.bytes &&
		a.text === b.text &&
		a.others === b.others
	);
}

/**
 * The running call's `Peek` section; nothing while the run shows no hidden output. The call is
 * named by the `toolCallId` the tool block puts in its render context (`ui/transcript/tool-block.tsx`).
 */
export function BashPeekNode(props: { readonly context: Readonly<Record<string, unknown>> | undefined }): JSXNode {
	const toolCallId = props.context?.toolCallId;
	if (typeof toolCallId !== "string") return null;
	const view = signal<BashPeekView | undefined>(undefined, { equals: sameView });
	const lines = signal(0);
	effect(() => {
		if (!nativeRendering()) return;
		// The run's tap opens once the executor starts and is forgotten when it settles.
		let seen = false;
		const poll = (): void => {
			const peek = bashPeek(toolCallId);
			if (peek) {
				seen = true;
				lines.set(peek.lines);
				view.set(peek.view);
				return;
			}
			view.set(undefined);
			if (seen) clearInterval(timer);
		};
		const timer = setInterval(poll, POLL_MS);
		timer.unref?.();
		onCleanup(() => clearInterval(timer));
		poll();
	});
	const shown = computed(() => {
		const current = view();
		return current !== undefined && (current.text === undefined || current.text.trim().length > 0);
	});
	const binary = computed(() => view()?.text === undefined);
	const head = (): TspSpan[] => {
		const current = view();
		if (!current) return [];
		return [
			{ s: "toolTitle", t: "Peek" },
			{ s: "muted", t: ` · ${peekFacts(current).join(" · ")}` },
		];
	};
	return () =>
		shown() && (
			<section key="peek" role="omp.tool.bash.peek" head={head}>
				{() =>
					binary() ? (
						<text key="peek-binary" spans={[{ s: "muted", t: "binary data" }]} />
					) : (
						<ansi
							key="peek-output"
							role="omp.tool.bash.peek.output"
							follow
							preview={() => ({ lines: lines() })}
							text={() => view()?.text?.trimEnd() ?? ""}
						/>
					)
				}
			</section>
		);
}
