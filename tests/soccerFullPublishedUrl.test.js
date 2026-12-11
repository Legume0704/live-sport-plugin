'use strict';
const { rewriteAddonUrl, REWRITE_SCAN_PREFIXES } = require('../src/services/AddonUrlRewriter');

const bases = {
  currentBaseUrl: 'https://addon.example',
  streamBaseUrl: 'https://addon.example'
};

test.each([
  '/api/soccerfull/manifest?url=https%3A%2F%2Fcdn.example%2Fa.m3u8',
  'http://localhost:7000/api/soccerfull/manifest?url=https%3A%2F%2Fcdn.example%2Fa.m3u8'
])('publishes the SoccerFull manifest with the request base: %s', value => {
  expect(rewriteAddonUrl(value, bases)).toBe('https://addon.example/api/soccerfull/manifest?url=https%3A%2F%2Fcdn.example%2Fa.m3u8');
});

test('ordinary upstream playlists remain unchanged', () => {
  const url = 'https://cdn.example/live.m3u8';
  expect(rewriteAddonUrl(url, bases)).toBe(url);
});

test('the response fast path scans for SoccerFull manifest URLs', () => {
  expect(REWRITE_SCAN_PREFIXES.some(prefix => '/api/soccerfull/manifest'.includes(prefix))).toBe(true);
});
