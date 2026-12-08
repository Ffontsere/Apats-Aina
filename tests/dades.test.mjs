// Dades i sincronia amb el Gist (index.html): validació i fusió a tres bandes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load-app.mjs';

const { validateState, mergeStates } = loadApp(['validateState', 'mergeStates']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('validateState: un estat buit o estrany dona l\'estat per defecte', () => {
  for (const raw of [null, undefined, 'x', [], 42]) {
    const s = plain(validateState(raw));
    assert.deepEqual(Object.keys(s).sort(), ['feedback', 'inventory', 'mealOverrides', 'menus', 'shopDone', 'updatedAt']);
    assert.deepEqual(s.inventory, []);
  }
});

test('validateState: neteja camps de tipus incorrecte sense perdre la resta', () => {
  const s = plain(validateState({ feedback: { a: 1 }, mealOverrides: 'x', inventory: [{ name: 'Ous' }, { qty: 2 }, null], menus: { '2026-05': {} }, updatedAt: 5 }));
  assert.deepEqual(s.feedback, { a: 1 });
  assert.deepEqual(s.mealOverrides, {});
  assert.deepEqual(s.inventory, [{ name: 'Ous' }]);
  assert.deepEqual(s.menus, { '2026-05': {} });
  assert.equal(s.updatedAt, 5);
});

const base = { feedback: { d1: { sat: 1 } }, mealOverrides: { x: 'a' }, shopDone: {}, menus: {}, inventory: [{ name: 'Ous' }], updatedAt: 1 };

test('mergeStates: canvis de tots dos aparells en claus diferents es conserven', () => {
  const local = { ...base, mealOverrides: { x: 'a', y: 'local' } };
  const remote = { ...base, mealOverrides: { x: 'a', z: 'remot' } };
  assert.deepEqual(plain(mergeStates(base, local, remote)).mealOverrides, { x: 'a', y: 'local', z: 'remot' });
});

test('mergeStates: la mateixa clau tocada pels dos, mana el local', () => {
  const local = { ...base, mealOverrides: { x: 'local' } };
  const remote = { ...base, mealOverrides: { x: 'remot' } };
  assert.equal(plain(mergeStates(base, local, remote)).mealOverrides.x, 'local');
});

test('mergeStates: un esborrat local s\'aplica si l\'altre no l\'ha tocat', () => {
  const local = { ...base, mealOverrides: {} };
  assert.deepEqual(plain(mergeStates(base, local, base)).mealOverrides, {});
  const remote = { ...base, mealOverrides: { x: 'canviat al mòbil' } };
  assert.equal(plain(mergeStates(base, local, remote)).mealOverrides.x, 'canviat al mòbil', 'si l\'altre l\'ha canviat, no es perd');
});

test('mergeStates: inventari local només mana si s\'ha canviat aquí', () => {
  const remote = { ...base, inventory: [{ name: 'Ous' }, { name: 'Llet' }] };
  assert.deepEqual(plain(mergeStates(base, base, remote)).inventory.map((i) => i.name), ['Ous', 'Llet']);
  const local = { ...base, inventory: [] };
  assert.deepEqual(plain(mergeStates(base, local, remote)).inventory, []);
});
