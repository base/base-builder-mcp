/**
 * MCP-safe logging helpers.
 *
 * This server communicates with its client over `StdioServerTransport`, which
 * means **stdout is the JSON-RPC channel**. Any stray `console.log` call writes
 * non-protocol bytes into that stream and corrupts the framing, which the client
 * observes as a parse error or a hung session.
 *
 * Every diagnostic message must therefore go to stderr. These helpers exist so
 * that the intent is explicit at each call site and so a future reviewer can
 * grep for `console.log` and be confident that a match is a bug.
 */

/** Emits an informational diagnostic on stderr. Never touches stdout. */
export function logInfo(message: string, ...details: unknown[]): void {
  process.stderr.write(`[base-builder-mcp] ${message}\n`);
  for (const detail of details) {
    process.stderr.write(`[base-builder-mcp]   ${formatDetail(detail)}\n`);
  }
}

/** Emits an error diagnostic on stderr. Never touches stdout. */
export function logError(message: string, ...details: unknown[]): void {
  process.stderr.write(`[base-builder-mcp] ERROR ${message}\n`);
  for (const detail of details) {
    process.stderr.write(`[base-builder-mcp]   ${formatDetail(detail)}\n`);
  }
}

/**
 * Renders a log detail as a single-line string.
 *
 * `Error` instances are reduced to their message so that stack traces (which may
 * embed absolute filesystem paths) are not written to the log by default.
 */
function formatDetail(detail: unknown): string {
  if (detail instanceof Error) {
    return `${detail.name}: ${detail.message}`;
  }
  if (typeof detail === 'string') {
    return detail;
  }
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}
