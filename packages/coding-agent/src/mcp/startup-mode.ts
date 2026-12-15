/**
 * Whether a UI or RPC session connects its MCP servers before it builds its first system prompt.
 *
 * By default those sessions start at once and connect MCP servers in the background; a server
 * that connects after the prompt was built is announced later instead of listed in the prompt.
 * Which servers make it in then depends on timing, so every resumed process can build a different
 * prompt and miss the provider's prompt cache for the whole transcript. With
 * `OMP_MCP_BLOCKING_STARTUP=1` the session waits for discovery instead, like print mode; pair it
 * with `OMP_MCP_STARTUP_TIMEOUT_MS=0` so discovery waits until every server's first connection
 * settles.
 */
export function mcpStartupBlocksSession(): boolean {
	return Bun.env.OMP_MCP_BLOCKING_STARTUP?.trim() === "1";
}
