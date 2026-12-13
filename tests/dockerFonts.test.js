'use strict';

// Regression guard for generated poster text.
//
// The app rasterizes SVG cards (posters, match cards, date/sport cards) with
// sharp. On node:*-slim there are no fonts, so librsvg/Pango draws every glyph
// as an empty box. The Dockerfile must install fontconfig plus font packages.

const fs = require('fs');
const path = require('path');

const dockerfile = fs.readFileSync(path.join(__dirname, '..', 'Dockerfile'), 'utf8');

test('Dockerfile installs fontconfig so librsvg can resolve fonts', () => {
  expect(dockerfile).toMatch(/apt-get install[^\n]*fontconfig|fontconfig/);
});

test('Dockerfile installs Latin and Noto font families used by poster text', () => {
  expect(dockerfile).toMatch(/fonts-dejavu-core/);
  expect(dockerfile).toMatch(/fonts-noto-core/);
});
