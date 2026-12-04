// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Pau Aliagas <linuxnow@gmail.com>
// The Zynthian docs page carries its pictures, each where its text is: app/data/zynthian-shots.json lists them; a shot
// taken is a file under public/docs/zynthian/shots/, one still to come a marked slot saying what it waits for. s1..s9
// were taken on the Pi, s3 and s32 are omx-strip per kit (v4-/v5- files, one per Zynthian V4 and V5); s10..s26 are the forks' own pictures, copied with their source (scripts/zynthian-follow.mjs
// holds their bytes and the page's drift from the forks); s27..s31 are the instrument chapter's, taken on the Pi; s33..s40 the Instruments chapter's per kit (v4-/v5-), taken on the Pi with each kit's envars. Every shot has its words in English and Catalan, the page
// places each once, and the four older pictures it borrowed from a technical note are gone from it.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const MANIFEST = 'app/data/zynthian-shots.json';
const PAGE = 'app/pages/docs/zynthian.vue';
const IDS = Array.from({ length: 40 }, (_, i) => `s${i + 1}`);

const shots = () => JSON.parse(read(MANIFEST)).shots;

test('the page lists the shots s1..s40, every one taken', () => {
  assert.ok(existsSync(join(ROOT, MANIFEST)), `${MANIFEST} is there`);
  const s = shots();
  assert.deepEqual(s.map((x) => x.id), IDS);
  assert.deepEqual(s.filter((x) => x.file === null).map((x) => x.id), [], 'no shot is a slot');
  for (const x of s.filter((x) => x.file === null)) assert.ok(x.after, `${x.id} says what it waits for`);
});

test('each shot taken is a file the site serves', () => {
  for (const x of shots().filter((x) => x.file !== null)) {
    assert.match(x.file, /^\/docs\/zynthian\/shots\/(s[0-9]+|v4|v5)-[a-z0-9-]+\.(png|webp)$/, `${x.id}: ${x.file}`);
    assert.ok(existsSync(join(ROOT, 'public', x.file)), `${x.id}: public${x.file} is there`);
  }
});

test('every shot has its words in English and Catalan', () => {
  for (const lang of ['en', 'ca']) {
    const d = JSON.parse(read(`i18n/locales/${lang}/docsZynthian.json`)).docsZynthian;
    for (const x of shots()) {
      const w = d.shots?.[x.key];
      assert.ok(w && typeof w.caption === 'string' && w.caption.length > 0, `${lang}: shots.${x.key}.caption`);
      assert.ok(typeof w.alt === 'string' && w.alt.length > 0, `${lang}: shots.${x.key}.alt`);
    }
  }
});

test('the page places each shot once, where its text is', () => {
  const page = read(PAGE);
  for (const id of IDS) {
    const n = page.match(new RegExp(`<ZynthianShot id="${id}"`, 'g'))?.length ?? 0;
    assert.equal(n, 1, `${id} is placed once`);
  }
  const at = (id) => page.indexOf(`<ZynthianShot id="${id}"`);
  const after = (id, key) => {
    const k = page.indexOf(key);
    assert.ok(k >= 0 && k < at(id), `${id} comes after ${key}`);
    const next = page.indexOf("t('docsZynthian.", k + key.length + 1);
    assert.ok(at(id) < page.indexOf('</section>', k), `${id} is in the section of ${key}`);
    return next;
  };
  after('s6', "t('docsZynthian.changes.p2')");
  after('s1', "t('docsZynthian.use.intro')");
  after('s2', "t('docsZynthian.use.intro')");
  after('s5', "t('docsZynthian.use.group.p1')");
  for (const id of ['s3', 's32']) after(id, "t('docsZynthian.use.strip.p1')");
  after('s7', "t('docsZynthian.use.restore.p1')");
  after('s4', "t('docsZynthian.languages.codes')");
  for (const id of ['s8', 's9']) after(id, "t('docsZynthian.look.p3')");
  for (const id of ['s10', 's11', 's12']) after(id, "t('docsZynthian.look.p4')");
  for (const id of ['s13', 's14']) after(id, "t('docsZynthian.panels.encoders')");
  for (const id of ['s15', 's16', 's17']) after(id, "t('docsZynthian.panels.tk')");
  for (const id of ['s18', 's19', 's20']) after(id, "t('docsZynthian.rta.pictures')");
  for (const id of ['s21', 's22']) after(id, "t('docsZynthian.v5.p2')");
  for (const id of ['s23', 's24', 's25', 's26']) after(id, "t('docsZynthian.omxStrip.intro')");
  for (const id of ['s27', 's28', 's29', 's30']) after(id, "t('docsZynthian.instruments.works.cc')");
  after('s31', "t('docsZynthian.instruments.cmp.midiNote')");
  for (const id of ['s33', 's34', 's35', 's36', 's37', 's38', 's39', 's40']) after(id, "t('docsZynthian.instruments.engines.pictures')");
});

test('the page says what the forks do: the look is named as zynthian-sys names it, omx-strip has up to 32 EQ bands', () => {
  const page = read(PAGE);
  assert.doesNotMatch(page, /omx-ui-look\.sh openmixer-vintage/, 'zynthian-sys config/ui-looks has stock and vintage');
  assert.match(page, /omx-ui-look\.sh vintage/);
  for (const lang of ['en', 'ca']) {
    const strip = JSON.parse(read(`i18n/locales/${lang}/docsZynthian.json`)).docsZynthian.use.strip.p1;
    assert.match(strip, /32/, `${lang}: omx-strip's EQ goes up to 32 bands`);
  }
});

test('the pictures borrowed from the technical note are gone from the page', () => {
  assert.doesNotMatch(read(PAGE), /from-a-plugin-file-to-a-page\/[a-z-]+\.png|\$\{SHOTS\}\//);
});
