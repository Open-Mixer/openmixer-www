#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
//
// The three docs versions, made visible on every page of every docs tree, after the trees are published:
//
//   - a version switcher above the docs header: Production, Staging, Development, the current one marked, each
//     naming the openmixer branch and revision its tree was built from. A link opens the same page in that version,
//     or that version's docs hub when it has no such page.
//   - on staging and development pages, a banner ("Development docs. This may change.") linking the production page,
//     and <meta name="robots" content="noindex">: only production is indexed.
//   - docs/versions.json: per version, its mount, branch, revision and pages, which the switcher reads when the
//     reader moved inside a tree without a reload.
//
// The trees are prerendered pages of the openmixer website build (build-docs-tree.mjs), not this app's, so the bar
// is written into each page's HTML, as a sibling BEFORE the app root (#__nuxt): the docs app hydrates its root only,
// and a node outside it is never patched away. Its words come from i18n/locales/<lang>/docsVersions.json, by the
// page's own lang. This site's own /docs hub carries the same switcher as a component (DocsVersionSwitcher.vue),
// reading the same messages.
//
// Usage: node scripts/docs-versions.mjs [dist]   (default .output/public), after the three `docs:site` runs. Every
// version must be published (its _docs_nuxt/source.json): a site with a switcher to a missing version is refused.
// Run twice it refuses: the pages already carry the bar.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNELS, WWW_ROOT, docsUrlOf, prefixOf, readPin } from './docs-channels.mjs';

const MARK = 'omx-docs-version';

/** The sections of the docs tree (DOC_SECTIONS of openmixer's packages/website), as nuxt.config.ts names them. */
export const TREE_SECTIONS = ['install', 'manual', 'hardware', 'admin', 'troubleshooting', 'architecture'];

const die = (m) => {
  console.error(`[docs-versions] ${m}`);
  process.exit(1);
};

export function messages(lang) {
  const code = String(lang || 'en').toLowerCase().startsWith('ca') ? 'ca' : 'en';
  return JSON.parse(readFileSync(join(WWW_ROOT, 'i18n/locales', code, 'docsVersions.json'), 'utf8')).docsVersions;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** The relative docs path of a page of a channel ('manual/rta/' ...), or null when it is not a docs page. */
export function relOf(file, channelName) {
  const docsRoot = `${prefixOf(channelName)}docs/`;
  if (!file.startsWith(docsRoot) || !file.endsWith('index.html')) return null;
  const rel = file.slice(docsRoot.length, -'index.html'.length);
  if (channelName === 'production' && !TREE_SECTIONS.includes(rel.split('/')[0])) return null;
  return rel;
}

/** The bar for one page: versions = [{ name, revision, branch, pages:Set }], current = a channel name, rel = its page. */
export function barFor({ versions, current, rel, lang, siteBase = '/' }) {
  const m = messages(lang);
  const hrefOf = (v) => (rel !== null && v.pages.has(rel) ? docsUrlOf(v.name, rel, siteBase) : docsUrlOf(v.name, '', siteBase));
  const links = versions
    .map((v) => {
      const here = v.name === current;
      const title = fill(m.built, { branch: v.branch, revision: v.revision });
      return (
        `<a href="${esc(hrefOf(v))}" data-omx-version="${v.name}" title="${esc(title)}"${here ? ' aria-current="page"' : ''}>` +
        `${esc(m.channels[v.name])}</a>`
      );
    })
    .join('');
  const production = versions.find((v) => CHANNELS.find((c) => c.name === v.name).released);
  const released = CHANNELS.find((c) => c.name === current).released;
  const banner = released
    ? ''
    : `<p class="${MARK}-banner" role="note">${esc(m.banner)} ` +
      `<a href="${esc(hrefOf(production))}" data-omx-version="${production.name}">${esc(m.bannerLink)}</a></p>`;
  return (
    `<div id="${MARK}" data-current="${current}" data-versions="${esc(`${siteBase}docs/versions.json`)}">` +
    `<nav aria-label="${esc(m.label)}"><span>${esc(m.label)}</span>${links}</nav>${banner}</div>`
  );
}

const STYLE =
  `<style id="${MARK}-style">#${MARK}{font:14px/1.4 system-ui,sans-serif;background:#11161b;color:#d7dde3;border-bottom:1px solid #2a333c}` +
  `#${MARK} nav{max-width:72rem;margin:0 auto;padding:.35rem 1.5rem;display:flex;flex-wrap:wrap;gap:.25rem .9rem;align-items:center}` +
  `#${MARK} nav span{color:#8b96a1}#${MARK} a{color:#9fd3ff;text-decoration:none}#${MARK} a:hover{text-decoration:underline}` +
  `#${MARK} nav a[aria-current]{color:#fff;font-weight:600;text-decoration:underline}` +
  `.${MARK}-banner{margin:0;padding:.5rem 1.5rem;text-align:center;background:#5a3b00;color:#ffe2a8}` +
  `.${MARK}-banner a{color:#fff;text-decoration:underline}</style>`;

/**
 * After a move inside a tree without a reload, the links name the page the reader landed on; on a click the script
 * reads the page from the address and versions.json, and opens that page in the chosen version, or its hub.
 */
const SCRIPT =
  `<script id="${MARK}-script">(function(){var bar=document.getElementById("${MARK}");if(!bar)return;var data;` +
  `function get(){return data||(data=fetch(bar.getAttribute("data-versions")).then(function(r){return r.json()}))}` +
  `bar.addEventListener("click",function(e){var a=e.target.closest("a[data-omx-version]");if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;` +
  `e.preventDefault();var to=a.href;get().then(function(d){var p=location.pathname;if(p.slice(-1)!=="/")p+="/";` +
  `var cur=d.versions.filter(function(v){return v.name===bar.getAttribute("data-current")})[0];` +
  `var dest=d.versions.filter(function(v){return v.name===a.getAttribute("data-omx-version")})[0];` +
  `if(cur&&dest&&p.indexOf(cur.docs)===0){var rel=p.slice(cur.docs.length);` +
  `to=dest.pages.indexOf(rel)>=0?dest.docs+rel+location.hash:dest.docs}location.assign(to)},function(){location.assign(to)})})})()</script>`;

export function inject(html, { bar, noindex }) {
  if (html.includes(`id="${MARK}"`)) return null;
  const root = html.indexOf('<div id="__nuxt"');
  const head = html.indexOf('</head>');
  const meta = noindex && !/name="robots"/.test(html) ? '<meta name="robots" content="noindex">' : '';
  if (head < 0) return undefined;
  // a plain page of the tree (a forward its build writes for an old address): noindex only, no bar
  if (root < 0) return meta ? `${html.slice(0, head)}${meta}${html.slice(head)}` : undefined;
  const out = `${html.slice(0, head)}${meta}${STYLE}${html.slice(head, root)}${bar}${SCRIPT}${html.slice(root)}`;
  return out;
}

function htmlUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath ?? e.path, e.name));
}

function main(args) {
  const site = resolve(WWW_ROOT, args[0] || '.output/public');
  const siteBase = (process.env.NUXT_APP_BASE_URL || '/').replace(/\/*$/, '/');
  const versions = CHANNELS.map((c) => {
    const manifest = join(site, prefixOf(c.name), '_docs_nuxt/source.json');
    if (!existsSync(manifest)) die(`the ${c.name} tree is not published (no ${relative(site, manifest)}): run docs:site with DOCS_CHANNEL=${c.name} first`);
    const source = JSON.parse(readFileSync(manifest, 'utf8'));
    const pin = readPin(c.name);
    if (source.revision !== pin.openmixer) die(`the published ${c.name} tree is openmixer ${source.revision}, deploy/docs-tree.${c.name}.txt pins ${pin.openmixer}`);
    return { name: c.name, revision: source.revision, branch: pin.branch, files: [], pages: new Set() };
  });
  // Every page of each tree, and the page it is relative to the tree's docs root.
  const channelMounts = CHANNELS.filter((c) => !c.released).map((c) => prefixOf(c.name));
  for (const file of htmlUnder(site).map((f) => relative(site, f))) {
    for (const v of versions) {
      const prefix = prefixOf(v.name);
      const inTree = v.name === 'production' ? relOf(file, v.name) !== null : file.startsWith(prefix) && file !== `${prefix}index.html`;
      if (!inTree || (v.name === 'production' && channelMounts.some((m) => file.startsWith(m)))) continue;
      v.files.push(file);
      const rel = relOf(file, v.name);
      if (rel !== null) v.pages.add(rel);
    }
  }
  let written = 0;
  for (const v of versions) {
    if (v.pages.size === 0) die(`the ${v.name} tree has no docs page on the site`);
    for (const file of v.files) {
      const path = join(site, file);
      const html = readFileSync(path, 'utf8');
      const lang = /<html[^>]*\slang="([^"]+)"/.exec(html)?.[1];
      const out = inject(html, {
        bar: barFor({ versions, current: v.name, rel: relOf(file, v.name), lang, siteBase }),
        noindex: !CHANNELS.find((c) => c.name === v.name).released,
      });
      if (out === null) die(`${file} already carries the version bar: run \`npm run generate\` and docs:site again for a fresh tree`);
      if (out === undefined) continue; // a plain production page (a forward): nothing to add
      writeFileSync(path, out);
      written++;
    }
  }
  const json = {
    versions: versions.map((v) => ({
      name: v.name,
      branch: v.branch,
      revision: v.revision,
      docs: docsUrlOf(v.name, '', siteBase),
      pages: [...v.pages].sort(),
    })),
  };
  writeFileSync(join(site, 'docs/versions.json'), `${JSON.stringify(json, null, 2)}\n`);
  console.log(
    `[docs-versions] the version bar on ${written} page(s): ${versions.map((v) => `${v.name} ${v.pages.size} (${v.branch}@${v.revision})`).join(', ')}; noindex on staging and devel`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
