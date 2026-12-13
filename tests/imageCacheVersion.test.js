'use strict';

// Coil (Nuvio's image loader) keys its disk cache on the full URL and serves a
// still-fresh entry without revalidating, so corrected artwork at an unchanged
// URL stays invisible until the cached response ages out. Every generated
// artwork URL must therefore carry a version query so a bump forces a refetch.

const imageService = require('../src/services/ImageService');

const BASE = 'http://localhost:7000';
const urls = {
  placeholder: () => imageService.placeholderUrl(BASE, 'ESPN USA', '3b82f6', 'poster'),
  proxy: () => imageService.proxyUrl(BASE, 'https://cdn.example/logo.png', { text: 'ESPN', color: '333333' }),
  sport: () => imageService.sportPosterUrl(BASE, 'football'),
  date: () => imageService.datePosterUrl(BASE, 'September 19, 2026', 12, 'football'),
  match: () => imageService.matchCardUrl(BASE, { title: 'A vs B' }),
};

describe('generated artwork URLs carry a cache-busting version', () => {
  test.each(Object.entries(urls))('%s URL carries a v query param', (_name, build) => {
    expect(build()).toMatch(/[?&]v=[^&]+/);
  });

  test('proxy URL keeps its existing params and appends the version last', () => {
    const url = urls.proxy();
    expect(url).toContain('/img?url=');
    expect(url).toContain('&text=ESPN');
    expect(url).toMatch(/&v=[^&]+$/);
  });

  test('match card without any fields stays bare', () => {
    expect(imageService.matchCardUrl(BASE, {})).toBe(`${BASE}/img/match`);
  });
});
