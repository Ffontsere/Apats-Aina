// Carrega funcions d'index.html dins d'un context de Node, sense DOM.
// Analitzem els <script> amb acorn i, per a cada nom demanat, hi afegim totes les
// declaracions de nivell superior de les quals depèn (recursivament), en l'ordre
// del fitxer. Només s'avalua aquest codi en un context aïllat (node:vm): la resta
// (DOM, Gist, xarxa) no s'executa mai.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parse } from 'acorn';
import { full } from 'acorn-walk';

const HTML = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');
const SCRIPTS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

const DECLS = new Map(); // nom → { code, order, refs }
let order = 0;
for (const src of SCRIPTS) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  for (const node of ast.body) {
    const add = (name, code, n) => {
      const refs = new Set();
      full(n, (x) => { if (x.type === 'Identifier') refs.add(x.name); });
      DECLS.set(name, { code, order: order++, refs });
    };
    if (node.type === 'FunctionDeclaration') add(node.id.name, src.slice(node.start, node.end), node);
    if (node.type === 'VariableDeclaration')
      for (const d of node.declarations)
        if (d.id.type === 'Identifier') add(d.id.name, `${node.kind} ${src.slice(d.start, d.end)};`, d);
  }
}

// `provided`: noms que dona la prova (p. ex. `state`) i que no s'han de carregar de l'app.
export function loadApp(names, { provided = {} } = {}) {
  const need = new Set(), stack = [...names];
  while (stack.length) {
    const n = stack.pop();
    if (need.has(n) || n in provided || !DECLS.has(n)) continue;
    need.add(n);
    DECLS.get(n).refs.forEach((r) => stack.push(r));
  }
  const missing = names.filter((n) => !DECLS.has(n));
  if (missing.length) throw new Error(`No trobo a index.html: ${missing.join(', ')}`);
  const ctx = vm.createContext({ console, Date, ...provided });
  const code = [...need].sort((a, b) => DECLS.get(a).order - DECLS.get(b).order).map((n) => DECLS.get(n).code).join('\n\n');
  vm.runInContext(code + `\n;globalThis.__out = { ${names.join(', ')} };`, ctx, { filename: 'index.html (extracte)' });
  // ctx: per canviar `state` des de la prova (ctx.state = ...)
  return { ...ctx.__out, ctx };
}
