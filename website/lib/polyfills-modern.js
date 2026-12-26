/**
 * Replaces Next.js's built-in client polyfills (next/dist/build/polyfills/polyfill-module).
 *
 * Next.js 14 ships that file to every browser, whatever the browserslist says. It polyfills
 * Array.prototype.at, flat and flatMap, Object.fromEntries, Object.hasOwn, String trimStart and
 * trimEnd, Promise.prototype.finally and Symbol.prototype.description, which every browser in
 * our browserslist (package.json) already has, so Lighthouse flags it as legacy JavaScript.
 *
 * The one polyfill kept is URL.canParse: Next.js calls it, and Chrome/Edge 111 to 119,
 * Firefox 111 to 114 and Safari 16.4 don't have it.
 */
if (typeof URL !== 'undefined' && !('canParse' in URL)) {
  URL.canParse = function canParse(url, base) {
    try {
      return !!new URL(url, base);
    } catch (e) {
      return false;
    }
  };
}
