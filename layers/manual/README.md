# @openmixer/manual — the public OpenMixer manual as a Nuxt layer

The pages of the OpenMixer manual that are public, their renderer and their routes, in one Nuxt
layer that two builds extend:

- **this site** (`openmixer-www`), which registers `layers/` itself and renders every page at
  `/docs/<section>/<page>` (and `/ca/docs/...`);
- **the console's /help/** (`packages/website` in openmixer), which extends this directory
  (`OPENMIXER_MANUAL_LAYER`) or a pinned ref of it, and renders the pages with its own manual
  chrome (`manualLayer: { routes: false }`) through the same renderer.

Being in this layer IS being published: it holds public pages and nothing else. A page joins it
by moving here from openmixer's `docs/` (one pull request here, one there that deletes the old
copy); a page that leaves the public manual is deleted here.

## Layout

| Path | What |
|---|---|
| `content/en/<section>/<page>.md` | a page; English first, a page exists when its English does |
| `content/en/<section>/images/` | the images its pages name, relatively |
| `content/ca/<section>/<page>.md` | a reviewed Catalan translation of the English page at the same path |
| `i18n/<locale>.json` | the layer's own words, same keys in every locale |
| `routes.mjs` | the routes, read off `content/en/` — never a hand list |
| `modules/manual-layer.ts` | one route per page (never a catch-all), its prerender, the `#manual-layer` alias |
| `app/utils/manual-layer.ts` | the registry: a page per locale, the English standing in, images as asset URLs |
| `app/utils/manual-render.ts` | the one renderer, alias `#manual-render`: markdown-it, heading ids and contents, links and images read against the page's own path; a consumer adds its classes, which pages it routes and where its images are served |
| `app/components/ManualLayerPage.vue` | the page component this site uses, over that renderer |

A locale without its own file of a page shows the English with a "not translated yet" line.

The design is openmixer's `docs/design/specs/2026-11-29-public-manual-layer.md`.
`scripts/manual-layer.test.mjs` holds the layout and that every link of a page names a published page; `scripts/manual-render.test.mjs` holds the renderer; `scripts/build-docs-tree.mjs` leaves a page
the layer holds to this site's own generate.
