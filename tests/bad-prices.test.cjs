const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function calculator() {
  const html = fs.readFileSync('public/bad.html', 'utf8');
  const script = html.split('<script>')[1].split('HM_bootstrap().then')[0];
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '', checked: false, dataset: { manual: 'false' } });
    return elements.get(id);
  };
  const context = vm.createContext({ document: { getElementById: element } });
  vm.runInContext(script, context);
  const config = fs.readFileSync('public/config.js', 'utf8').split('/* ---------- Cloud-Sync')[0];
  vm.runInContext(config + '\nsettings.prices = PRICE_DEFAULTS;', context);
  element('bad-typ').value = 'komplett';
  element('bad-size').value = '6';
  element('bad-zustand').value = '1';
  const calc = () => vm.runInContext('calc()', context);
  return { element, calc };
}

test('all three package prices change with renovation type', () => {
  const { element, calc } = calculator();
  assert.deepEqual(Object.values(calc().pkgs).map(p => p.main), [15470, 17612, 20468]);
  element('bad-typ').value = 'dusche';
  assert.deepEqual(Object.values(calc().pkgs).map(p => p.main), [7973, 9401, 11543]);
});

test('all three package prices change with floor area', () => {
  const { element, calc } = calculator();
  element('bad-size').value = '10';
  assert.deepEqual(Object.values(calc().pkgs).map(p => p.main), [19040, 22610, 27370]);
});

test('displayed automatic values do not override calculation; explicit manual values do', () => {
  const { element, calc } = calculator();
  element('pkg-basic-price').value = '15470';
  element('bad-size').value = '10';
  assert.equal(calc().pkgs.basic.main, 19040);
  element('pkg-basic-price').dataset.manual = 'true';
  element('pkg-basic-price').value = '18000';
  assert.equal(calc().pkgs.basic.main, 18000);
  assert.equal(calc().pkgs.comfort.main, 22610);
});