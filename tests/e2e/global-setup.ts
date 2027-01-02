import { rmSync } from 'node:fs';
import type { TestProject } from 'vitest/node';
import { buildExtension } from './browser.mjs';

/** Build once; every test file loads the same build in its own browser. EXTENSION_DIR skips it. */
export default function setup(project: TestProject) {
  const given = process.env.EXTENSION_DIR;
  const dir = given ?? buildExtension();
  project.provide('extensionDir', dir);
  return () => {
    if (!given) rmSync(dir, { recursive: true, force: true });
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    extensionDir: string;
  }
}
