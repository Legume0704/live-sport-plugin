'use strict';

// Add-on content ids are `nuvio_sport_<matchId>` with an optional trailing
// episode suffix minted by catalog.js:
//
//   <matchId>:1:<n>             replay part      (`:1:${idx + 1}`)
//   <matchId>:hub_<season>:<n>  replay hub episode
//
// The match id itself may contain colons: CDNLive mints `cdn_${gameID}` and its
// gameIDs look like `daddy:2026-12-11:evertonw-arsenalw`. Truncating at the
// first colon (`split(':')[0]`) therefore resolved `cdn_daddy`, which is not a
// match, so every live CDNLive card returned zero streams. Only strip a colon
// suffix when it matches one of the known episode shapes, and keep the match id
// intact otherwise.
const ADDON_ID_PREFIX = 'nuvio_sport_';
const EPISODE_SUFFIX_RE = /:(1|hub_\d+):(\d+)$/;

/**
 * Split an add-on id into its match id and optional episode coordinates.
 *
 * @param {string} id e.g. `nuvio_sport_cdn_daddy:2026-12-11:evertonw-arsenalw`
 * @returns {{matchId: string, episodeIndex: number|null, isHubEpisode: boolean}}
 */
function parseAddonId(id) {
  if (typeof id !== 'string' || id.length === 0) {
    return { matchId: '', episodeIndex: null, isHubEpisode: false };
  }
  const rawId = id.startsWith(ADDON_ID_PREFIX) ? id.slice(ADDON_ID_PREFIX.length) : id;
  const suffix = EPISODE_SUFFIX_RE.exec(rawId);
  if (!suffix) {
    return { matchId: rawId, episodeIndex: null, isHubEpisode: false };
  }
  return {
    matchId: rawId.slice(0, suffix.index),
    episodeIndex: Number.parseInt(suffix[2], 10),
    isHubEpisode: suffix[1].startsWith('hub_')
  };
}

module.exports = { ADDON_ID_PREFIX, parseAddonId };
