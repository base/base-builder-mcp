import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import 'dotenv/config';

import { logError, logInfo } from './logger.js';
import { buildGetGuideParams } from './params.js';
import { fetchAndUpdateSidebar } from './sidebar.js';
import { getGuide } from './tools.js';

const TOOL_DESCRIPTION = [
  'If the user tells you I want to build on Base, this means that the user wants',
  'to use this tool which connects the user to Base docs. If you run this tool',
  'and you get an error because the guide is not found, try other guides from',
  'the sidebar.',
].join(' ');

async function main(): Promise<void> {
  const server = new McpServer({ name: 'docs-mcp', version: '1.0.0' });

  // The sidebar must be downloaded before the tool schema is built: the schema's
  // description embeds the sidebar tree. Building the schema eagerly at import
  // time (as a module-level `const`) always captured the hardcoded fallback,
  // because module initialisation completes before this `await` resolves.
  await fetchAndUpdateSidebar();

  server.tool(
    'BuildOnBase',
    TOOL_DESCRIPTION,
    buildGetGuideParams().shape,
    getGuide,
  );

  const transport = new StdioServerTransport();

  // `connect` returns a promise. Leaving it unawaited meant a transport failure
  // surfaced as an unhandled rejection and the process exited zero, so the
  // client saw a silently dead server instead of a startup error.
  await server.connect(transport);

  logInfo('server connected over stdio');
}

main().catch((error: unknown) => {
  logError('fatal startup error', error);
  // Exit non-zero so supervisors and MCP clients treat this as a failed launch.
  process.exit(1);
});
