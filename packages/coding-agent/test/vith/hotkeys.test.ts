import { expect, test } from "bun:test";
import { KeybindingsManager } from "@oh-my-pi/pi-coding-agent/config/keybindings/keybindings";
import { buildHotkeysMarkdown } from "@oh-my-pi/pi-coding-agent/ui/keys/hotkeys";

// Fails when upstream rewords its row, so the fork's replacement cannot silently stop applying.
test("the tool activity shortcut is described as the fork's two-way toggle", () => {
	const rows = buildHotkeysMarkdown(KeybindingsManager.inMemory())
		.split("\n")
		.filter(line => /tool activity/i.test(line));
	expect(rows).toHaveLength(1);
	expect(rows[0]).toEndWith("| Toggle tool activity (detailed or concise) |");
});
