#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Publishes the openmixer documentation tree — the operator manual, the FAQ, install,
// hardware, administration, troubleshooting and architecture — under this site, from a tree
// that was BUILT from the openmixer docs rather than from copies of them in this repo.
//
// WHY IT WORKS THIS WAY. `packages/website` in the openmixer repo already renders
// `docs/**/*.md` into /docs/* routes, and the console serves that same build offline at /help/.
// Rendering the markdown a second time here would be a second renderer to keep in step;
// committing the markdown here would be a second store of the prose. So the site publishes THAT
// build's /docs/** tree beside its own pages: one source, one renderer, one artifact online and
// offline.
//
// TWO HALVES, because the build needs the private openmixer checkout and the publish does not:
//
//   BUILD    (where the checkout is: the desk)   OPENMIXER_SRC=<checkout> node scripts/build-docs-tree.mjs --emit <file.tar.gz>
//            runs the docs build on the allowlisted pages, refuses a tree the public guard
//            (check-public.mjs) objects to, and writes the tree, with docs-tree.json, as a
//            tarball. It prints the lines to put in deploy/docs-tree.<channel>.txt.
//   PUBLISH  (CI: public inputs only)             DOCS_TREE=<unpacked tarball> node scripts/build-docs-tree.mjs
//            checks the tree against this repo (same base URL, same list) and adds it to the
//            generated site. scripts/fetch-docs-tree.sh unpacks the tarball deploy/docs-tree.<channel>.txt
//            pins, by tag and sha256, from a public release of this repository.
//
//   OPENMIXER_SRC=<checkout> node scripts/build-docs-tree.mjs   does both at once, for a desk
//            preview of the whole site.
//
// Inputs (env):
//   DOCS_TREE                an unpacked docs tree (docs-tree.json and public/): the PUBLISH half.
//   OPENMIXER_SRC            an openmixer checkout, the BUILD half. Default ../openmixer when
//                            DOCS_TREE is not set, the same default the other generators use.
//   NUXT_APP_BASE_URL        the prefix this site is served under (e.g. /openmixer-www/).
//                            The docs build is given the SAME prefix, so its links and the
//                            site's links are one address space. A tree built for another
//                            prefix is refused: its links would point past this site.
//   PUBLIC_DOCS_LIST         the allowlist, default deploy/public-docs.txt (tests point it elsewhere).
//   MANUAL_LAYER_DIR         the manual layer, default layers/manual (tests point it elsewhere).
//   PUBLIC_GUARD_LIST        the private list (private-list.mjs), BUILD half only: what the staged
//                            copy leaves out. Without it the build refuses.
//   DOCS_CHANNEL             production (the default), staging or devel (scripts/docs-channels.mjs).
//                            A production tree is built for NUXT_APP_BASE_URL and publishes its
//                            /docs/** at /docs/**; a staging or devel tree is built for
//                            <base>docs/<channel>/ and the whole build is published under that mount,
//                            whose index forwards to the tree's docs hub. Each channel is one run of
//                            this script into the same generated site.
//
// Output: files added to .output/public (or the first argument). Run it AFTER `npm run
// generate` and BEFORE `npm run docs:links`, so the link checker sees the merged tree and every
// manual cross-link is checked with everything else.
//
// ONLY THE ALLOWLIST. The docs build bundles every markdown file under the repo's docs/
// into its JS, whether or not it renders a page for it. Run on the checkout, it shipped
// the whole private docs/design tree to the public site (2026-10-01). So it never runs on
// the checkout: it runs on a sparse copy of it whose docs/ holds only the pages named in
// deploy/public-docs.txt, with the edits that file lists applied, and without the private tree's
// working notes and tooling directory (named in the private list, PUBLIC_GUARD_LIST; see
// private-list.mjs). A page the list does not name is not in the build at all. The tree records a hash
// of the list it was built from, and the publish half refuses a tree built from another one:
// the list stays the one list, and a change to it is a new tree.
//
// THE RULES THIS SCRIPT REFUSES ON, learned the expensive way:
//
//  1. NO SILENT OVERWRITE. Two Nuxt apps published under one prefix can collide: every
//     asset is content-hashed except `_nuxt/builds/latest.json`, the app manifest, and the
//     app whose manifest is overwritten hard-reloads on every navigation. The docs build is
//     therefore given its own NUXT_APP_BUILD_ASSETS_DIR, and any collision that survives
//     that is a FAILURE here, not a last-writer-wins. Identical bytes (the two apps
//     subset the same fonts to the same hashed names) are the one accepted overlap, and
//     they are compared byte for byte before being skipped.
//  2. ONCE INTO A FRESH TREE. `npm run generate` writes the site; this publishes into it,
//     and leaves `_docs_nuxt/source.json` saying which openmixer revision it published.
//     A second run over the same tree would meet its own output — every page differing
//     only by a new build id — and report 147 collisions for one real question, so it
//     refuses on that marker and names the fix instead.
//  3. PRESENCE-VERIFY THE WRITE. A copy that reports success and moved nothing reads
//     exactly like a copy that worked. So afterwards this asserts, against the DESTINATION:
//     every /docs route the build produced is there, the three pages this feature exists
//     for are there, and the number of published manual pages equals the number of markdown
//     files in the source tree — a count that comes from the other side of the boundary.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPrivateList } from './private-list.mjs';
import { layerPages } from '../layers/manual/routes.mjs';
import { scrubBranchNames } from './branch-names.mjs';
import { BINARY } from './check-public.mjs';
import { stampFor, tarReproducible } from './reproducible.mjs';
import { CHANNEL_NAMES, channel, prefixOf, treeBaseOf } from './docs-channels.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const wwwRoot = resolve(here, '..');
const args = process.argv.slice(2);
const emitAt = args.indexOf('--emit');
const emitTo = emitAt >= 0 ? resolve(args[emitAt + 1] ?? '') : null;
if (emitAt >= 0 && !args[emitAt + 1]) {
  console.error('[build-docs-tree] --emit needs a file name');
  process.exit(2);
}
const positional = emitAt >= 0 ? args.filter((_, i) => i !== emitAt && i !== emitAt + 1) : args;
const treeDir = process.env.DOCS_TREE ? resolve(process.env.DOCS_TREE) : null;
const src = resolve(wwwRoot, process.env.OPENMIXER_SRC || '../openmixer');
const siteBase = process.env.NUXT_APP_BASE_URL || '/';
const channelName = process.env.DOCS_CHANNEL || 'production';
if (!CHANNEL_NAMES.includes(channelName)) {
  console.error(`[build-docs-tree] DOCS_CHANNEL=${channelName} is not one of ${CHANNEL_NAMES.join(', ')}`);
  process.exit(2);
}
const released = channel(channelName).released;
/** The base the docs build is given: the site's own for production, the channel's mount under it else. */
/**
 * DOCS_MOUNT=help builds the console's /help/ tree instead of a site tree (openmixer's public-manual-layer spec §4):
 * the same build, for the /help/ mount, emitted for packaging/openmixer-manual.spec and pinned in
 * deploy/help-tree.txt. It is packaged, never published on the site: the publish half refuses it.
 */
const mount = process.env.DOCS_MOUNT || 'site';
if (!['site', 'help'].includes(mount)) {
  console.error(`[build-docs-tree] DOCS_MOUNT=${mount} is not one of site, help`);
  process.exit(2);
}
if (mount === 'help' && emitAt < 0) {
  console.error('[build-docs-tree] DOCS_MOUNT=help builds a tree for the openmixer-manual package: it needs --emit, and is never published on the site');
  process.exit(2);
}
const baseURL = mount === 'help' ? '/help/' : treeBaseOf(channelName, siteBase);
/** Where the tree lands in the generated site, relative to its root. */
const prefix = prefixOf(channelName);
const site = resolve(wwwRoot, positional[0] || '.output/public');
/** The directory this channel's tree is published into: the site root, or its mount. */
const dist = join(site, prefix);

/** Where the docs build puts its own hashed assets, so it cannot land on ours. */
const DOCS_ASSETS_DIR = '/_docs_nuxt/';

/** Written into the published tree: provenance, and the marker that says it is published. */
const MANIFEST = '_docs_nuxt/source.json';

/** Written into an emitted tree: where it came from and what it was built for. */
const TREE_META = 'docs-tree.json';

/**
 * Routes the docs build produces that THIS site owns and keeps: its home page, its error
 * pages, its own /docs hub. Every other file it produces is published.
 *
 * The hub is ours on purpose: the docs build's hub lists only the openmixer tree, and this
 * site's hub is the one page that knows about both it and the pages written here.
 */
const SITE_OWNS_PRODUCTION = new Set([
  'index.html',
  '200.html',
  '404.html',
  '_payload.json',
  '.nojekyll',
  'docs/index.html',
  'docs/_payload.json',
]);

/**
 * A staging or devel tree keeps its own docs hub (this site's hub is production's), and leaves out the docs
 * build's home page and error pages: the mount's index is a forward to the tree's hub, written below.
 */
const SITE_OWNS_CHANNEL = new Set(['index.html', '200.html', '404.html', '_payload.json', '.nojekyll']);
const SITE_OWNS = released ? SITE_OWNS_PRODUCTION : SITE_OWNS_CHANNEL;

function die(message) {
  console.error(`[build-docs-tree] ${message}`);
  process.exit(1);
}

if (treeDir && emitTo) die('--emit builds a tree from a checkout; DOCS_TREE already is one');
if (!emitTo && !existsSync(join(site, 'index.html'))) {
  die(`no generated site at ${site} — run \`npm run generate\` first; this script adds to it`);
}
if (!emitTo && existsSync(join(dist, MANIFEST))) {
  const previous = JSON.parse(readFileSync(join(dist, MANIFEST), 'utf8'));
  die(
    `${dist} already carries a published docs tree (openmixer ${previous.revision}, ${previous.publishedAt}).\n` +
      '  Publishing over it would compare this build against the last one and call every page a\n' +
      '  collision. Run `npm run generate` for a fresh tree, then this.',
  );
}

// ---------------------------------------------------------------------------
// The allowlist and the sparse copy of the checkout that holds only the public pages
// ---------------------------------------------------------------------------

const ALLOWLIST_FILE = process.env.PUBLIC_DOCS_LIST ? resolve(process.env.PUBLIC_DOCS_LIST) : join(wwwRoot, 'deploy/public-docs.txt');
const stage = join(wwwRoot, '.docs-stage');

/** Parse deploy/public-docs.txt into { pages, dirs, edits }. */
function readAllowlist(file) {
  const pages = [];
  const dirs = [];
  const edits = [];
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((raw, i) => {
      const line = raw.trim();
      if (line === '' || line.startsWith('#')) return;
      const where = `${file}:${i + 1}`;
      const [path, verb] = line.split(/\s+/, 2);
      if (path.startsWith('/') || path.split('/').includes('..')) die(`${where}: ${path} is not a path under docs/`);
      if (/^(design|audits|operations|research|migration|brand|reference)\//.test(path)) {
        die(`${where}: docs/${path} is private material and is never published`);
      }
      if (verb === undefined) {
        if (path.endsWith('/')) dirs.push(path);
        else if (path.endsWith('.md')) pages.push(path);
        else die(`${where}: a page ends in .md, a directory in /`);
        return;
      }
      const args = [...line.slice(line.indexOf(verb) + verb.length).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
      if (verb === 'drop-section' && args.length === 1) edits.push({ path, verb, heading: args[0], where });
      else if (verb === 'replace' && args.length === 2) edits.push({ path, verb, from: args[0], to: args[1], where });
      else die(`${where}: unknown edit "${line}"`);
    });
  for (const e of edits) if (!pages.includes(e.path)) die(`${e.where}: ${e.path} is edited but not published`);
  return { pages, dirs, edits };
}

/** Apply one edit; returns the new text, or dies when it changes nothing. */
function applyEdit(text, e) {
  let out = text;
  if (e.verb === 'replace') out = text.split(e.from).join(e.to);
  if (e.verb === 'drop-section') {
    const lines = text.split('\n');
    const at = lines.findIndex((l) => l.trim() === `## ${e.heading}`);
    if (at >= 0) {
      let end = lines.findIndex((l, i) => i > at && /^#{1,2}\s/.test(l));
      if (end < 0) end = lines.length;
      out = [...lines.slice(0, at), ...lines.slice(end)].join('\n');
    }
  }
  if (out === text) die(`${e.where}: the edit changed nothing in docs/${e.path}; the source moved, update the list`);
  return out;
}

// ---------------------------------------------------------------------------
// The BUILD half: the docs tree from the openmixer checkout
// ---------------------------------------------------------------------------

const allow = readAllowlist(ALLOWLIST_FILE);

/**
 * The pages the manual layer (layers/manual) holds, read off its own content tree. A page the
 * layer holds is this site's: its generate renders it, the openmixer checkout no longer has it,
 * and a docs tree's copy of it is not published. The allowlist keeps naming it until the next
 * tree is pinned (the tree records the list's hash), so the list and the layer may overlap and
 * the overlap is exactly these pages — openmixer's docs/design/specs/2026-11-29-public-manual-layer.md §2.
 */
const LAYER_DIR = resolve(wwwRoot, process.env.MANUAL_LAYER_DIR || 'layers/manual');
const LAYER_PAGES = layerPages(LAYER_DIR);
const LAYER_DOC_PATHS = new Set(LAYER_PAGES.map((p) => p.docPath));
/**
 * The layer pages this run leaves to the site. The site's generate renders the layer at the
 * production paths only (/docs/...); a staging or devel tree is a whole manual of its own branch,
 * published under its mount, and keeps every page it carries, a layer page included (the console
 * build of a branch that moved the page renders it from the layer itself).
 */
const SITE_LAYER_PAGES = channelName === 'production' ? LAYER_PAGES : [];
/** `docs/manual/talkback/index.html` is the layer's when `/docs/manual/talkback` is a layer route. */
const layerOwns = (rel) => SITE_LAYER_PAGES.some((p) => rel.startsWith(`${p.route.slice(1)}/`));
/**
 * The listed pages the checkout is asked for: a layer page a checkout no longer has is not (its
 * console build renders it from the layer); a checkout from before the move still has its copy,
 * and stages it.
 */
const checkoutPagesOf = (root) => allow.pages.filter((p) => !(LAYER_DOC_PATHS.has(p) && !existsSync(join(root, 'docs', p))));
/** What the list says, as one hash: a tree built from another list is not this site's tree. */
const listHash = createHash('sha256')
  .update(JSON.stringify({ pages: [...allow.pages].sort(), dirs: [...allow.dirs].sort(), edits: allow.edits.map(({ where, ...e }) => e) }))
  .digest('hex');

function buildFromCheckout() {
  let privateList;
  try {
    privateList = loadPrivateList();
  } catch (e) {
    die(`${e.message} — refusing to build a docs tree without knowing what to leave out`);
  }
  if (!existsSync(join(src, 'packages/website/nuxt.config.ts')) || !existsSync(join(src, 'docs/manual/index.md'))) {
    die(
      `no openmixer checkout at ${src} — set OPENMIXER_SRC.\n` +
        '  There is deliberately no committed copy to fall back on: the markdown lives in the\n' +
        '  openmixer repo and nowhere else, so a build without the checkout would publish a site\n' +
        '  whose manual silently 404s. Refusing instead.',
    );
  }
  const revision = (() => {
    try {
      return execFileSync('git', ['-C', src, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch {
      return 'unknown';
    }
  })();
  console.log(`[build-docs-tree] openmixer checkout ${src} at ${revision}, ${channelName} tree, base ${baseURL}`);

  const checkoutPages = checkoutPagesOf(src);
  for (const page of checkoutPages) {
    if (!existsSync(join(src, 'docs', page))) die(`deploy/public-docs.txt names docs/${page}, which the checkout does not have`);
  }

  const git = (args, cwd = stage) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  rmSync(stage, { recursive: true, force: true });
  git(['clone', '--quiet', '--shared', '--no-checkout', src, stage], wwwRoot);
  // Sparse, so the copy is a clean checkout of the same commit: `git describe --dirty`, which
  // stamps the manual's version line, reads it as the revision it is.
  git(['sparse-checkout', 'set', '--no-cone', '/*', '!/docs/', ...privateList.exclude.map((p) => `!/${p}`), ...checkoutPages.map((p) => `/docs/${p}`), ...allow.dirs.map((d) => `/docs/${d}`)]);
  git(['checkout', '--quiet', '--detach', git(['rev-parse', 'HEAD'], src).trim()]);
  // That line is `git describe --tags`, and the nearest tag of ANY name wins: the checkout carries
  // its archived working branches as tags, and one of them named a whole tree (archive/<date>/lane/
  // <name>-g<sha>). The copy keeps only the release tags, so the line is a release and a distance
  // from it, or the bare revision.
  const workTags = git(['tag', '--list']).split('\n').filter((t) => t !== '' && !/^v\d/.test(t));
  if (workTags.length > 0) git(['tag', '--delete', ...workTags]);

  for (const e of allow.edits) {
    const file = join(stage, 'docs', e.path);
    writeFileSync(file, applyEdit(readFileSync(file, 'utf8'), e));
  }
  // An edited page is still the revision it came from, not a dirty tree.
  if (allow.edits.length > 0) git(['update-index', '--assume-unchanged', ...new Set(allow.edits.map((e) => `docs/${e.path}`))]);

  // Presence-verify the copy: its docs/ markdown is exactly the list, and nothing private is in it.
  const stagedPages = existsSync(join(stage, 'docs'))
    ? readdirSync(join(stage, 'docs'), { recursive: true }).map(String).filter((f) => f.endsWith('.md'))
    : [];
  const extra = stagedPages.filter((p) => !checkoutPages.includes(p));
  const absent = checkoutPages.filter((p) => !stagedPages.includes(p));
  if (extra.length > 0) die(`the staged copy carries pages the list does not name: ${extra.slice(0, 5).join(', ')}`);
  if (absent.length > 0) die(`the staged copy lacks pages the list names: ${absent.slice(0, 5).join(', ')}`);
  for (const p of [...privateList.exclude, 'docs/design']) if (existsSync(join(stage, p))) die(`the staged copy still has ${p}`);
  const allPages = git(['ls-tree', '-r', '--name-only', 'HEAD', 'docs/'], src).split('\n').filter((f) => f.endsWith('.md'));
  console.log(`[build-docs-tree] staged ${stagedPages.length} of ${allPages.length} docs pages (deploy/public-docs.txt), ${allow.edits.length} edit(s)`);

  const run = (command, args, env) =>
    execFileSync(command, args, { cwd: stage, stdio: 'inherit', env: { ...process.env, ...env } });

  // `website` has no package.json edge to another workspace package (the strata,
  // `2026-08-26-dependency-model.md`), so `--filter '@*/website...'` (any scope) selects it alone. What
  // `pregenerate` reads of the rest of the checkout is source, not a built dist: the feature
  // declarations come from core's import-free `feature-declaration.ts` (openmixer#176). So nothing
  // else is installed or built: no closure build, which reached the declarations package, whose
  // build needs the -devel headers a docs runner does not have. Node, pnpm and git are the whole
  // toolchain (scripts/build-docs-tree-clean.test.mjs builds it in a clean fedora:45).
  const CLOSURE_FILTERS = ['--filter', '@*/website...'];
  run('pnpm', ['install', '--frozen-lockfile', ...CLOSURE_FILTERS]);
  // `generate` builds the site, with its own base URL and assets dir.
  run('pnpm', ['--filter', '@*/website', 'generate'], {
    NUXT_APP_BASE_URL: baseURL,
    NUXT_APP_BUILD_ASSETS_DIR: DOCS_ASSETS_DIR,
    // The console's docs build extends the manual layer; here it extends THIS repository's.
    OPENMIXER_MANUAL_LAYER: LAYER_DIR,
  });

  const built = join(stage, 'packages/website/.output/public');
  if (!existsSync(join(built, 'docs/manual/index.html'))) {
    die(`the docs build produced no ${built}/docs/manual/index.html — nothing to publish`);
  }

  // Whatever else stamped the build (an installed package, a tag the copy did not drop), no archive
  // tag or working-branch ref leaves the desk: each becomes the revision, or the word development.
  // check-public.mjs refuses one that survives.
  let scrubbed = 0;
  for (const rel of readdirSync(built, { recursive: true }).map(String)) {
    const file = join(built, rel);
    if (BINARY.has(extname(rel).toLowerCase()) || !statSync(file).isFile()) continue;
    const text = readFileSync(file, 'utf8');
    const clean = scrubBranchNames(text, revision);
    if (clean !== text) {
      writeFileSync(file, clean);
      scrubbed++;
    }
  }
  console.log(`[build-docs-tree] branch and tag names replaced in ${scrubbed} file(s)`);

  return { built, revision };
}

// ---------------------------------------------------------------------------
// The PUBLISH half's input: a tree somebody built, taken only if it is this site's
// ---------------------------------------------------------------------------

function readTree(dir) {
  const metaFile = join(dir, TREE_META);
  if (!existsSync(metaFile) || !existsSync(join(dir, 'public'))) {
    die(`${dir} is not a docs tree: it needs ${TREE_META} and public/`);
  }
  const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
  if (meta.mount === 'help') die(`the tree (openmixer ${meta.revision}) is a /help/ tree, packaged as openmixer-manual: it is never published on the site`);
  // A tree carries its links, so a tree built for another prefix points past this site.
  if (meta.baseURL !== baseURL) {
    die(
      `the docs tree (openmixer ${meta.revision}) was built for base ${meta.baseURL}; the ${channelName} tree of this site is built for ${baseURL}; ` +
        `build the tree again with DOCS_CHANNEL=${channelName}`,
    );
  }
  // The list is the one list: a tree built from another one carries pages it does not name
  // or lacks pages it does.
  if (meta.listHash !== listHash) {
    die(
      `the docs tree (openmixer ${meta.revision}) was built from another deploy/public-docs.txt than this one.\n` +
        `  A change to the list is a new tree: build it again from the checkout (--emit) and pin it in deploy/docs-tree.${channelName}.txt.`,
    );
  }
  return { built: join(dir, 'public'), revision: meta.revision, builtAt: meta.builtAt };
}

/** Writes the tree for --emit: docs-tree.json and public/, as one tarball. */
function emitTree({ built, revision }) {
  // What leaves the desk is public the moment it is attached to a release.
  try {
    execFileSync('node', [join(here, 'check-public.mjs'), built], { stdio: 'inherit' });
  } catch {
    die('the public guard refused the built docs tree; nothing was written');
  }
  const stamp = stampFor(src);
  const out = mkdtempSync(join(tmpdir(), 'docs-tree-'));
  try {
    cpSync(built, join(out, 'public'), { recursive: true });
    writeFileSync(
      join(out, TREE_META),
      `${JSON.stringify({ revision, channel: channelName, mount, baseURL, listHash, pages: allow.pages.length, builtAt: stamp }, null, 2)}\n`,
    );
    mkdirSync(dirname(emitTo), { recursive: true });
    tarReproducible(emitTo, out, [TREE_META, 'public'], stamp);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  const sha256 = createHash('sha256').update(readFileSync(emitTo)).digest('hex');
  console.log(`[build-docs-tree] wrote ${emitTo} (${statSync(emitTo).size} bytes, openmixer ${revision}, ${channelName}, base ${baseURL}, ${allow.pages.length} pages)`);
  console.log(`[build-docs-tree] ${mount === 'help' ? 'deploy/help-tree.txt' : `deploy/docs-tree.${channelName}.txt`}, after attaching the file to the release named there:`);
  console.log(`  release <tag>\n  asset ${emitTo.split('/').pop()}\n  sha256 ${sha256}\n  openmixer ${revision}`);
}

const tree = treeDir ? readTree(treeDir) : buildFromCheckout();
if (emitTo) {
  emitTree(tree);
  process.exit(0);
}
const { built, revision } = tree;
if (!existsSync(join(built, 'docs/manual/index.html'))) {
  die(`the docs tree has no ${built}/docs/manual/index.html — nothing to publish`);
}

// ---------------------------------------------------------------------------
// Publish it into the generated site
// ---------------------------------------------------------------------------

/** Every file under `dir`, as paths relative to it. */
function filesUnder(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const full = join(entry.parentPath ?? entry.path, entry.name);
    if (entry.isFile()) out.push(relative(dir, full));
  }
  return out;
}

const produced = filesUnder(built);
if (produced.length === 0) die(`the docs build wrote no files to ${built} — nothing was published`);

let copied = 0;
let shared = 0;
let layered = 0;
const collisions = [];
for (const rel of produced) {
  if (SITE_OWNS.has(rel)) continue;
  if (layerOwns(rel)) {
    layered++;
    continue;
  }
  const from = join(built, rel);
  const to = join(dist, rel);
  if (existsSync(to)) {
    if (readFileSync(from).equals(readFileSync(to))) {
      shared++;
      continue;
    }
    collisions.push(rel);
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
  copied++;
}

if (collisions.length > 0) {
  for (const rel of collisions) console.error(`  COLLISION  ${rel}`);
  die(
    `${collisions.length} file(s) exist in both sites with different contents.\n` +
      '  Publishing either one would silently break the other. Give the docs build its own\n' +
      '  asset directory, or give the route to one site and only one.',
  );
}

// ---------------------------------------------------------------------------
// Presence-verify, against the destination
// ---------------------------------------------------------------------------

const missing = produced.filter((rel) => !SITE_OWNS.has(rel) && !layerOwns(rel) && !existsSync(join(dist, rel)));

// Every page the layer holds was rendered by THIS site's generate, before the tree was merged.
const unrendered = SITE_LAYER_PAGES.filter((p) => !existsSync(join(dist, p.route.slice(1), 'index.html')));
if (unrendered.length > 0) {
  die(`${unrendered.length} manual layer page(s) are not on the site: ${unrendered.map((p) => p.route).join(', ')} — run \`npm run generate\` first`);
}
if (missing.length > 0) die(`${missing.length} file(s) were not written: ${missing.slice(0, 5).join(', ')}`);

const REQUIRED = ['docs/manual/index.html', 'docs/architecture/one-summing-bus/index.html'];
for (const rel of REQUIRED) {
  const full = join(dist, rel);
  if (!existsSync(full) || statSync(full).size === 0) die(`${rel} is missing or empty in ${dist}`);
}

// Every listed page has a page on the site, and no doc page is there that the list does not
// name: checked by path, against the destination.
const routeOf = (md) => `docs/${md.replace(/\.md$/, '').replace(/(^|\/)index$/, '')}`.replace(/\/$/, '');
const expected = new Set(allow.pages.filter((p) => p !== 'index.md').map(routeOf));
// A layer page is the site's own: a channel whose tree does not leave the layer to the site (staging, devel)
// need not carry a page its checkout never had, so it is not owed there. The stray check below is unchanged.
const layerRoutes = new Set(LAYER_PAGES.map((p) => routeOf(p.docPath)));
const owedByTree = (r) => !(SITE_LAYER_PAGES.length === 0 && layerRoutes.has(r));
const unpublished = [...expected].filter((r) => owedByTree(r) && !existsSync(join(dist, r, 'index.html')));
if (unpublished.length > 0) die(`${unpublished.length} listed page(s) are not on the site: ${unpublished.join(', ')}`);
const DOCS_SECTIONS = new Set(allow.pages.filter((p) => p.includes('/')).map((p) => p.split('/')[0]));
const strays = filesUnder(join(dist, 'docs'))
  .filter((f) => f.endsWith('index.html') && DOCS_SECTIONS.has(f.split('/')[0]))
  .map((f) => `docs/${f.replace(/\/?index\.html$/, '')}`)
  .filter((r) => !expected.has(r));
if (strays.length > 0) die(`${strays.length} doc page(s) on the site are not on the list: ${strays.slice(0, 5).join(', ')}`);
const publishedManual = filesUnder(join(dist, 'docs/manual')).filter((f) => f.endsWith('index.html')).length;

const publishedDocs = filesUnder(join(dist, 'docs'))
  .filter((f) => f.endsWith('index.html'))
  .filter((f) => !released || !CHANNEL_NAMES.some((c) => f.startsWith(`${c}/`))).length;

// A staging or devel mount's own index forwards to its tree's docs hub, at once and without being indexed.
if (!released) {
  const hub = `${baseURL}docs/`;
  writeFileSync(
    join(dist, 'index.html'),
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
      `<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${hub}">` +
      `<title>openmixer docs (${channelName})</title></head>` +
      `<body><p><a href="${hub}">openmixer docs (${channelName})</a></p></body></html>\n`,
  );
}

writeFileSync(
  join(dist, MANIFEST),
  `${JSON.stringify(
    {
      revision,
      channel: channelName,
      from: treeDir ? 'docs tree' : 'checkout',
      publishedAt: tree.builtAt ?? stampFor(src),
      files: copied,
      docPages: publishedDocs,
      manualPages: publishedManual,
    },
    null,
    2,
  )}\n`,
);

console.log(
  `[build-docs-tree] published ${copied} files (${shared} already identical, e.g. shared font subsets; ` +
    `${layered} left to the manual layer's ${SITE_LAYER_PAGES.length} page(s)): ` +
    `${publishedDocs} doc pages, ${publishedManual} of them manual chapters, from ${revision}, the ${channelName} tree at /${prefix}`,
);
