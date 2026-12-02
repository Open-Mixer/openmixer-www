// SPDX-License-Identifier: GPL-3.0-or-later
// The manual layer's one build-time piece: it names the layer's content for the consumer and,
// unless the consumer renders the pages itself, gives each page its own route.
//
// ONE ROUTE PER PAGE, NEVER A CATCH-ALL. The site publishes the pages not yet moved into the
// layer from another build (the docs tree), and the console still renders its own docs/ tree
// through `docs/[...slug]`; a catch-all here would shadow both, and on the site a client-side
// link would route into the wrong app. A static route outranks a consumer's catch-all, so the
// layer's page wins exactly where the layer holds a page and nowhere else.
//
//   manualLayer: { routes: true }    (default) the site: a route, its prerender, its route rule
//   manualLayer: { routes: false }   the console: its docs registry merges the layer's pages and
//                                    its own catch-all renders them with its own chrome
// `nuxt/kit`, not `@nuxt/kit`: a consumer under pnpm (the console) resolves only its own direct
// dependencies from this directory, and every consumer depends on nuxt.
import { defineNuxtModule } from 'nuxt/kit';
import { fileURLToPath } from 'node:url';
import { layerPages } from '../routes.mjs';

export interface ManualLayerOptions {
  /** Give every layer page its own route. */
  routes: boolean;
}

export default defineNuxtModule<ManualLayerOptions>({
  meta: { name: 'openmixer-manual-layer', configKey: 'manualLayer' },
  defaults: { routes: true },
  setup(options, nuxt) {
    const layerDir = fileURLToPath(new URL('..', import.meta.url));
    // `#manual-layer` is the layer's registry, for a consumer that renders the pages itself.
    nuxt.options.alias['#manual-layer'] = fileURLToPath(new URL('../app/utils/manual-layer.ts', import.meta.url));
    // The content is read with Vite's `?raw` from outside the consumer's root in dev.
    nuxt.options.vite.server ??= {};
    nuxt.options.vite.server.fs ??= {};
    nuxt.options.vite.server.fs.allow = [...(nuxt.options.vite.server.fs.allow ?? []), layerDir];
    if (!options.routes) return;

    const pages = layerPages(layerDir);
    const component = fileURLToPath(new URL('../app/manual-layer/ManualLayerRoute.vue', import.meta.url));
    nuxt.hook('pages:extend', (routes) => {
      for (const p of pages) {
        routes.push({ name: `manual-layer${p.route.replace(/\//g, '-')}`, path: p.route, file: component });
      }
    });
    // A consumer may declare the docs tree's routes not its own (the site's NOT_OURS): the
    // layer's pages are, so each is prerendered by name, bare and mounted, the way the site
    // writes every rule — a rule that silently fails to match reads exactly like one that works.
    const mount = (nuxt.options.app.baseURL ?? '/').replace(/\/+$/, '');
    nuxt.options.nitro.prerender ??= {};
    nuxt.options.nitro.prerender.routes = [...(nuxt.options.nitro.prerender.routes ?? []), ...pages.map((p) => p.route)];
    nuxt.options.routeRules ??= {};
    // A page's payload (<route>/_payload.json) is a route of its own: under the site's `/docs/manual/**` rule it was
    // never written, and the page's link to it was broken (check-links refused every publish since the layer landed).
    for (const p of pages) {
      for (const r of [p.route, `${p.route}/_payload.json`]) {
        nuxt.options.routeRules[r] = { ...(nuxt.options.routeRules[r] ?? {}), prerender: true };
        if (mount !== '') nuxt.options.routeRules[`${mount}${r}`] = { prerender: true };
      }
    }
  },
});
