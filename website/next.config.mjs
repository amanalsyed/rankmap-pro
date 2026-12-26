import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const nextDir = path.dirname(require.resolve('next/package.json'));
const modernPolyfills = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'polyfills-modern.js');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
