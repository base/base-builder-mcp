import { z } from 'zod';
import { findGuideParamsPrompt } from './utils.js';

/**
 * The only documentation origin this tool is allowed to serve content from.
 *
 * `guideLink` used to be accepted as a bare `z.string()` and turned into a
 * GitHub raw URL with `guideLink.replace("https://docs.base.org", "")`. That is a
 * prefix *strip*, not a validation: a caller could pass any string at all, and
 * relative-path segments (`..`) in the remainder were collapsed by the WHATWG URL
 * parser inside `fetch`, letting the request escape
 * `apps/base-docs/docs/pages/` and read arbitrary files from any branch of any
 * repository reachable on `raw.githubusercontent.com`.
 */
export const DOCS_ORIGIN = 'https://docs.base.org';

/**
 * Characters permitted in a single documentation path segment.
 *
 * The leading class forbids a segment from starting with `.`, which rules out
 * `.` and `..` even if they somehow survived URL normalization, and also rules
 * out dotfiles. `/`, `\`, `%`, `:` and whitespace are all excluded by omission.
 */
const GUIDE_PATH_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Upper bound on path depth; the real docs tree is far shallower than this. */
const MAX_GUIDE_PATH_SEGMENTS = 12;

/** Upper bound on the raw input length, to bound work done before rejection. */
const MAX_GUIDE_LINK_LENGTH = 512;

/**
 * Validates `guideLink` and returns the normalized, absolute documentation path
 * (for example `/identity/smart-wallet/guides/signing-and-verifying-messages`).
 *
 * The returned value is safe to interpolate into a URL path: it always begins
 * with `/`, contains no `..` segments, no percent-encoding, no query string and
 * no fragment, and every segment matches {@link GUIDE_PATH_SEGMENT}.
 *
 * @throws {Error} If the input is not an in-scope `https://docs.base.org` path.
 */
export function resolveGuidePath(guideLink: string): string {
  if (typeof guideLink !== 'string' || guideLink.length === 0) {
    throw new Error('guideLink must be a non-empty string.');
  }
  if (guideLink.length > MAX_GUIDE_LINK_LENGTH) {
    throw new Error(
      `guideLink must be at most ${MAX_GUIDE_LINK_LENGTH} characters long.`,
    );
  }

  // Parse with the WHATWG URL parser so that percent-encoding, backslashes and
  // dot segments are all normalized *before* the value is inspected. Resolving
  // against DOCS_ORIGIN lets callers pass either a full URL or a bare path.
  let parsed: URL;
  try {
    parsed = new URL(guideLink, DOCS_ORIGIN);
  } catch {
    throw new Error('guideLink is not a valid URL or documentation path.');
  }

  // Compare the full origin (scheme + host + port), not just the hostname, so
  // that `http://docs.base.org` and `https://docs.base.org:8443` are rejected.
  if (parsed.origin !== DOCS_ORIGIN) {
    throw new Error(
      `guideLink must point at ${DOCS_ORIGIN}; received origin "${parsed.origin}".`,
    );
  }

  // `pathname` is already normalized by the parser, so any `..` segments have
  // been collapsed at this point. The per-segment check below is a second,
  // independent barrier rather than the only one.
  const segments = parsed.pathname.split('/').filter((segment) => segment.length > 0);

  if (segments.length === 0) {
    throw new Error('guideLink must include a documentation path.');
  }
  if (segments.length > MAX_GUIDE_PATH_SEGMENTS) {
    throw new Error(
      `guideLink must have at most ${MAX_GUIDE_PATH_SEGMENTS} path segments.`,
    );
  }
  for (const segment of segments) {
    if (!GUIDE_PATH_SEGMENT.test(segment)) {
      throw new Error(
        `guideLink contains an unsupported path segment: "${segment}".`,
      );
    }
  }

  return `/${segments.join('/')}`;
}

/**
 * Runtime schema for the `BuildOnBase` tool arguments.
 *
 * Kept free of `.describe()` so that it can be constructed at module load time,
 * before the sidebar has been fetched. `refine` is used rather than `transform`
 * so the inferred argument type stays `string` and the tool implementation keeps
 * performing its own normalization (defence in depth: the tool must not depend
 * on the transport having validated its input).
 */
export const getGuideArgsSchema = z.object({
  guideLink: z.string().refine(
    (value) => {
      try {
        resolveGuidePath(value);
        return true;
      } catch {
        return false;
      }
    },
    { message: `guideLink must be a ${DOCS_ORIGIN} documentation path.` },
  ),
});

export type GetGuideArgs = z.infer<typeof getGuideArgsSchema>;

/**
 * Builds the schema advertised to the MCP client, including the sidebar-derived
 * description.
 *
 * This is a factory rather than a module-level constant on purpose.
 * `findGuideParamsPrompt` embeds the documentation sidebar, which `index.ts`
 * downloads at startup. A `const` initialised at import time would be evaluated
 * *before* that download completed and would therefore always advertise the
 * stale, hardcoded fallback sidebar. Calling this function after
 * `fetchAndUpdateSidebar()` resolves guarantees the client sees the live tree.
 */
export function buildGetGuideParams() {
  return z.object({
    guideLink: getGuideArgsSchema.shape.guideLink.describe(findGuideParamsPrompt()),
  });
}
