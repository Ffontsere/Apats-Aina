// Algoritme de propostes (index.html): genera mesos sencers i comprova les regles
// del CLAUDE.md. Fa servir el menú escolar de maig del 2026 que hi ha al codi i un
// mes de vacances (agost del 2026). Cap dada del Gist real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load-app.mjs';

const fresh = () => ({ feedback: {}, mealOverrides: {}, inventory: [], shopDone: {}, menus: {}, dishes: {} });
let avui = '2026-05-01'; // «avui» de les proves: es pot canviar dins d'una prova
const A = loadApp(
  ['ageOn', 'ageRules', 'parseBirth', 'portionText', 'dessertTip', 'ingQty', 'hasMercury', 'ensureMonthInState', 'syncDishes', 'saveDish', 'setMeal', 'inferCustomMealCats', 'isOccasional', 'mealSides', 'hasRedMeat', 'recipeText', 'RED_MAX', 'ALGO_V', 'regenerateMonth', 'cascadeRecompute', 'RECIPES', 'DESSERTS', 'SCHOOL_MENUS', 'PROT', 'CARBS', 'WEEK_MAX', 'isFreeDay',
    'getSchoolMenu', 'recipeKeyIngredients', 'keyIngredients', 'MINOR_ING', 'splitSchoolDessert'],
  { provided: { state: fresh(), scheduleSave: () => {}, todayKey: () => avui } },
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

test('receptes: les de peix porten el pas de les espines', () => {
  for (const [id, r] of Object.entries(R)) {
    if (r.cats.includes('peix') && !/tonyina|gamb|sípia|calamar/i.test(r.name + r.ingredients.map((i) => i.n).join(' ')))
      assert.ok(r.steps.some((s) => /espin/i.test(s)), `${id}: falta comprovar espines`);
  }
});

test('receptes segures per a menys de 3 anys: ou quallat, espinacs i bledes fins a 45 g, sense sal', () => {
  for (const [id, r] of Object.entries(R)) {
    if (r.retired) continue;
    const passos = r.steps.join(' ');
    assert.doesNotMatch(passos, /poc fet|babós|rovell (líquid|tou)|sense quallar/i, `${id}: ou cru`);
    assert.doesNotMatch(passos, /\b(salar|salpebrar|una mica de sal|pessic de sal)\b/i, `${id}: sal`);
    for (const i of r.ingredients) {
      const g = /espinac|bled/i.test(i.n) && /^(\d+)\s*g/.exec(i.q);
      if (g) assert.ok(Number(g[1]) <= 45, `${id}: ${i.n} ${i.q}`);
      if (/^caldo/i.test(i.n)) assert.match(i.n + i.q, /sense sal/i, `${id}: caldo amb sal`);
    }
  }
});

test('els plats retirats (tonyina de llauna, embotit) no es proposen mai', () => {
  const retirats = Object.keys(R).filter((id) => R[id].retired);
  assert.ok(retirats.length >= 8);
  for (const [, ym, school] of CASOS) {
    const M = genera(ym, school);
    for (const id of [...Object.values(M.dinners), ...Object.values(M.weekendLunches)]) assert.ok(!R[id].retired, id);
  }
});

test('carn vermella o processada: la proposta no passa del màxim setmanal', () => {
  const M = genera('2026-08', {});
  const dies = diesDe('2026-08');
  for (let i = 0; i + 7 <= dies.length; i++) {
    if (new Date(dies[i] + 'T12:00:00').getDay() !== 1) continue;
    const n = dies.slice(i, i + 7).flatMap((k) => [M.weekendLunches[k], M.dinners[k]]).filter((id) => id && A.hasRedMeat(A.recipeText(id))).length;
    assert.ok(n <= A.RED_MAX, `setmana del ${dies[i]}: ${n}`);
  }
  assert.equal(A.hasRedMeat('Estofat de porc'), true);
  assert.equal(A.hasRedMeat('Hamburguesa de gall dindi · Mandonguilles de lluç'), false);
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

test('un recàlcul no toca els dies passats ni els àpats ja valorats', () => {
  const M = genera('2026-05', SCHOOL_MAIG);
  const abans = { ...M.dinners };
  avui = '2026-05-15';
  try {
    ctx.state.feedback['2026-05-19-dinner'] = { sat: 'bé' };
    ctx.state.mealOverrides['2026-05-05-lunch'] = 'Truita de patates';
    A.cascadeRecompute('2026-05-05');
    for (const k of diesDe('2026-05')) if (k < avui) assert.equal(M.dinners[k], abans[k], k);
    assert.equal(M.dinners['2026-05-19'], abans['2026-05-19'], 'valorat');
  } finally { avui = '2026-05-01'; }
});

test('un plat retirat es conserva al passat i se substitueix als dies que venen', () => {
  const vell = Object.keys(R).find((id) => R[id].retired);
  const M = genera('2026-08', {});
  M.dinners['2026-08-03'] = vell; M.dinners['2026-08-20'] = vell;
  avui = '2026-08-10';
  try { A.regenerateMonth('2026-08'); } finally { avui = '2026-05-01'; }
  assert.equal(M.dinners['2026-08-03'], vell);
  assert.ok(!R[M.dinners['2026-08-20']].retired);
});

test('Nadal: de l\'1 al 7 de gener del 2027 hi ha dinar i sopar, sense xocs', () => {
  ctx.state = fresh();
  A.ensureMonthInState('2027-01');
  const M = ctx.state.menus['2027-01'];
  assert.equal(M.v, A.ALGO_V);
  for (const k of diesDe('2027-01').slice(0, 7)) {
    const l = R[M.weekendLunches[k]], d = R[M.dinners[k]];
    assert.ok(l && d, k);
    assert.deepEqual([...A.PROT, ...A.CARBS].filter((c) => l.cats.includes(c) && d.cats.includes(c)), [], k);
  }
});

// ---------- plats propis ----------
const desa = (d) => A.saveDish({ ingredients: [], propose: true, ...d });

test('plat propi: es desa, es torna a proposar i respecta el veto i els 14 dies', () => {
  ctx.state = fresh();
  const id = desa({ name: 'Canelons de verdures', cats: ['pasta', 'verdura'], ingredients: ['Pasta', 'Carbassó'] });
  assert.match(id, /^meu-canelons/);
  assert.equal(ctx.state.dishes[id].name, 'Canelons de verdures');
  ctx.state.menus['2026-08'] = { school: {}, dinners: {}, weekendLunches: {}, desserts: {} };
  A.regenerateMonth('2026-08');
  const M = ctx.state.menus['2026-08'], usos = [];
  for (const k of diesDe('2026-08')) {
    const l = M.weekendLunches[k], d = M.dinners[k];
    assert.deepEqual([...A.PROT, ...A.CARBS].filter((c) => R[l].cats.includes(c) && R[d].cats.includes(c)), [], k);
    if (l === id || d === id) usos.push(k);
  }
  assert.ok(usos.length >= 1, 'no s\'ha proposat mai');
  usos.slice(1).forEach((k, i) => assert.ok((new Date(k) - new Date(usos[i])) / 864e5 >= 14, `${usos[i]} i ${k}`));
  ctx.state = fresh(); A.syncDishes();
  assert.equal(R[id], undefined, 'sense l\'estat, el catàleg torna a l\'original');
});

test('plat propi: entra en un mes que ja té menú importat, sense trencar cap regla ni tocar el que és fix', () => {
  const M = genera('2026-05', SCHOOL_MAIG);
  const abans = { ...M.dinners };
  ctx.state.mealOverrides['2026-05-02-dinner'] = abans['2026-05-02'];
  const id = desa({ name: 'Crema de moniato i poma', cats: ['verdura'] });
  A.regenerateMonth('2026-05');
  const canvis = diesDe('2026-05').filter((k) => M.dinners[k] !== abans[k]);
  assert.ok(canvis.length >= 1 && canvis.length <= 3, String(canvis));
  for (const k of canvis) { assert.equal(M.dinners[k], id); assert.ok(k > avui && k !== '2026-05-02'); }
  const despres = JSON.stringify(M.dinners);
  A.regenerateMonth('2026-05');
  assert.equal(JSON.stringify(M.dinners), despres, 'idempotent');
  // Un plat amb proteïna: veto amb el dinar i cap sopar veí amb la mateixa
  const ou = desa({ name: 'Ous de la iaia', cats: ['ou'] });
  A.regenerateMonth('2026-05');
  for (const k of diesDe('2026-05').filter((x) => M.dinners[x] === ou)) {
    assert.ok(!dinar(M, k).cats.includes('ou'), k);
    const i = diesDe('2026-05').indexOf(k);
    for (const v of [diesDe('2026-05')[i - 1], diesDe('2026-05')[i + 1]].filter(Boolean)) assert.ok(!R[M.dinners[v]].cats.includes('ou'), `${k} i ${v}`);
  }
  ctx.state = fresh(); A.syncDishes();
});

test('plat propi: amb «no proposar» o sense categories es conserva però no surt mai', () => {
  ctx.state = fresh();
  const a = desa({ name: 'Pizza de casa', cats: ['pasta'], propose: false });
  const b = desa({ name: 'Plat misteriós', cats: [] });
  ctx.state.menus['2026-08'] = { school: {}, dinners: {}, weekendLunches: {}, desserts: {} };
  A.regenerateMonth('2026-08');
  const M = ctx.state.menus['2026-08'];
  for (const id of [a, b]) {
    assert.ok(R[id]);
    assert.ok(![...Object.values(M.dinners), ...Object.values(M.weekendLunches)].includes(id));
  }
  ctx.state = fresh(); A.syncDishes();
});

test('plat propi: el mateix nom no es duplica, ni si ja és al catàleg', () => {
  ctx.state = fresh();
  const a = desa({ name: 'Sopa de galets', cats: ['pasta'] });
  assert.equal(desa({ name: ' sopa de GALETS ', cats: ['pasta', 'verdura'] }), a);
  assert.equal(Object.keys(ctx.state.dishes).length, 1);
  const cat = Object.keys(R).find((id) => !R[id].custom && !R[id].retired);
  assert.equal(desa({ name: R[cat].name, cats: [] }), cat);
  assert.equal(Object.keys(ctx.state.dishes).length, 1);
  ctx.state = fresh(); A.syncDishes();
});

test('setMeal en un dinar de casa: el sopar del dia s\'adapta al plat triat', () => {
  genera('2026-08', {});
  const id = desa({ name: 'Peix amb patates de la iaia', cats: ['peix', 'patata'] });
  A.setMeal('2026-08-12', 'lunch', id);
  const M = ctx.state.menus['2026-08'];
  assert.equal(M.weekendLunches['2026-08-12'], id);
  assert.ok(!R[M.dinners['2026-08-12']].cats.some((c) => ['peix', 'patata'].includes(c)));
  ctx.state = fresh(); A.syncDishes();
});

test('inferCustomMealCats: plats habituals i casos enganyosos', () => {
  const casos = {
    'Macarrons a la bolonyesa amb vedella': ['carn', 'pasta'],
    'Mongeta tendra amb patates': ['patata', 'verdura'],
    'Mongetes seques amb arròs': ['arros', 'llegum'],
    'Mandonguilles de lluç': ['peix'],
    'Truita de patates': ['ou', 'patata'],
    'Truita de riu al forn': ['peix'],
    'Cigrons amb espinacs': ['llegum', 'verdura'],
    'Pa amb tomàquet': ['verdura'],
    'Entrepà': [],
  };
  for (const [nom, cats] of Object.entries(casos)) assert.deepEqual([...A.inferCustomMealCats(nom)].sort(), cats, nom);
  assert.ok(A.isOccasional('Pizza de pernil'));
  assert.ok(!A.isOccasional('Lluç al forn'));
});

test('mealSides: avisa del que falta i de la ració repartida', () => {
  ctx.state = fresh();
  const peix = desa({ name: 'Rap de la llotja', cats: ['peix'] });
  const txt = A.mealSides(peix, ['ou'], '2026-05-01').join(' ');
  assert.match(txt, /verdura/); assert.match(txt, /pa integral/); assert.match(txt, /meitat/);
  assert.doesNotMatch(A.mealSides(peix, ['llegum'], '2026-05-01').join(' '), /meitat/);
  ctx.state = fresh(); A.syncDishes();
});

// ---------- regles per edat (data de naixement inventada) ----------
const ambNaixement = (birth, fn) => { ctx.state = fresh(); ctx.state.birth = birth; try { fn(); } finally { ctx.state = fresh(); A.syncDishes(); } };

test('edat: canvia exactament el dia de l\'aniversari, i el dia que compta és el de l\'àpat', () => {
  ambNaixement('2020-06-10', () => {
    assert.equal(A.ageOn('2023-06-09'), 2); assert.equal(A.ageOn('2023-06-10'), 3);
    assert.equal(A.ageRules('2023-06-09').from, 0); assert.equal(A.ageRules('2023-06-10').from, 3);
    assert.equal(A.ageRules('2027-06-09').from, 3); assert.equal(A.ageRules('2027-06-10').from, 7);
    assert.equal(A.ageRules('2033-06-10').from, 13);
  });
  ambNaixement('2020-02-29', () => { assert.equal(A.ageOn('2023-02-28'), 2); assert.equal(A.ageOn('2023-03-01'), 3); });
  ambNaixement(undefined, () => assert.equal(A.ageRules('2040-01-01').from, 0, 'sense data, les més prudents'));
});

test('edat: ració, meitat de proteïna, espinacs i fruita segons el dia', () => {
  ambNaixement('2020-06-10', () => {
    const abans = '2023-06-09', despres = '2023-06-10';
    const id = desa({ name: 'Peix de prova', cats: ['peix'] });
    assert.match(A.portionText(id, abans), /2 anys.*peix 30-35 g/); assert.match(A.portionText(id, despres), /3 anys.*peix 50-60 g/);
    assert.match(A.portionText(id, '2027-06-10'), /peix 70-90 g/);
    assert.match(A.mealSides(id, ['ou'], abans).join(), /meitat/); assert.doesNotMatch(A.mealSides(id, ['ou'], despres).join(), /meitat/);
    const esp = Object.keys(R).find((x) => !R[x].retired && R[x].ingredients.some((i) => i.n === 'Espinacs' && i.q === '45g'));
    const ing = R[esp].ingredients.find((i) => i.n === 'Espinacs');
    assert.equal(A.ingQty(ing, abans), '45g'); assert.equal(A.ingQty(ing, despres), '60g');
    assert.match(A.mealSides(esp, [], abans).join(), /45 g/); assert.doesNotMatch(A.mealSides(esp, [], despres).join(), /45 g/);
    assert.match(A.dessertTip(D.poma, abans), /Ratllada/); assert.equal(A.dessertTip(D.poma, despres), 'A làmines fines');
    assert.match(A.dessertTip(Object.values(D).find((x) => x.name === 'Raïm'), '2026-06-09'), /quarts/);
    assert.equal(A.dessertTip(D.poma, '2026-06-10'), '');
  });
});

test('edat: fins als 3 anys, espinacs i bledes mai als dos àpats del mateix dia', () => {
  const fulla = (t) => [...A.keyIngredients(t)].some((x) => x === 'espinacs' || x === 'bledes');
  for (const [, ym, school] of CASOS) {
    const M = genera(ym, school);
    for (const k of diesDe(ym)) assert.ok(!(fulla(dinar(M, k).text) && fulla(R[M.dinners[k]].ingredients.map((i) => i.n).join(' · '))), k);
  }
});

test('edat: parseBirth i peixos amb mercuri', () => {
  assert.equal(A.parseBirth(' 5/3/2020 '), '2020-03-05'); assert.equal(A.parseBirth('05-03-2020'), '2020-03-05');
  for (const x of ['', null, '31/02/2020', '2020-03-05', '1/1/1999', '1/1/2090']) assert.equal(A.parseBirth(x), null, String(x));
  assert.ok(A.hasMercury('Emperador a la planxa')); assert.ok(A.hasMercury('Peix espasa')); assert.ok(!A.hasMercury('Lluç al forn'));
});
