// Dades i sincronia amb el Gist (index.html): validació i fusió a tres bandes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load-app.mjs';

const { validateState, mergeStates } = loadApp(['validateState', 'mergeStates']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('validateState: un estat buit o estrany dona l\'estat per defecte', () => {
  for (const raw of [null, undefined, 'x', [], 42]) {
    const s = plain(validateState(raw));
    assert.deepEqual(Object.keys(s).sort(), ['dishes', 'feedback', 'inventory', 'mealOverrides', 'menus', 'shopDone', 'updatedAt']);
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
  // Aquí s'han tret els ous; la llet l'ha afegida l'altre mòbil i no es perd.
  assert.deepEqual(plain(mergeStates(base, local, remote)).inventory, [{ name: 'Llet' }]);
});

test('mergeStates: dos mòbils editen dies diferents del mateix mes i no es trepitgen', () => {
  const mes = (d) => ({ '2026-12': { school: { d17: { text: 'A' } }, dinners: { d20: 'x', d21: 'y' }, ...d } });
  const b = { ...base, menus: mes() };
  const local = { ...base, menus: mes({ dinners: { d20: 'local', d21: 'y' } }) };
  const remote = { ...base, menus: mes({ school: { d17: { text: 'Editat per B' } } }) };
  const m = plain(mergeStates(b, local, remote)).menus['2026-12'];
  assert.equal(m.school.d17.text, 'Editat per B');
  assert.deepEqual(m.dinners, { d20: 'local', d21: 'y' });
});

test('mergeStates: un mes importat a l\'altre mòbil mana sobre la proposta automàtica d\'aquest', () => {
  const local = { ...base, menus: { '2027-01': { school: {}, dinners: { d8: 'proposta' } } } };
  const remote = { ...base, menus: { '2027-01': { school: { d8: { text: 'Escola' } }, dinners: { d8: 'importat' } } } };
  const m = plain(mergeStates(base, local, remote)).menus['2027-01'];
  assert.equal(m.dinners.d8, 'importat');
  assert.equal(m.school.d8.text, 'Escola');
});

test('mergeStates: valoració i comentari del mateix àpat, un a cada mòbil', () => {
  const local = { ...base, feedback: { d1: { sat: 1, amount: 'tot' } } };
  const remote = { ...base, feedback: { d1: { sat: 1, comment: 'nota' } } };
  assert.deepEqual(plain(mergeStates(base, local, remote)).feedback.d1, { sat: 1, amount: 'tot', comment: 'nota' });
});

test('plats propis: validateState els neteja, un estat antic no en té i es fusionen', () => {
  const bo = { name: 'Canelons', cats: ['pasta'], ingredients: ['Pasta'], propose: true };
  const s = plain(validateState({ dishes: { 'meu-canelons': { ...bo, cats: ['pasta', 'inventada'] }, 'pasta-pesols': bo, 'meu-x': { cats: [] }, '__proto__x': 1 } }));
  assert.deepEqual(s.dishes, { 'meu-canelons': bo });
  assert.deepEqual(plain(validateState({ feedback: {} })).dishes, {});
  const m = plain(mergeStates(base, { ...base, dishes: { 'meu-a': bo } }, { ...base, dishes: { 'meu-b': bo } }));
  assert.deepEqual(Object.keys(m.dishes).sort(), ['meu-a', 'meu-b']);
});

test('data de naixement: es valida i cap mòbil la perd', () => {
  assert.equal(validateState({ birth: '2020-06-10' }).birth, '2020-06-10');
  assert.equal('birth' in validateState({ birth: 'ahir' }), false);
  const amb = { ...base, birth: '2020-06-10' };
  assert.equal(mergeStates(base, amb, base).birth, '2020-06-10', 'posada aquí');
  assert.equal(mergeStates(base, base, amb).birth, '2020-06-10', 'posada a l\'altre');
  assert.equal(mergeStates(amb, amb, base).birth, '2020-06-10', 'un mòbil antic l\'ha esborrada');
  assert.equal(mergeStates(amb, { ...amb, birth: '2020-06-11' }, amb).birth, '2020-06-11', 'corregida aquí');
});
