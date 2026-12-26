import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The repo has a second package-lock.json at its root (the Chrome extension).
  // Keep the website as its own root so Next doesn't guess.
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  experimental: {
    // Put the site's CSS in <style> tags in the HTML instead of separate
    // <link rel="stylesheet"> files, so the first paint doesn't wait on extra
    // requests (Lighthouse: render-blocking requests, network dependency tree).
    inlineCss: true,
  },
};

export default nextConfig;
