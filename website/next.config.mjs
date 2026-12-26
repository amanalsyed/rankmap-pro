import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const websiteDir = path.dirname(fileURLToPath(import.meta.url));
const nextDir = path.dirname(require.resolve('next/package.json'));
const modernPolyfills = path.join(websiteDir, 'lib', 'polyfills-modern.js');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The repo has a second package-lock.json at its root (the Chrome extension).
  // Keep the website as its own root so Next doesn't guess.
  outputFileTracingRoot: websiteDir,
  experimental: {
    // Put the site's CSS in <style> tags in the HTML instead of separate
    // <link rel="stylesheet"> files, so the first paint doesn't wait on extra
    // requests (Lighthouse: render-blocking requests, network dependency tree).
    inlineCss: true,
  },
  webpack(config, { isServer }) {
    if (!isServer) {
      // Next.js always bundles its legacy polyfills for the browser, ignoring browserslist.
      // Swap them for the one our supported browsers still need (see lib/polyfills-modern.js).
      config.resolve.alias = {
        ...config.resolve.alias,
        [path.join(nextDir, 'dist', 'build', 'polyfills', 'polyfill-module')]: modernPolyfills,
      };
    }
    return config;
  },
};

export default nextConfig;
