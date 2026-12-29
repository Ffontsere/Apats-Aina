# Àpats Aina

PWA familiar per planificar els àpats de l'Aina: menú escolar del mes, sopars i dinars de cap de setmana i vacances proposats automàticament, postres de temporada, valoracions, inventari, llista de la compra i tiquets. Un sol `index.html` (HTML + CSS + JS, sense build), més el manifest i les icones, publicat amb GitHub Pages des de `main`.

**Idioma:** respon sempre en català, curt i directe. La interfície és en català.

## Estructura (`index.html`)

- Dades fixes al codi: `SCHOOL_MENUS` (menú de maig 2026, de reserva), `RECIPES`, `DEFAULT_DINNERS`, `WEEKEND_LUNCHES`, `DESSERTS`, `SCHOOL_VACATIONS`, `KEY_ING` / `DISH_EXPAND`.
- Els mesos nous **no** es posen al codi: s'importen amb «Importar menú mensual» (`importMonthlyMenu()`), un JSON `{month, school, dinners, weekendLunches, desserts}` que va a `state.menus[YYYY-MM]`. Després `regenerateMonth()` completa els sopars i dinars que falten. El JSON el prepara la skill «apats-aina-menu-mensual».
- Accés a menús: `getSchoolMenu()` mira primer `state.menus` i després el codi. Dia lliure (`isFreeDay()`): cap de setmana, festiu escolar o vacances; un menú escolar real sempre mana.
- Algoritme de propostes: `pickMeal()` puntua totes les receptes amb `scoreDinnerForSchoolLunch()` i penalitzacions; `smartDinnerSuggestion()`, `smartWeekendLunch()`, `smartDessert()`. Recàlcul en cadena: `cascadeRecompute()`.
- Plats propis: `state.dishes` (`{"meu-…": {name, cats, ingredients, propose}}`). `syncDishes()` els injecta a `RECIPES` amb `custom:true`; `saveDish()` els desa des de la fitxa `appDish()`; `placeOwnDishes()` els fa lloc en mesos ja generats o importats.
- `ALGO_V`: cal pujar-lo quan canviïn les regles o el catàleg; els mesos sense menú escolar es refan un cop a partir de l'endemà.
- Sincronia: un GitHub Gist (`GIST_ID`, fitxer `state.json`) amb `apiGet()` / `apiPut()`, reintents (`fetchWithRetry`), fusió a tres bandes i dia a dia (`mergeStates(base, local, remote)`) i còpia local `aina_state_cache_v1` (amb `base` i `pending`, per pujar en reobrir el que s'ha fet sense connexió). `pushState()` **sempre** llegeix i fusiona abans d'escriure; si no pot llegir, no escriu. `validateState()` sanitza el que arriba.
- PWA: `manifest.webmanifest` i icones a `icones/` (no en moguis el manifest; si canvia una icona, canvia-li el nom de fitxer perquè Chrome la detecti). No hi ha service worker.
- Logo: un sol dibuix, `<symbol id="logo-plat">` al començament del `<body>`; `icones/logo.svg` n'és la versió sobre fons oliva.

## Regles de l'algoritme (no es canvien sense que Francesc ho demani)

- El sopar complementa el dinar (Plat Harvard): **cap categoria de proteïna (peix, carn, ou) ni de carbohidrat (pasta, arròs, llegum, patata) repetida respecte del dinar del dia** (`VETO`, que cap bonus pot superar).
- Dinar i sopar del mateix dia mai són la mateixa recepta.
- Penalitzacions: recepta usada els últims 14 dies (−300), mateixa proteïna que el sopar veí (−500), proteïna del dinar escolar d'ahir o de demà (−200), ingredient principal compartit amb el dinar (−400; tomàquet −40), ingredient repetit amb el sopar d'ahir (−100).
- Màxims setmanals: `WEEK_MAX = {peix:3, carn:4, ou:4}`; carn vermella o processada `RED_MAX = 2`; llegum fins a 3.
- Desempat estable amb `hashStr(id + dia)`: la mateixa entrada ha de donar la mateixa proposta.
- Postres: fruita com a norma i de temporada; làctic puntual, mai dos el mateix dia i com a màxim ~2 sopars per setmana.
- Receptes per a menys de 3 anys (guia ASPCAT 0-3): ou ben quallat, espinacs i bledes fins a 45 g al dia, sense sal afegida (caldo sense sal), sense ossos, i talls que no ennueguin. Al peix, el pas de comprovar que no queden espines. La mantega ja no està exclosa.
- Regles per edat (`AGE_RULES`, `ageRules(dia)`): valen els anys que té l'Aina el **dia de l'àpat**, i canvien soles als 3, 7 i 13 anys. Racions de les taules de l'ASPCAT; fins als 3, espinacs i bledes mai als dos àpats del dia i una sola ració de carn, peix o ou al dia; fruita tallada fins als 6; cap peix gros amb mercuri fins als 10. Les freqüències setmanals no canvien amb l'edat.
- La data de naixement és a `state.birth` (la posa l'usuari a l'app). **Mai** al codi, a les proves ni als commits: el repo és públic. Sense data, regles de menys de 3 anys.
- Una recepta que no s'ha de proposar més porta `retired:true` (tonyina de llauna, embotit): mai s'esborra, l'historial la necessita.
- Els plats propis segueixen les mateixes regles, cada 15 dies o més i com a màxim 2 per setmana.
- Un plat triat a mà (`mealOverrides`) mai el sobreescriu un recàlcul. Tampoc els dies passats ni els àpats valorats.

## Dades i seguretat

- La clau del Gist (token de GitHub) la posa l'usuari a la pantalla d'entrada i es desa només a `localStorage` (`aina_auth`). **Mai** al codi, als commits ni a la consola: el repo és públic.
- Un canvi a l'estructura de `state` ha de continuar carregant els estats antics (passa per `validateState()`) i s'ha d'afegir a `mergeStates()`.
- Cap esborrat de dades sense `appConfirm()`.

## Com fer un canvi

1. Branca nova, mai directament a `main` (un ganxo ho impedeix). Mostra el diff abans del commit.
2. Canvis concrets: el text que substitueixes ha d'aparèixer una sola vegada. Res de reescriure el fitxer sencer.
3. Sintaxi i proves: el ganxo de Claude Code passa `node --check` a cada `<script>` i `npm test` després de cada edició d'`index.html` (cal `npm ci` la primera vegada). GitHub Actions («Proves») les repeteix a cada push.
4. `npm test` genera maig del 2026 (escola) i agost del 2026 (vacances) i comprova les regles d'aquest fitxer: veto, mateixa recepta, ingredient compartit, proteïna en sopars seguits, 14 dies, màxims setmanals, postres, seguretat de les receptes i espines, carn vermella, plats retirats, plats propis, regles per edat, dies passats, determinisme i plats triats a mà. També cobreix `validateState()` i `mergeStates()`. `tests/load-app.mjs` carrega funcions d'`index.html` pel nom, amb les seves dependències. Funció nova o regla nova: afegeix-ne el cas a `tests/`.
5. Prova a Playwright amb un estat inventat; mai el Gist real. El patró de ruta ha de ser `https://**/*` (`https://**` no intercepta) i el navegador amb un proxy mort.
6. Commit en català i PR amb què ha de comprovar Francesc al mòbil.
