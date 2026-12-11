'use strict';

/**
 * Regression suite for the add-on URL rewriter.
 *
 * A self-hosted deployment without ADDON_URL falls back to the process address,
 * which inside a container is the Docker bridge IP (e.g. http://172.21.0.2:7000).
 * DaddyLive mints `${BASE_URL}/api/manifest?...`, and streams.js appends
 * `.m3u8` for player inference, producing `/api/manifest.m3u8?url=...`.
 *
 * The old absolute-URL matcher only accepted a file extension at end-of-string
 * (`(?:[?/].*|\.[A-Za-z0-9]+)?$`), so the extension-plus-query form was skipped
 * and the container address leaked to the player, which then timed out. These
 * tests pin the fixed ordering and the byte-for-byte preservation of the query
 * string, which carries upstream CDN tokens and the recovery key.
 */

const {
  rewriteAddonUrl,
  matchesRewritePrefix,
  REWRITE_SCAN_PREFIXES
} = require('../src/services/AddonUrlRewriter');

const LAN = 'http://192.168.4.143:7000';
const STREAM = 'https://stream.example.com';
const sameOrigin = { currentBaseUrl: LAN, streamBaseUrl: LAN };
const splitOrigin = { currentBaseUrl: LAN, streamBaseUrl: STREAM };

const MANIFEST_QUERY = '?url=https%3A%2F%2Fcdn.hdm1.net%2FESPN2%2Findex.m3u8%3Ftoken%3Dabc&referer=https%3A%2F%2Fwideiptv.top%2F&origin=https%3A%2F%2Fwideiptv.top&hlsua=Mozilla%2F5.0&rck=daddylive%3Acdn_ch_xx_espn-2%3A45';

describe('rewriteAddonUrl: absolute URLs minted from a container address', () => {
  test('rewrites /api/manifest.m3u8?url=... (extension before query)', () => {
    const url = `http://172.21.0.2:7000/api/manifest.m3u8${MANIFEST_QUERY}`;
    expect(rewriteAddonUrl(url, sameOrigin)).toBe(`${LAN}/api/manifest.m3u8${MANIFEST_QUERY}`);
  });

  test('preserves the query string byte-for-byte, including tokens and rck', () => {
    const url = `http://172.21.0.2:7000/api/manifest.m3u8${MANIFEST_QUERY}`;
    expect(rewriteAddonUrl(url, sameOrigin).slice(LAN.length)).toBe(`/api/manifest.m3u8${MANIFEST_QUERY}`);
  });

  test('rewrites extensionless /api/manifest?url=...', () => {
    const url = `http://172.21.0.2:7000/api/manifest${MANIFEST_QUERY}`;
    expect(rewriteAddonUrl(url, sameOrigin)).toBe(`${LAN}/api/manifest${MANIFEST_QUERY}`);
  });

  test('rewrites the other addon stream endpoints', () => {
    const cases = [
      'http://172.21.0.2:7000/api/dash/index.m3u8?d=signed',
      'http://172.21.0.2:7000/api/hls/channel.m3u8?sig=1',
      'http://172.21.0.2:7000/hls/resource?u=upstream',
      'http://172.21.0.2:7000/api/mp4proxy?id=1',
      'http://172.21.0.2:7000/api/fastmp4?id=1',
      'http://172.21.0.2:7000/api/hlschunk?u=1',
      'http://172.21.0.2:7000/api/soccerfull?id=1',
      'http://172.21.0.2:7000/api/scorezone/manifest/a/b.m3u8'
    ];
    for (const url of cases) {
      expect(rewriteAddonUrl(url, sameOrigin)).toBe(LAN + url.slice('http://172.21.0.2:7000'.length));
    }
  });

  test('rewrites metadata URLs that carry an extension followed by a query', () => {
    expect(rewriteAddonUrl('http://172.21.0.2:7000/logo.png?cache=1', sameOrigin))
      .toBe(`${LAN}/logo.png?cache=1`);
    expect(rewriteAddonUrl('http://172.21.0.2:7000/img?id=1', sameOrigin))
      .toBe(`${LAN}/img?id=1`);
    expect(rewriteAddonUrl('http://172.21.0.2:7000/posters/replays/goal.jpg', sameOrigin))
      .toBe(`${LAN}/posters/replays/goal.jpg`);
  });
});

describe('rewriteAddonUrl: relative URLs', () => {
  test('prefixes relative stream paths with the stream origin', () => {
    expect(rewriteAddonUrl(`/api/manifest.m3u8${MANIFEST_QUERY}`, sameOrigin))
      .toBe(`${LAN}/api/manifest.m3u8${MANIFEST_QUERY}`);
    expect(rewriteAddonUrl('/api/dash/index.m3u8?d=signed', splitOrigin))
      .toBe(`${STREAM}/api/dash/index.m3u8?d=signed`);
  });

  test('prefixes relative metadata paths with the addon origin', () => {
    expect(rewriteAddonUrl('/img/match?id=1', splitOrigin)).toBe(`${LAN}/img/match?id=1`);
    expect(rewriteAddonUrl('/posters/a.jpg', splitOrigin)).toBe(`${LAN}/posters/a.jpg`);
  });
});

describe('rewriteAddonUrl: split stream origin', () => {
  test('stream endpoints use the stream origin while metadata stays on the addon origin', () => {
    const manifest = `http://172.21.0.2:7000/api/manifest.m3u8${MANIFEST_QUERY}`;
    expect(rewriteAddonUrl(manifest, splitOrigin)).toBe(`${STREAM}/api/manifest.m3u8${MANIFEST_QUERY}`);
    expect(rewriteAddonUrl('http://172.21.0.2:7000/logo.png', splitOrigin)).toBe(`${LAN}/logo.png`);
  });
});

describe('rewriteAddonUrl: leaves third-party and lookalike URLs untouched', () => {
  test('does not touch direct CDN playlists', () => {
    const cdn = 'https://cdn.example.com/live/index.m3u8?token=abc';
    expect(rewriteAddonUrl(cdn, sameOrigin)).toBe(cdn);
    const segment = 'https://cdn.example.com/hls/seg-1.ts';
    expect(rewriteAddonUrl(segment, sameOrigin)).toBe(segment);
  });

  test('does not touch lookalike addon paths', () => {
    for (const url of [
      '/api/leaflet?x=1',
      '/imgs/logo.png',
      'http://172.21.0.2:7000/api/leaflet?x=1',
      'http://172.21.0.2:7000/imgs/logo.png'
    ]) {
      expect(rewriteAddonUrl(url, sameOrigin)).toBe(url);
    }
  });

  test('passes through non-string values', () => {
    for (const value of [null, undefined, 42, {}, []]) {
      expect(rewriteAddonUrl(value, sameOrigin)).toBe(value);
    }
  });
});

describe('matcher helpers', () => {
  test('matches complete endpoint names only', () => {
    expect(matchesRewritePrefix('/api/hls', '/api/hls')).toBe(true);
    expect(matchesRewritePrefix('/api/hls/seg.ts', '/api/hls')).toBe(true);
    expect(matchesRewritePrefix('/api/hlsomething', '/api/hls')).toBe(false);
  });

  test('scan prefixes cover the endpoints handled by the rewriter', () => {
    for (const prefix of ['/api/manifest', '/api/dash', '/hls/resource', '/api/scorezone', '/img', '/logo']) {
      expect(REWRITE_SCAN_PREFIXES).toContain(prefix);
    }
  });
});
