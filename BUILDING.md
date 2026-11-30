# Building openmixer-www

## Build and preview

```
npm install
npm run generate
```

The result is a directory of plain files in `.output/public`. Serve it with anything:

```
npx serve .output/public
```

`npm run dev` runs it with hot reload on <http://localhost:3000>.

## The base URL is a build input, not a serving option

A prerendered page names its assets absolutely. A site built for `/` and then served
under a path prefix has every asset 404 one level above the mount, so the prefix has to
be known at build time:

```
NUXT_APP_BASE_URL=/openmixer-www/ npm run generate   # a GitHub project page
npm run generate                                     # a domain root
```

It is a build input for LINKS as well as assets: a hand-written `<a href="/docs/rest">` in
a raw anchor points one level above the mount and 404s, while resolving perfectly in a
local preview whose root IS the mount. `NuxtLink` and Vite's `?url` apply the prefix
themselves; anything that cannot goes through `withSiteBase` (`app/utils/site.ts`), and
`npm run docs:links` fails the build on a site-absolute link that missed it.

The technical notes (`content/technical-notes/<slug>.<lang>.md`, English and Catalan) and the projects' documents
(`content/projects/`, each copied at the commit `content/projects/projects.json` records) are rendered by
`npm run pages:gen` before every build. `node scripts/gen-pages.mjs --sync <repo> <commit>` copies a project's
documents at a new commit; `npm run pages:verify` checks every copy against its project.

The Zynthian page (`/docs/zynthian`) is written here, in English and Catalan, from the Zynthian forks' own documents;
`app/data/zynthian-shots.json` records under `follows` each fork's branch, the commit the page was last brought up to
date with and the documents read at it, and under each copied picture its fork file and its sha-256.
`npm run zynthian:check` (before every build) holds each copied picture to its bytes; `npm run zynthian:verify` (in
the publish run) is red when a followed document or a copied picture has changed on the fork's branch since. Bring the
page up to date with the fork, then `npm run zynthian:sync` records the tips and copies the pictures again.

## The documentation tree

The operator manual, its FAQ, install, hardware, administration, troubleshooting and
architecture are markdown in `Open-Mixer/openmixer` under `docs/`, and that repository's own
`packages/website` renders them — the same build a console serves offline at `/help`. This
site publishes THAT build's `/docs/**` tree rather than re-rendering the markdown or
committing a copy of it. openmixer is private, so the build and the publish are two steps, and
only the second one runs in CI:

```
# 1. where the openmixer checkout is (the desk): build the tree and pack it
OPENMIXER_SRC=../openmixer node scripts/build-docs-tree.mjs --emit docs-tree.tar.gz

# 2. anywhere (CI does exactly this): unpack the pinned trees, add them to the generated site
npm run generate
for c in production staging devel; do
  scripts/fetch-docs-tree.sh /tmp/docs-tree-$c $c
  DOCS_TREE=/tmp/docs-tree-$c DOCS_CHANNEL=$c npm run docs:site
done
npm run docs:versions                               # the switcher everywhere; banner and noindex off production
npm run docs:links                                  # every link in the merged tree
npm run check:public                                # nothing private in the output
```

`OPENMIXER_SRC=../openmixer npm run docs:site` does both at once for a preview.

**Three versions.** The site publishes the docs three times, each the same openmixer build from its own pinned
tree (`scripts/docs-channels.mjs`):

| version | path | openmixer branch | pin |
| --- | --- | --- | --- |
| production | `/docs/` | `main` | `deploy/docs-tree.production.txt` |
| staging | `/docs/staging/` | the console's release line | `deploy/docs-tree.staging.txt` |
| devel | `/docs/devel/` | `devel` | `deploy/docs-tree.devel.txt` |

A staging or devel tree is built for the base `/docs/<channel>/` (`DOCS_CHANNEL=<channel>` on both halves), so its
pages are `/docs/<channel>/docs/<section>/...` and `/docs/<channel>/` forwards to its docs hub; a tree built for one
mount is refused at another. `npm run docs:versions`, after the three publishes, writes a version switcher above the
header of every tree page (and `/docs` carries the same one), and on staging and devel pages a banner, "Development
docs. This may change.", linking the production page, and `noindex`. Its words are `i18n/locales/*/docsVersions.json`.

**Following the branch.** Each pin has a `branch` line. `npm run docs:follow` (every build, CI) checks the pins are
whole; `OPENMIXER_SRC=<checkout> npm run docs:follow:verify` is red when a branch moved past its tree's revision and
`docs/` or `packages/website/` changed since, or when the tree is a commit its branch does not contain. The staging and
devel trees are built and pinned by the docs-trees playbook of the operations repository, run on the machine
with the checkout (nightly by its timer, or by hand after a merge): it asks this check which trees are behind, builds
each at its branch's tip and runs `scripts/pin-docs-tree.sh` with `DOCS_CHANNEL`.

**The pin.** `deploy/docs-tree.<channel>.txt` names a release of this repository, the tarball attached to
it and the tarball's sha256. `scripts/fetch-docs-tree.sh` downloads it without a credential and
refuses a file whose sha256 differs, so the site is built from what the pin says and not from
whatever the release holds today. To publish new docs:

1. build the tree (step 1 above); it refuses a tree the public guard (`check-public.mjs`)
   objects to, and prints the pin lines;
2. `scripts/pin-docs-tree.sh docs-tree.tar.gz <openmixer revision>` attaches the tarball to a release of this
   repository (`docs-<openmixer revision>`, or `docs-<channel>-<openmixer revision>` with `DOCS_CHANNEL`, a
   pre-release) and opens the pull request that changes `deploy/docs-tree.<channel>.txt` to the new release, asset,
   sha256 and openmixer revision (`DRY_RUN=1` only rewrites the file; `NO_PR=1` attaches the release and rewrites
   the file, and leaves the commit to the caller). It never force-pushes. The pull request's run is the dry run of the whole site. It needs `gh` and this repository, and
   nothing from the private checkout, so the desk or a job on the openmixer side can run it. Run again for
   a revision that already has a release, it replaces that release's tarball; a pin branch already on origin is
   left as it is.

**The list.** Only the pages named in `deploy/public-docs.txt` are published, and it stays the one
list. It is generated: the manual pages of the feature records (`content/features/<id>.yml`) plus the
general pages in `deploy/public-docs.base.txt`. Edit those, run `npm run features:gen` and commit the
result; `npm run features:verify` (run by every build and by CI) fails on a hand edit or a stale copy.
The same records give the state of each feature on the features page. `node scripts/gen-features.mjs
--sync <checkout>` copies the records from the console's `docs/compare/`, each validated against the
`docs/compare/record.schema.json` that checkout ships; a checkout without `docs/compare` is refused.
The tree is built on a sparse copy of the checkout that holds only those pages (the docs
build bundles every markdown file it can see, so on the whole checkout it shipped the private
design notes, 2026-10-01); a new page in the openmixer repo stays private until it is added to
the list. The tree records a hash of the list it was built from, and the publish step refuses a
tree built from another one: a change to the list is a new tree and a new pin.
`scripts/check-public.mjs` then reads every text file of the built site and fails on a home path,
agent notes, an internal host name or a private address, and on an archive tag
(`archive/<date>/...`) or a working-branch ref (`lane/<name>`). The manual's version line is
`git describe --tags`, so the build keeps only the release tags in its copy of the checkout and
replaces any such name left in the built tree with the revision (an archive tag) or the word
development (a branch ref); `scripts/branch-names.mjs` holds both shapes.

**The private list.** What the guard looks for, what the staged copy leaves out and what the MCP
table redacts are names of the private tree, so they are not in this repository: the scripts read
them from a JSON file at the path in `PUBLIC_GUARD_LIST`, which has no default. Its shape is described in `scripts/private-list.mjs`. Without
it `check-public.mjs` exits 3, and the docs build and the MCP generator refuse; none of them passes
on an empty list. The guard's own tests use a neutral list of planted markers, so they run anywhere.
In CI the list comes from the `PUBLIC_GUARD_LIST_JSON` secret.

**Private issue numbers.** typedoc copies the console's doc comments, which cite the issue that asked
for a line. `scripts/gen-typedoc.mjs` strips every such reference from `public/api-docs/`
(`scripts/issue-refs.mjs`), `npm run check:refs` fails on one left in `public/`, and `check-public.mjs`
fails on one in the built site. None of them needs the private list.

**The MCP list.** `/docs/mcp` publishes the MCP tools and environment variables named in
`deploy/public-mcp.txt` and no others: `scripts/gen-mcp-tools.mjs` reads every row the package
registers and writes only the listed ones to `app/data/mcp-tools.json`. A tool the package gains
stays off the page until a line adds it, and a line naming a row the package no longer has is
refused. `node --test scripts/gen-mcp-tools.test.mjs` holds both rules.

`scripts/build-docs-tree.mjs` does both steps. It refuses rather than delivering less than it
claims: no tree, no publish (there is deliberately no snapshot to fall back on); a tree built for
another base URL or from another list is refused; any file that would overwrite one of this
site's own is a failure, not a last-writer-wins; and afterwards it checks, on the published tree,
that every listed page is there and no unlisted one is. It leaves `_docs_nuxt/source.json` naming
the openmixer revision the tree came from. `node --test scripts/build-docs-tree.test.mjs` holds
these refusals.

The docs build gets its own `NUXT_APP_BUILD_ASSETS_DIR` (`/_docs_nuxt/`), because two Nuxt
apps under one prefix share `_nuxt/`, where every file is content-hashed except
`_nuxt/builds/latest.json` — and the app whose manifest is overwritten hard-reloads on every
navigation. `nuxt.config.ts` declares those `/docs/<section>` routes `prerender: false`:
they arrive after this build, and the crawler would otherwise fail the generate on a link
into them.

### The manual layer

`layers/manual` is the public manual as a Nuxt layer (its README says what it holds). The pages it
holds are rendered by this site's own `npm run generate`; `scripts/build-docs-tree.mjs` does not
publish the docs tree's copy of them, and refuses a layer page the generate did not render. The
pages move into it from the docs tree one section at a time, and when the last one has moved the
tree, its pin and the allowlist go. The design, the order of the moves and the points still open
are openmixer's `docs/design/specs/2026-11-29-public-manual-layer.md`.

### The /help/ tree and the openmixer-manual package

The console's offline manual is not built in the console's RPM: it is the `openmixer-manual` package of this
repository (`packaging/openmixer-manual.spec`, `.github/workflows/release.yml`), which installs the tree
`deploy/help-tree.txt` pins. That tree is the same docs build made for the console's `/help/` mount
(`DOCS_MOUNT=help node scripts/build-docs-tree.mjs --emit help-tree.tar.gz`, where the openmixer checkout is), pinned
with `DOCS_MOUNT=help scripts/pin-docs-tree.sh` on its own `help-<revision>` release. It is packaged and never
published on the site: the publish half refuses it. The package's version is the layer's.

## The benchmark data

`/benchmarks` is rendered from `benchmarks/runs/*.json`, documents of format `omx-bench/1` written by
the bench harness of `plugin-hostd`: committed data, and the page derives every figure and table from it at
build time, the way `/plugins/` does from `app/data/plugin-catalog/`. `benchmarks/schema/omx-bench.v1.schema.json`
is the contract and `npm run benchmarks:check` (wired into `predev`, `prebuild` and `pregenerate`) fails the
build on a file that does not match it. The page shows the newest run of each machine class (`rpi5`, `desk`,
`ci`) and states the run id and software versions of the data it shows. The format, the four hosts, the
the scenario modes and how to add a run are in `benchmarks/README.md`;
`node --test scripts/check-benchmarks.test.mjs` holds the refusals and the derivations.

## The plugin catalog data

`/plugins/` is rendered from `app/data/plugin-catalog/`, which `scripts/plugin-catalog-from-records.mjs` writes
from the public qualification records (Open-Mixer/plugin-db-qualification) at the one commit
`plugin-catalog/pin.json` names, the way `content/projects/projects.json` pins project documents. The data is
committed; the build reads it and `npm run catalog:check` (wired into `predev`, `prebuild` and `pregenerate`)
fails on data that does not match `plugin-catalog/schema/plugin-catalog.v2.schema.json` or that disagrees with
itself. To take newer records, run `npm run catalog:sync -- <commit>`, then `npm run catalog:verify`, and commit
the pin with the data; `plugin-catalog/README.md` has the fields and the rules. The generator downloads the
commit as one archive, so these two steps need network access. `node --test scripts/*.test.mjs` holds the refusals of the
check and of the generator.

## Publishing

### GitHub Pages

`.github/workflows/pages.yml` builds on a push to `main` and publishes the site at the
root of <https://open-mixer.github.io/>, with `NUXT_APP_BASE_URL=/`. The root is served from
`Open-Mixer/open-mixer.github.io`, which also holds the package repositories, so the workflow
does not deploy a Pages artifact: it checks that repository out and `scripts/deploy-root.sh`
replaces only the top-level paths listed in `deploy/site-owns.txt`, refusing a change that
reaches anything else. A pull request runs the same steps as a dry run. Every page also gets
a redirect page at its old `/openmixer-www/` address (`scripts/redirect-stubs.mjs`).

The workflow reads only public sources: this repository, the pinned docs tree (a release of this
repository) and `Open-Mixer/open-mixer.github.io`. If the pinned tree cannot be downloaded or its
sha256 differs, the run fails and the root keeps serving the previous commit — deliberately,
because a site that quietly loses its manual looks exactly like a site that never had one. It
needs two secrets (**Settings → Secrets and variables → Actions**), both for the publish and
neither for a pull request:

- `PAGES_TOKEN`, with push access to `Open-Mixer/open-mixer.github.io`.
- `SITE_GPG_KEY`, the key that signs the publish commit. Without it the publish step refuses
  to push; the dry run does not need it.

### The cluster

`.output/public` is a static tree with no runtime dependencies, so it can also be served
from the cluster behind the existing ingress — copy the directory into a web root, or
build an image `FROM` any static file server with the tree at its document root. Nothing
in the site needs Node once it is generated.

## What goes on this site

Authored documentation and honest product description. Not development material: design
records, working notes, audits and task lists stay private and are neither linked nor
reproduced here.

Every claim on the site is backed by something real in the openmixer repository. A
capability that is built but unverified says so; a capability that does not exist is not
mentioned. The screenshots are captures of the running console on the reference rig —
there are no mockups.

## Structure

```
app/pages/         index, architecture, features, faq, get-it, links, and docs/ (the docs
                   section: index, getting-started, recording, rest/, abstractions)
app/components/    the shared pieces: header, footer, hero, slab, screenshot, status tag
app/data/          generated JSON the docs pages import at build time, plus the one hand-
                   curated file (abstractions-curated.json) — see scripts/ below
app/assets/css/    Tailwind entry, Nuxt UI, and the brand tokens — the only stylesheet
public/img/        the console mark and the screenshots
scripts/           build-docs-tree.mjs builds and publishes the openmixer docs tree (above), and the
                   reference pipeline: gen-rest-reference.mjs and gen-typedoc.mjs +
                   gen-abstractions.mjs read an openmixer checkout (OPENMIXER_SRC, default
                   ../openmixer) and regenerate app/data/*.json, public/api-docs/ and
                   public/openapi.json — wired as predev/prebuild/pregenerate, so they run
                   before dev, build and generate and the site never carries stale reference
                   pages. Never hand-edit the generated files; the checked-in one is the
                   curated half typedoc cannot read (Vue components, C headers). openmixer's
                   typedoc.json carries `packageOptions: { disableSources: true }` — the repo
                   is private, so a "Defined in" link to github.com/Open-Mixer/openmixer would
                   404 for every reader. It has to sit under `packageOptions`, not at the top
                   level: `entryPointStrategy: "packages"` re-reads options per package and a
                   root-level `disableSources` never reaches that re-read, so the flag silently
                   did nothing and every generated page still linked the private repo until this
                   was caught. Turn it back on (move it back to the top level, or drop it) once
                   the repo opens.
```

Styling is Tailwind utilities and Nuxt UI components. There are no hand-written CSS rules
and no second stylesheet.
