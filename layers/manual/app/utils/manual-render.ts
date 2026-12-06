// SPDX-License-Identifier: GPL-3.0-or-later
// The one renderer of a manual page's markdown: the site and the console's /help/ both call it.
//
// It owns what a page's prose IS — markdown-it, heading ids and the table of contents, and the
// reading of a relative link or image against the page's own path. A consumer owns what its
// pages LOOK like and WHERE they are served, and says so through the options: the utility
// classes stamped on each tag, and which route a docs path has. Nothing here imports Nuxt, so
// the layer's own tests run it under plain node.
import MarkdownIt from 'markdown-it';
import type { Token } from 'markdown-it/index.js';

/** A heading's anchor id. The console's contextual help deep-links by this slug, so there is one. */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[`*_]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

/**
 * Resolve a relative path against a page's own path within the docs tree. The result is the
 * target's path within the docs tree (`install/packages.md`), or `undefined` when it climbs out of the
 * tree: that is a file of the private source repository, which a reader could not open.
 */
export function resolveDocPath(from: string, rel: string): string | undefined {
  const parts = from.split('/').slice(0, -1);
  for (const seg of rel.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join('/');
}

/** The route slug of a docs path: `.md` dropped, `<dir>/index` collapsed to `<dir>`, the hub empty. */
export function docSlug(docPath: string): string {
  return docPath.replace(/\.md$/, '').replace(/(^|\/)index$/, '');
}

export interface TocEntry {
  id: string;
  text: string;
  level: number;
}

export interface RenderedManual {
  html: string;
  toc: TocEntry[];
}

export interface RenderOptions {
  /** The page's own path within the docs tree, so a relative link or image resolves. */
  docPath: string;
  /**
   * The href of another docs page, from its docs path and the link's `#hash` (or ''). `undefined`
   * leaves the text with no href: the page is not published. Default: every `.md` page under
   * the docs tree is a route at `<baseURL>docs/<slug>`.
   */
  routeFor?: (docPath: string, hash: string) => string | undefined;
  /** The URL of an image a page names by a relative path (already resolved to docs-tree form), or `undefined` to leave it as written. */
  imageFor?: (docPath: string) => string | undefined;
  /** The prefix the consumer is served under, with its trailing slash. Default `/`. */
  baseURL?: string;
  /** Utility classes stamped on each tag as it is built, keyed by tag; none by default. */
  classes?: Readonly<Record<string, string>>;
  /** Classes of a fenced block: the `<pre>` well and the `<code>` inside it. */
  fence?: { pre: string; code: string };
}

/** Stamp the tag's classes onto a token and every inline child; never a fenced block. */
function styleToken(token: Token, classes: Readonly<Record<string, string>>): void {
  if (token.type !== 'fence' && token.type !== 'code_block' && token.nesting >= 0) {
    const cls = classes[token.tag];
    if (cls) token.attrJoin('class', cls);
  }
  for (const child of token.children ?? []) styleToken(child, classes);
}

/** Render one manual page. */
export function renderManual(source: string, options: RenderOptions): RenderedManual {
  const baseURL = options.baseURL ?? '/';
  const routeFor =
    options.routeFor ?? ((docPath: string, hash: string) => (docPath.endsWith('.md') ? `${baseURL}docs${docSlug(docPath) === '' ? '' : `/${docSlug(docPath)}`}${hash}` : undefined));
  const md = new MarkdownIt({ html: false, linkify: true, breaks: false });
  const toc: TocEntry[] = [];
  const used = new Set<string>();

  md.renderer.rules.heading_open = (tokens, idx, renderOptions, _env, self) => {
    const tok = tokens[idx]!;
    const level = Number(tok.tag.slice(1));
    const text = tokens[idx + 1]?.content ?? '';
    const base = slugify(text);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    tok.attrSet('id', id);
    if (level === 2 || level === 3) toc.push({ id, text, level });
    return self.renderToken(tokens, idx, renderOptions);
  };

  md.renderer.rules.link_open = (tokens, idx, renderOptions, _env, self) => {
    const tok = tokens[idx]!;
    const href = tok.attrGet('href') ?? '';
    if (!/^(https?:|mailto:|#)/.test(href)) {
      const at = href.indexOf('#');
      const hash = at >= 0 ? href.slice(at) : '';
      const path = at >= 0 ? href.slice(0, at) : href;
      if (path !== '') {
        const target = resolveDocPath(options.docPath, path);
        const routed = target === undefined ? undefined : routeFor(target, hash);
        if (routed === undefined) tok.attrs = (tok.attrs ?? []).filter(([k]) => k !== 'href');
        else tok.attrSet('href', routed);
      }
    }
    return self.renderToken(tokens, idx, renderOptions);
  };

  const defaultImage = md.renderer.rules.image!;
  md.renderer.rules.image = (tokens, idx, renderOptions, env, self) => {
    const tok = tokens[idx]!;
    const src = tok.attrGet('src') ?? '';
    if (!/^(https?:|data:|\/)/.test(src)) {
      const target = resolveDocPath(options.docPath, src);
      const url = target === undefined ? undefined : options.imageFor?.(target);
      if (url !== undefined) tok.attrSet('src', url);
    }
    return defaultImage(tokens, idx, renderOptions, env, self);
  };

  if (options.fence) {
    const { pre, code } = options.fence;
    // markdown-it puts a fence's attributes on the inner <code>, but the well (border, background,
    // scroll) belongs to the <pre>, so both are emitted here.
    const renderPre = (tokens: Token[], idx: number): string => {
      const tok = tokens[idx]!;
      const lang = tok.info.trim().split(/\s+/g)[0];
      const langClass = lang ? ` language-${md.utils.escapeHtml(lang)}` : '';
      return `<pre class="${pre}"><code class="${code}${langClass}">${md.utils.escapeHtml(tok.content)}</code></pre>\n`;
    };
    md.renderer.rules.fence = renderPre;
    md.renderer.rules.code_block = renderPre;
  }

  const classes = options.classes;
  if (classes) {
    md.core.ruler.push('prose-classes', (state) => {
      for (const token of state.tokens) styleToken(token, classes);
      return true;
    });
  }

  return { html: md.render(source), toc };
}
