const test = require('node:test'), assert = require('node:assert');
const load = () => import('../src/spalten.ts');
test('ohne gespeicherte Spalten gelten die sechs Standardspalten', async () => {
  const { parseSpalten } = await load();
  for (const raw of [null, 'kaputt', '{}']) assert.deepEqual(parseSpalten(raw).map((s) => s.key), ['anfrage', 'besichtigung', 'angebot', 'arbeit', 'abrechnung', 'erledigt']);
});
test('Umbenennen behält Schlüssel und Bedeutung, Standardspalten fehlen nie', async () => {
  const { parseSpalten, findSpalte } = await load();
  const l = parseSpalten(JSON.stringify({ spalten: [{ key: 'sx', label: 'Material', art: 'laufend', color: '#123456' }, { key: 'arbeit', label: 'Baustelle', art: 'vor' }] }));
  assert.equal(l.length, 7);
  assert.equal(findSpalte(l, 'arbeit').label, 'Baustelle');
  assert.equal(findSpalte(l, 'baustelle').art, 'laufend');
  assert.equal(findSpalte(l, 'gibt es nicht'), undefined);
});
