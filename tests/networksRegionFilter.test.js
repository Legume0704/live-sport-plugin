jest.mock('../src/services/StreamedWasmPool', () => ({
  resolveWasmStream: jest.fn(),
  shutdown: jest.fn()
}));

const container = require('../src/container');
const TeamLogoService = require('../src/services/TeamLogoService');
TeamLogoService.prototype.findTeamLogo = async () => null;
const { handleCatalog } = require('../src/catalog');
const { manifest } = require('../src/manifest');
const fs = require('fs');
const path = require('path');

const channel = (id, title, league) => ({
  id,
  title,
  category: 'networks',
  isChannel: true,
  league,
  date: '0',
  status: 'live',
  sources: [{ source: 'dlv', id, name: title, url: `https://cdn.example.com/${id}.m3u8` }]
});

describe('networks region filter', () => {
  beforeAll(() => {
    container.resolve('matchAggregator').syncMatches = async () => [];
    container.resolve('cronService').syncing = true; // block ensureFresh
    const tls = container.resolve('teamLogoService');
    tls.findTeamLogo = async () => null;
    tls.getLeagueLogo = () => null;
    tls.getTeamLogo = () => null;
    container.resolve('cacheService').setMatches([
      channel('us-espn', 'ESPN USA', 'USA'),
      channel('us-fox', 'Fox News', 'USA'),
      channel('uk-bbc', 'BBC One', 'UK'),
      channel('ca-ctv', 'CTV', 'Canada')
    ]);
  });

  test('manifest exposes a persistent networksFilter config key', () => {
    const key = manifest.config.find(c => c.key === 'networksFilter');
    expect(key).toBeDefined();
    expect(key.default).toBe('all');
  });

  test('networksFilter=us keeps only US channels', async () => {
    const res = await handleCatalog('tv', 'nuvio_sports_networks', {}, { networksFilter: 'us' });
    const ids = res.metas.map(m => m.id);
    expect(ids.some(id => id.includes('us-espn'))).toBe(true);
    expect(ids.some(id => id.includes('us-fox'))).toBe(true);
    expect(ids.some(id => id.includes('uk-bbc'))).toBe(false);
    expect(ids.some(id => id.includes('ca-ctv'))).toBe(false);
  });

  test('networksFilter=all (and omitted) keeps every channel', async () => {
    const explicit = await handleCatalog('tv', 'nuvio_sports_networks', {}, { networksFilter: 'all' });
    const implicit = await handleCatalog('tv', 'nuvio_sports_networks', {}, {});
    for (const res of [explicit, implicit]) {
      const ids = res.metas.map(m => m.id);
      expect(ids.some(id => id.includes('us-espn'))).toBe(true);
      expect(ids.some(id => id.includes('uk-bbc'))).toBe(true);
      expect(ids.some(id => id.includes('ca-ctv'))).toBe(true);
    }
  });

  test('genre=USA TV still composes with networksFilter=us', async () => {
    const res = await handleCatalog(
      'tv',
      'nuvio_sports_networks',
      { genre: 'USA TV' },
      { networksFilter: 'us' }
    );
    const ids = res.metas.map(m => m.id);
    expect(ids.some(id => id.includes('us-espn'))).toBe(true);
    expect(ids.some(id => id.includes('uk-bbc'))).toBe(false);
  });
});

describe('configure page networksFilter wiring', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'configure.html'), 'utf8');
  const script = (() => {
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!m) throw new Error('configure.html has no inline <script> block');
    return m[1];
  })();

  test('renders a networksFilter select with all + us options', () => {
    expect(html).toMatch(/<select[^>]*id="networksFilter"/);
    expect(html).toMatch(/<option value="all">All countries<\/option>/);
    expect(html).toMatch(/<option value="us">US channels only<\/option>/);
  });

  test('hydrates from existingConfig and serializes into config', () => {
    expect(script).toMatch(/getElementById\(\s*'networksFilter'\s*\)/);
    expect(script).toMatch(/existingConfig\.networksFilter\s*===\s*'us'/);
    expect(script).toMatch(/config\.networksFilter\s*=\s*'us'/);
  });

  test('re-derives the URL and summary when changed', () => {
    expect(script).toMatch(/networksFilterSelect\.addEventListener\(\s*'change'\s*,\s*updateLink\s*\)/);
    expect(script).toMatch(/Live TV region/);
  });
});
