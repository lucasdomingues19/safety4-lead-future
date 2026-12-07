/**
 * Title and description rules shared by the build-time prerender
 * (scripts/prerender-routes.ts) and the browser (setPageSEO callers), so the
 * static HTML and the rendered page always agree.
 *
 * Google shows roughly 60 characters of a title and 155–160 of a description;
 * the rest is cut off with "…" or rewritten.
 */

const BLOG_SUFFIX = " | SafetyTech Academy Blog";

/** A post's <title>: the brand suffix only when the headline leaves room for it. */
export function blogPostTitle(headline: string): string {
  return headline.length + BLOG_SUFFIX.length <= 65 ? `${headline}${BLOG_SUFFIX}` : headline;
}

/** Shortens a description to at most `max` characters, at a word boundary. */
export function clampDescription(text: string, max = 158): string {
  const s = text.trim().replace(/\s+/g, " ");
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const atWord = cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:—–-]+$/, "");
  return `${atWord}…`;
}
