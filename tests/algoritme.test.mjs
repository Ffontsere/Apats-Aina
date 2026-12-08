// Algoritme de propostes (index.html): genera mesos sencers i comprova les regles
// del CLAUDE.md. Fa servir el menú escolar de maig del 2026 que hi ha al codi i un
// mes de vacances (agost del 2026). Cap dada del Gist real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load-app.mjs';

const fresh = () => ({ feedback: {}, mealOverrides: {}, inventory: [], shopDone: {}, menus: {} });
const A = loadApp(
  ['regenerateMonth', 'cascadeRecompute', 'RECIPES', 'DESSERTS', 'SCHOOL_MENUS', 'PROT', 'CARBS', 'WEEK_MAX', 'isFreeDay',
    'getSchoolMenu', 'recipeKeyIngredients', 'keyIngredients', 'MINOR_ING', 'splitSchoolDessert'],
  { provided: { state: fresh(), scheduleSave: () => {} } },
);
const { ctx, RECIPES: R, DESSERTS: D } = A;
const SCHOOL_MAIG = Object.fromEntries(Object.entries(A.SCHOOL_MENUS).filter(([k]) => k.startsWith('2026-05')));

function genera(ym, school, overrides = {}) {
  ctx.state = fresh();
  ctx.state.mealOverrides = overrides;
  ctx.state.menus[ym] = { school, dinners: {}, weekendLunches: {}, desserts: {} };
  A.regenerateMonth(ym);
  return ctx.state.menus[ym];
}
const diesDe = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
};
const prot = (cats) => A.PROT.filter((c) => cats.includes(c));
// Dinar de referència del dia: escola (dia lectiu) o el que proposa l'app (dia lliure)
function dinar(M, k) {
  if (A.isFreeDay(k)) { const id = M.weekendLunches[k]; return { id, cats: R[id].cats, text: R[id].ingredients.map((i) => i.n).join(' · ') }; }
  const s = A.getSchoolMenu(k);
  return { id: null, cats: s.cats, text: s.text };
}

const CASOS = [['maig del 2026 (escola)', '2026-05', SCHOOL_MAIG], ['agost del 2026 (vacances)', '2026-08', {}]];

for (const [nom, ym, school] of CASOS) {
  const M = genera(ym, school);
  const dies = diesDe(ym);

  test(`${nom}: cada dia té sopar, i els dies lliures també dinar`, () => {
    for (const k of dies) {
      assert.ok(R[M.dinners[k]], `${k}: sopar`);
      if (A.isFreeDay(k)) assert.ok(R[M.weekendLunches[k]], `${k}: dinar`);
    }
  });

  test(`${nom}: el sopar no repeteix proteïna ni carbohidrat del dinar (veto dur)`, () => {
    for (const k of dies) {
      const ref = dinar(M, k).cats, sop = R[M.dinners[k]].cats;
      const rep = [...A.PROT, ...A.CARBS].filter((c) => ref.includes(c) && sop.includes(c));
      assert.deepEqual(rep, [], `${k}: dinar ${ref} / sopar ${M.dinners[k]} ${sop}`);
    }
  });

  test(`${nom}: dinar i sopar del mateix dia mai són la mateixa recepta`, () => {
    for (const k of dies) if (A.isFreeDay(k)) assert.notEqual(M.weekendLunches[k], M.dinners[k], k);
  });

  test(`${nom}: el sopar no comparteix ingredient principal amb el dinar`, () => {
    for (const k of dies) {
      const ref = A.keyIngredients(dinar(M, k).text);
      const comuns = [...A.recipeKeyIngredients(M.dinners[k])].filter((t) => ref.has(t) && !A.MINOR_ING.has(t));
      assert.deepEqual(comuns, [], `${k}: ${M.dinners[k]}`);
    }
  });

  test(`${nom}: dos sopars seguits mai porten la mateixa proteïna`, () => {
    for (let i = 1; i < dies.length; i++) {
      const a = prot(R[M.dinners[dies[i - 1]]].cats), b = prot(R[M.dinners[dies[i]]].cats);
      assert.deepEqual([...a.filter((c) => b.includes(c))], [], `${dies[i - 1]} → ${dies[i]}`);
    }
  });

  test(`${nom}: cap recepta es repeteix en menys de 14 dies`, () => {
    const vist = new Map();
    for (const k of dies) for (const id of [M.weekendLunches[k], M.dinners[k]].filter(Boolean)) {
      if (vist.has(id)) assert.ok((new Date(k) - new Date(vist.get(id))) / 864e5 >= 14, `${id}: ${vist.get(id)} i ${k}`);
      vist.set(id, k);
    }
  });

  test(`${nom}: setmanes senceres dins dels màxims de peix, carn i ou`, () => {
    for (let i = 0; i < dies.length; i++) {
      if (new Date(dies[i] + 'T12:00:00').getDay() !== 1 || i + 7 > dies.length) continue; // dilluns amb setmana sencera
      const cnt = {}, nomesDinars = {};
      for (const k of dies.slice(i, i + 7)) {
        prot(dinar(M, k).cats).forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; nomesDinars[c] = (nomesDinars[c] || 0) + 1; });
        prot(R[M.dinners[k]].cats).forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; });
      }
      // Si l'escola ja supera el màxim, els sopars no hi poden fer res: només s'exigeix no afegir-n'hi.
      for (const [c, max] of Object.entries({ peix: 3, carn: 4, ou: 4 })) // CLAUDE.md
        assert.ok((cnt[c] || 0) <= Math.max(max, nomesDinars[c] || 0), `setmana del ${dies[i]}: ${c} ${cnt[c]} > ${max}`);
    }
  });

  test(`${nom}: postres de temporada, fruita al dinar de casa i mai dos làctics el mateix dia`, () => {
    const mes = Number(ym.slice(5, 7));
    const lactic = (id) => !!id && D[id].cats.includes('lactic');
    for (const k of dies) {
      const dl = M.desserts[k + '-lunch'], dd = M.desserts[k + '-dinner'];
      assert.ok(D[dd], `${k}: postre del sopar`);
      for (const id of [dl, dd].filter(Boolean)) assert.ok(D[id].months.includes(mes), `${k}: ${id} fora de temporada`);
      if (A.isFreeDay(k)) assert.ok(!lactic(dl), `${k}: làctic al dinar de casa`);
      const escolaLactic = !A.isFreeDay(k) && !!A.splitSchoolDessert(A.getSchoolMenu(k).text)?.cats.includes('lactic');
      assert.ok(!(lactic(dd) && (lactic(dl) || escolaLactic)), `${k}: dos làctics`);
    }
  });

  test(`${nom}: determinista (mateixa entrada, mateixa proposta)`, () => {
    assert.deepEqual(JSON.parse(JSON.stringify(genera(ym, school))), JSON.parse(JSON.stringify(M)));
  });
}

test('receptes sense mantega i, les de peix, amb el pas de les espines', () => {
  for (const [id, r] of Object.entries(R)) {
    assert.ok(!r.ingredients.some((i) => /mantega/i.test(i.n)), `${id}: mantega`);
    if (r.cats.includes('peix') && !/tonyina|gamb|sípia|calamar/i.test(r.name + r.ingredients.map((i) => i.n).join(' ')))
      assert.ok(r.steps.some((s) => /espin/i.test(s)), `${id}: falta comprovar espines`);
  }
});

test('un sopar triat a mà no el canvia cap recàlcul', () => {
  const fix = Object.keys(R).find((id) => R[id].cats.includes('ou'));
  genera('2026-05', SCHOOL_MAIG, { '2026-05-12-dinner': fix });
  ctx.state.mealOverrides['2026-05-11-lunch'] = 'Macarrons amb tomàquet';
  A.cascadeRecompute('2026-05-11');
  assert.equal(ctx.state.menus['2026-05'].dinners['2026-05-12'], undefined, 'no es desa cap proposta per sobre');
  assert.equal(ctx.state.mealOverrides['2026-05-12-dinner'], fix);
});

test('un dia lectiu dins de vacances torna a ser lectiu si té menú escolar', () => {
  ctx.state = fresh();
  assert.equal(A.isFreeDay('2026-08-04'), true);
  ctx.state.menus['2026-08'] = { school: { '2026-08-04': { text: 'Arròs · Lluç · Fruita', cats: ['arros', 'peix'] } } };
  assert.equal(A.isFreeDay('2026-08-04'), false);
  assert.equal(A.isFreeDay('2026-08-08'), true, 'dissabte');
});
