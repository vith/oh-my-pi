/**
 * The `tui` tool's PTY is its own terminal, not the Herdr pane the calling omp runs in.
 * Herdr's pane variables would make a test omp report its session to Herdr as that pane's
 * agent; Herdr then reopens the throwaway test session there after a restart.
 */
export function withoutHerdrPane(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
	const result: NodeJS.ProcessEnv = {};
	for (const [key, value] of Object.entries(env)) {
		if (key.startsWith("HERDR_")) continue;
		result[key] = value;
	}
	if (result.TERM_PROGRAM === "herdr") {
		delete result.TERM_PROGRAM;
		delete result.TERM_PROGRAM_VERSION;
	}
	return result;
}
