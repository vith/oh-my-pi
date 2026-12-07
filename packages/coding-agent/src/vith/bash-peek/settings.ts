/**
 * Settings of the bash output peek (fork-only, see `./registry.ts`). Registered through
 * `config/all-settings.ts` like every domain; listed under Shell → Bash in the settings panel.
 */
import { register } from "../../config/registry";

export const cfgBashPeekEnabled = register({
	id: "bash.peek.enabled",
	type: "boolean",
	default: true,
	ui: {
		tab: "shell",
		group: "Bash",
		label: "Output Peek",
		description:
			"Show live under a bash card what the command wrote before a pipe stage or file redirect hid it (the agent still gets only the filtered output)",
	},
});

export const cfgBashPeekLines = register({
	id: "bash.peek.lines",
	type: "number",
	default: 10,
	validate: raw => {
		if (raw === undefined || raw === null) return;
		if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > 200) {
			throw new Error("bash.peek.lines must be a whole number from 1 to 200");
		}
	},
	ui: {
		tab: "shell",
		group: "Bash",
		label: "Output Peek Height",
		description: "Rows the output peek shows; an expanded card shows four times as many",
		options: [
			{ value: "5", label: "5 rows" },
			{ value: "10", label: "10 rows", description: "Default" },
			{ value: "20", label: "20 rows" },
			{ value: "40", label: "40 rows" },
		],
	},
});

export const cfgBashPeekKeep = register({
	id: "bash.peek.keep",
	type: "boolean",
	default: true,
	ui: {
		tab: "shell",
		group: "Bash",
		label: "Keep Output Peek",
		description: "Keep the output peek under the card after the command ends",
	},
});
