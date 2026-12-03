const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function editor(positions) {
  const html = fs.readFileSync('public/angebot.html', 'utf8');
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '', hidden: true, dispatchEvent() {}, focus() {} });
    return elements.get(id);
  };
  const state = { positions };
  const context = vm.createContext({ state, document: { getElementById: element }, Event: class {}, setVal: (id, value) => element(id).value = String(value), renderPositionsList() {}, render() {}, alert: message => { throw Error(message); } });
  vm.runInContext(html.slice(html.indexOf('let editingPosition ='), html.indexOf('function categoryLabel(')), context);
  return { state, element, run: code => vm.runInContext(code, context) };
}

test('editing changes an existing position and recalculates quantity times unit price without adding a duplicate', () => {
  const e = editor([{ desc: 'Wand', amt: 80, qty: 2, ep: 40, unit: 'm²' }]);
  e.run('editPosition(0)');
  e.element('pos-desc').value = 'Neue Wand';
  e.element('pos-qty').value = '3';
  e.element('pos-amt').value = '50';
  e.run('addPosition()');
  assert.equal(e.state.positions.length, 1);
  assert.equal(e.state.positions[0].desc, 'Neue Wand');
  assert.equal(e.state.positions[0].amt, 150);
});

test('positions move up and down and stay inside list boundaries', () => {
  const e = editor([{ desc: 'A' }, { desc: 'B' }, { desc: 'C' }]);
  e.run('movePosition(1, -1)');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['B', 'A', 'C']);
  e.run('movePosition(0, -1); movePosition(0, 1); movePosition(2, 1)');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['A', 'B', 'C']);
});

test('moving while editing keeps the edit attached to the original item; cancel leaves values unchanged', () => {
  const e = editor([{ desc: 'A', amt: 10 }, { desc: 'B', amt: 20 }]);
  e.run('editPosition(0); movePosition(0, 1)');
  e.element('pos-desc').value = 'A geändert';
  e.run('addPosition()');
  assert.equal(e.state.positions[0].desc, 'B');
  assert.equal(e.state.positions[1].desc, 'A geändert');
  e.run('editPosition(1)');
  e.element('pos-amt').value = '999';
  e.run('cancelPositionEdit()');
  assert.equal(e.state.positions[1].amt, 10);
});

test('new positions are sorted by category like in the offer: fixed services first, uncategorized last', () => {
  const e = editor([
    { desc: 'Ohne Kategorie', amt: 10, categoryId: '' },
    { desc: 'Abriss-Position', amt: 20, categoryId: 'abriss' },
    { desc: 'Maler-Position', amt: 30, categoryId: 'maler' }
  ]);
  e.run('sortPositionsByCategory()');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['Maler-Position', 'Abriss-Position', 'Ohne Kategorie']);
  e.element('pos-desc').value = 'Boden-Position';
  e.element('pos-qty').value = '1';
  e.element('pos-amt').value = '40';
  e.element('pos-category').value = 'boden';
  e.run('addPosition()');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['Maler-Position', 'Boden-Position', 'Abriss-Position', 'Ohne Kategorie']);
});

test('sorting keeps the active edit attached to its position', () => {
  const e = editor([
    { desc: 'A', amt: 10, categoryId: 'abriss' },
    { desc: 'B', amt: 20, categoryId: 'maler' }
  ]);
  e.run('editPosition(0)');
  e.element('pos-category').value = 'entr';
  e.run('addPosition()');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['A', 'B']);
  assert.equal(e.state.positions[0].categoryId, 'entr');
});

test('dragging across several positions preserves order and the active edit target', () => {
  const e = editor([{ desc: 'A', amt: 10 }, { desc: 'B', amt: 20 }, { desc: 'C', amt: 30 }, { desc: 'D', amt: 40 }]);
  e.run('editPosition(2); reorderPosition(0, 3)');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['B', 'C', 'D', 'A']);
  e.element('pos-desc').value = 'C bearbeitet';
  e.run('addPosition(); editPosition(2); reorderPosition(3, 0)');
  e.element('pos-desc').value = 'D bearbeitet';
  e.run('addPosition()');
  assert.deepEqual(e.state.positions.map(p => p.desc), ['A', 'B', 'C bearbeitet', 'D bearbeitet']);
});