'use strict';

const { manifest } = require('../src/manifest');

test('nuvio_sports_networks catalog exposes genre filter options including USA TV', () => {
  const networksCatalog = manifest.catalogs.find(c => c.id === 'nuvio_sports_networks');
  expect(networksCatalog).toBeDefined();
  const genreExtra = networksCatalog.extra.find(e => e.name === 'genre');
  expect(genreExtra).toBeDefined();
  expect(genreExtra.options).toContain('USA TV');
  expect(genreExtra.options).toContain('UK TV');
});
