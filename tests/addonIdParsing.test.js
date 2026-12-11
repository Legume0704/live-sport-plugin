'use strict';

// Regression suite for add-on id parsing.
//
// CDNLive builds ids as `cdn_${gameID}`, and its gameIDs carry colons
// (`daddy:2026-12-11:evertonw-arsenalw`). handleStream/handleMeta used to take
// `split(':')[0]`, which turned that into `cdn_daddy` and matched nothing, so
// every live CDNLive card returned an empty stream list. Only the known episode
// suffixes may be stripped; a colon inside the match id is data.

jest.mock('../src/container', () => ({ resolve: jest.fn(), hasRegistration: () => false }));
jest.mock('../src/impitClient', () => ({ safeFetch: jest.fn(), getImpit: () => null, isImpitAvailable: () => false }));
jest.mock('../src/services/ProviderOutbound', () => ({ safeFetch: jest.fn(), streamingFetch: jest.fn() }));

const container = require('../src/container');
const { parseAddonId } = require('../src/services/AddonId');
const { handleStream } = require('../src/streams');
const { handleMeta } = require('../src/catalog');

const COLON_MATCH_ID = 'cdn_daddy:2026-12-11:evertonw-arsenalw';
const ADDON_ID = `nuvio_sport_${COLON_MATCH_ID}`;

const match = {
  id: COLON_MATCH_ID,
  title: 'Everton vs Arsenal',
  category: 'football',
  league: 'Premier League',
  date: new Date(Date.now() - 60 * 1000).toISOString(),
  status: 'live',
  sources: [{
    source: 'cdnlive',
    id: 'daddy:2026-12-11:evertonw-arsenalw',
    name: 'CDNLiveTV',
    url: 'https://cdnlivetv.tv/player/everton-arsenal'
  }]
};

let findMatch;
let getOrCreate;
let previousEnvironment;

beforeEach(() => {
  previousEnvironment = Object.fromEntries(
    ['DONATION_URL', 'PREWARM_MAX_MATCHES'].map(name => [name, process.env[name]])
  );
  process.env.DONATION_URL = 'disabled';
  process.env.PREWARM_MAX_MATCHES = '0';
  findMatch = jest.fn(id => (id === COLON_MATCH_ID ? match : null));
  getOrCreate = jest.fn(async () => []);
  container.resolve.mockImplementation(name => {
    if (name === 'cacheService') return { findMatch };
    if (name === 'cronService') return { ensureFresh() {} };
    if (name === 'streamResolveCache') {
      return { has: () => false, isDeferred: () => false, getOrCreate };
    }
    if (name === 'streamScorer') return { calculateScore: () => 0 };
    throw new Error(`Unexpected fixture service: ${name}`);
  });
});

afterEach(() => {
  for (const [name, value] of Object.entries(previousEnvironment)) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

describe('parseAddonId', () => {
  test('keeps a colon-containing match id intact', () => {
    expect(parseAddonId(ADDON_ID)).toEqual({
      matchId: COLON_MATCH_ID,
      episodeIndex: null,
      isHubEpisode: false
    });
  });

  test('keeps a colon-free synthetic gameID intact', () => {
    expect(parseAddonId('nuvio_sport_cdn_2588551')).toEqual({
      matchId: 'cdn_2588551',
      episodeIndex: null,
      isHubEpisode: false
    });
  });

  test('strips a replay part suffix', () => {
    expect(parseAddonId('nuvio_sport_replayzone_abc:1:2')).toEqual({
      matchId: 'replayzone_abc',
      episodeIndex: 2,
      isHubEpisode: false
    });
  });

  test('strips a replay hub suffix', () => {
    expect(parseAddonId('nuvio_sport_replay_football_date_2026-09-16:hub_3:4')).toEqual({
      matchId: 'replay_football_date_2026-09-16',
      episodeIndex: 4,
      isHubEpisode: true
    });
  });

  test('strips an episode suffix that follows a colon-containing match id', () => {
    expect(parseAddonId(`${ADDON_ID}:hub_2:5`)).toEqual({
      matchId: COLON_MATCH_ID,
      episodeIndex: 5,
      isHubEpisode: true
    });
  });

  test('does not treat a date segment as an episode', () => {
    expect(parseAddonId('nuvio_sport_cdn_daddy:2026-12-11:simulcast')).toEqual({
      matchId: 'cdn_daddy:2026-12-11:simulcast',
      episodeIndex: null,
      isHubEpisode: false
    });
  });

  test('leaves ids without the add-on prefix alone', () => {
    expect(parseAddonId('tt1234567')).toEqual({
      matchId: 'tt1234567',
      episodeIndex: null,
      isHubEpisode: false
    });
  });

  test('handles non-string input', () => {
    for (const value of [null, undefined, 42, {}, []]) {
      expect(parseAddonId(value)).toEqual({ matchId: '', episodeIndex: null, isHubEpisode: false });
    }
  });
});

describe('handleStream: colon-containing match ids', () => {
  test('looks up the full match id instead of truncating at the first colon', async () => {
    const result = await handleStream('tv', ADDON_ID);

    expect(findMatch).toHaveBeenCalledWith(COLON_MATCH_ID);
    expect(findMatch).not.toHaveBeenCalledWith('cdn_daddy');
    expect(getOrCreate).toHaveBeenCalledTimes(1);
    expect(getOrCreate.mock.calls[0][0])
      .toBe(`cdnlive:${COLON_MATCH_ID}:daddy:2026-12-11:evertonw-arsenalw`);
    expect(result.streams).toEqual([]);
  });

  test('still applies the replay part suffix', async () => {
    await handleStream('tv', 'nuvio_sport_fixture:1:2');

    expect(findMatch).toHaveBeenCalledWith('fixture');
  });
});

describe('handleMeta: colon-containing match ids', () => {
  test('returns the real match meta with the full id', async () => {
    const result = await handleMeta('tv', ADDON_ID, {});

    expect(findMatch).toHaveBeenCalledWith(COLON_MATCH_ID);
    expect(result.meta).toBeTruthy();
    expect(result.meta.id).toBe(ADDON_ID);
    expect(result.meta.name).toContain('Everton');
  });

  test('falls back to the full id for an unknown match instead of dropping its tail', async () => {
    const unknown = 'nuvio_sport_cdn_daddy:2026-12-11:not-in-catalog';
    const result = await handleMeta('tv', unknown, {});

    expect(result.meta.id).toBe(unknown);
  });
});
