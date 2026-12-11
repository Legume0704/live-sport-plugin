'use strict';

// Add-on payloads carry two kinds of internal URLs: relative paths such as
// `/api/manifest?url=...`, and absolute URLs minted from the process-level
// BASE_URL. Inside a container the latter is the container's own bridge
// address (e.g. http://172.21.0.2:7000), which no player can reach, so both
// forms are rewritten to the client-facing origin.
//
// Absolute stream URLs routinely carry a file extension *followed by* a query
// string (`/api/manifest.m3u8?url=...`). The extension therefore has to be
// matched before the optional path/query tail. Requiring it at end-of-string
// silently leaked the container address to clients.
const STREAM_PREFIXES = [
  '/api/manifest',
  '/api/dash',
  '/api/hls',
  '/hls/resource',
  '/api/soccerfull',
  '/api/mp4proxy',
  '/api/fastmp4',
  '/api/scorezone',
  '/api/hlschunk'
];

const METADATA_PREFIXES = [
  '/img',
  '/watch',
  '/logo',
  '/posters',
  '/donate'
];

const REWRITE_SCAN_PREFIXES = [...STREAM_PREFIXES, ...METADATA_PREFIXES];

// Absolute addon endpoints. Keep generic CDN /hls/ paths untouched; only
// /hls/resource belongs to the addon.
const ABSOLUTE_STREAM_RE = /^(?:https?:\/\/[^\/]+)(\/(?:api\/manifest|api\/dash|api\/mp4proxy|api\/fastmp4|api\/hlschunk|api\/hls|hls\/resource|api\/soccerfull|api\/scorezone)(?:\.[A-Za-z0-9]+)?(?:[?\/].*)?)$/;
const ABSOLUTE_METADATA_RE = /^(?:https?:\/\/[^\/]+)(\/(?:img|watch|logo|posters|donate)(?:\.[A-Za-z0-9]+)?(?:[?\/].*)?)$/;

// Match complete endpoint names or their path/file forms, never a lookalike
// such as /api/leaflet.
const matchesRewritePrefix = (url, prefix) => url === prefix ||
  url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`) ||
  url.startsWith(`${prefix}#`) ||
  (url.startsWith(`${prefix}.`) && /^\.[A-Za-z0-9]+(?:[?#]|$)/.test(url.slice(prefix.length)));

/**
 * Rewrite one add-on URL to the client-facing origin.
 *
 * @param {string} url
 * @param {{currentBaseUrl: string, streamBaseUrl?: string}} bases
 * @returns {string} the rewritten URL, or the input unchanged
 */
function rewriteAddonUrl(url, { currentBaseUrl, streamBaseUrl = currentBaseUrl } = {}) {
  if (!url || typeof url !== 'string') return url;

  // Relative stream URLs -> dedicated stream origin (if configured)
  for (const prefix of STREAM_PREFIXES) {
    if (matchesRewritePrefix(url, prefix)) return `${streamBaseUrl}${url}`;
  }
  // Relative metadata & static URLs -> main addon origin
  for (const prefix of METADATA_PREFIXES) {
    if (matchesRewritePrefix(url, prefix)) return `${currentBaseUrl}${url}`;
  }
  // Absolute URLs matching known addon stream endpoints
  const streamMatch = url.match(ABSOLUTE_STREAM_RE);
  if (streamMatch) return `${streamBaseUrl}${streamMatch[1]}`;
  // Absolute URLs matching metadata prefixes
  const metaMatch = url.match(ABSOLUTE_METADATA_RE);
  if (metaMatch) return `${currentBaseUrl}${metaMatch[1]}`;
  return url;
}

module.exports = {
  STREAM_PREFIXES,
  METADATA_PREFIXES,
  REWRITE_SCAN_PREFIXES,
  matchesRewritePrefix,
  rewriteAddonUrl
};
