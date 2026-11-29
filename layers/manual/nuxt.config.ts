// SPDX-License-Identifier: GPL-3.0-or-later
// @openmixer/manual — the public OpenMixer manual as a Nuxt layer.
//
// Extended by the site (openmixer-www, which registers `layers/` itself) and by the console's
// /help/ build (packages/website in openmixer, through `extends:`). The design is openmixer's
// docs/design/specs/2026-11-29-public-manual-layer.md: this layer is the one store of a public
// page's prose; being in it IS being published, so it holds public pages and nothing else.
//
// No app.vue, no theme, no navigation: a consumer keeps its own shell.
import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  modules: [fileURLToPath(new URL('./modules/manual-layer.ts', import.meta.url))],
});
