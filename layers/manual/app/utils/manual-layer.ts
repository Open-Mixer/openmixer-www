// SPDX-License-Identifier: GPL-3.0-or-later
// The manual layer's registry: every page it holds, in every locale it carries, with its images
// resolved to the consumer's own asset URLs.
//
// Sources are imported at build time with Vite's `?raw`, images with `?url`, so a page renders
// under whatever base the consumer is built for (/help/ on a console, / or a channel prefix on
// the site) with no path written by hand. A page exists when its English does (routes.mjs); a
// locale without its own file of a page falls back to the English and says so.
import layerPackage from '../../package.json';
import en from '../../i18n/en.json';
import ca from '../../i18n/ca.json';

/** The layer's own version: what a rendered page says it came from. */
export const MANUAL_LAYER_VERSION: string = layerPackage.version;

/** The reference locale (routes.mjs's REFERENCE_LOCALE). */
export const MANUAL_LAYER_REFERENCE_LOCALE = 'en';

/** The layer's own words, per locale; `check-i18n` holds the two key sets equal. */
export const MANUAL_LAYER_STRINGS: Readonly<Record<string, Readonly<Record<string, string>>>> = { en, ca };

export interface ManualLayerPage {
  /** Path within the docs tree, e.g. `manual/talkback.md` — the same key the console's registry uses. */
  readonly docPath: string;
  /** The page's route, e.g. `/docs/manual/talkback`. */
  readonly route: string;
  /** The locale this source is written in. */
  readonly locale: string;
  /** True when the locale asked for has no file of this page and the English stands in. */
  readonly fallback: boolean;
  /** The first `# ` heading. */
  readonly title: string;
  /** The markdown, its image sources already pointing at the consumer's asset URLs. */
  readonly source: string;
}

const RAW = import.meta.glob('../../content/*/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const IMAGES = import.meta.glob('../../content/*/**/images/*.{png,jpg,jpeg,svg,webp}', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** `../../content/en/manual/talkback.md` -> [`en`, `manual/talkback.md`]. */
function split(key: string): [string, string] {
  const rest = key.slice(key.indexOf('/content/') + '/content/'.length);
  const at = rest.indexOf('/');
  return [rest.slice(0, at), rest.slice(at + 1)];
}

function routeOf(docPath: string): string {
  const slug = docPath.replace(/\.md$/, '').replace(/(^|\/)index$/, '');
  return `/docs${slug === '' ? '' : `/${slug}`}`;
}

/** Point a page's relative image sources at the URLs Vite emitted for them. */
function resolveImages(source: string, locale: string, docPath: string): string {
  const dir = docPath.split('/').slice(0, -1).join('/');
  return source.replace(/(!\[[^\]]*\]\()([^)\s]+)/g, (whole, open: string, src: string) => {
    if (/^(https?:|data:|\/)/.test(src)) return whole;
    const parts = dir === '' ? [] : dir.split('/');
    for (const seg of src.split('/')) {
      if (seg === '..') parts.pop();
      else if (seg !== '.' && seg !== '') parts.push(seg);
    }
    const local = IMAGES[`../../content/${locale}/${parts.join('/')}`];
    const reference = IMAGES[`../../content/${MANUAL_LAYER_REFERENCE_LOCALE}/${parts.join('/')}`];
    const url = local ?? reference;
    return url ? `${open}${url}` : whole;
  });
}

function titleOf(source: string, docPath: string): string {
  return /^#\s+(.+)$/m.exec(source)?.[1]?.trim() ?? docPath.replace(/\.md$/, '');
}

const BY_LOCALE = new Map<string, Map<string, string>>();
for (const [key, source] of Object.entries(RAW)) {
  const [locale, docPath] = split(key);
  if (!BY_LOCALE.has(locale)) BY_LOCALE.set(locale, new Map());
  BY_LOCALE.get(locale)!.set(docPath, source);
}

/** Every page in the reference locale, in path order. */
export const MANUAL_LAYER_DOC_PATHS: readonly string[] = [...(BY_LOCALE.get(MANUAL_LAYER_REFERENCE_LOCALE)?.keys() ?? [])].sort();

/** One page in one locale, the English standing in for a missing translation; undefined when the layer has no such page. */
export function manualLayerPage(docPath: string, locale = MANUAL_LAYER_REFERENCE_LOCALE): ManualLayerPage | undefined {
  const reference = BY_LOCALE.get(MANUAL_LAYER_REFERENCE_LOCALE)?.get(docPath);
  if (reference === undefined) return undefined;
  const translated = BY_LOCALE.get(locale)?.get(docPath);
  const from = translated === undefined ? MANUAL_LAYER_REFERENCE_LOCALE : locale;
  const raw = translated ?? reference;
  return {
    docPath,
    route: routeOf(docPath),
    locale: from,
    fallback: translated === undefined && locale !== MANUAL_LAYER_REFERENCE_LOCALE,
    title: titleOf(raw, docPath),
    source: resolveImages(raw, from, docPath),
  };
}

/** The page a route names (`/docs/manual/talkback`), or undefined. */
export function manualLayerPageForRoute(route: string, locale?: string): ManualLayerPage | undefined {
  const path = route.replace(/\/+$/, '');
  const docPath = MANUAL_LAYER_DOC_PATHS.find((p) => routeOf(p) === path);
  return docPath === undefined ? undefined : manualLayerPage(docPath, locale);
}

/** The layer's word for `key` in `locale`, the English standing in. */
export function manualLayerText(key: string, locale = MANUAL_LAYER_REFERENCE_LOCALE): string {
  return MANUAL_LAYER_STRINGS[locale]?.[key] ?? MANUAL_LAYER_STRINGS[MANUAL_LAYER_REFERENCE_LOCALE]?.[key] ?? key;
}
