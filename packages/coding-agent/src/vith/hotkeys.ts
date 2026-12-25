/**
 * Fork wording in the `/hotkeys` reference (fork patch).
 *
 * The fork's `app.tools.toggleVisibility` toggles tool activity between
 * detailed and concise instead of also cycling through hidden, so its row
 * describes that. It is replaced here rather than in the upstream table, where
 * any upstream edit to a neighboring row would conflict with it.
 */
import type { HotkeyGroup } from "../ui/keys/hotkeys";

const UPSTREAM_TOOL_ACTIVITY = "Cycle tool activity (detailed, concise, hidden)";
const FORK_TOOL_ACTIVITY = "Toggle tool activity (detailed or concise)";

/** The upstream shortcut groups with the fork's wording. */
export function forkHotkeyGroups(groups: readonly HotkeyGroup[]): HotkeyGroup[] {
	return groups.map(group => ({
		...group,
		rows: group.rows.map(row =>
			row.action === UPSTREAM_TOOL_ACTIVITY ? { ...row, action: FORK_TOOL_ACTIVITY } : row,
		),
	}));
}
