// El manifest i les icones existeixen, tenen la mida que declaren i index.html els enllaça.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const arrel = new URL('../', import.meta.url);
const llegeix = (f) => readFileSync(new URL(f, arrel));
const html = llegeix('index.html').toString();
const manifest = JSON.parse(llegeix('manifest.webmanifest'));

test('el manifest té icones PNG de la mida declarada, i una de retallable', () => {
  for (const { src, sizes } of manifest.icons) {
    const png = llegeix(src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
});

test('els fitxers que enllaça el <head> existeixen', () => {
  const refs = [...html.matchAll(/<link rel="[^"]*(?:icon|manifest)" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(refs.length, 4);
  for (const f of refs) assert.ok(existsSync(new URL(f, arrel)), f);
});

test('el logo es dibuixa un sol cop i es fa servir a l’entrada i a la capçalera', () => {
  assert.equal(html.split('<symbol id="logo-plat"').length - 1, 1);
  assert.equal(html.split('href="#logo-plat"').length - 1, 2);
});
