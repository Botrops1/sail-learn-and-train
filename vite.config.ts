import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { scalePxPlugin } from './scripts/scale-px.mjs';
import { goatCounterTags, parseBuildEnv } from './src/app/buildChannel';
import { offlineFiles, offlineWorker, webManifest } from './src/app/offlineBuild';

/** Where GitHub Pages serves the site; the base path (main or a PR preview) is added to it. */
const SITE_ORIGIN = 'https://botrops1.github.io';

/** APP_CHANNEL / APP_VERSION (PHASE_LAUNCH_SPEC 3.1): throws for a release without a valid version. */
const build = parseBuildEnv(process.env.APP_CHANNEL, process.env.APP_VERSION);

/** The visitor counter's site code on goatcounter.com (PHASE_LAUNCH_SPEC 10.1, 10.2). */
const GOATCOUNTER_CODE = 'sail-learn-and-train';

/**
 * Link previews need full addresses (WhatsApp, Telegram and Facebook do not resolve relative
 * ones): `%SITE_URL%` in index.html becomes the site's full address, so a PR preview points at
 * its own picture.
 */
function siteUrl(): Plugin {
  let base = '/';
  return {
    name: 'site-url',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html) {
      const counter = goatCounterTags(build.channel, GOATCOUNTER_CODE);
      return html
        .replaceAll('%SITE_URL%', `${SITE_ORIGIN}${base}`)
        .replace('  </head>', counter === '' ? '  </head>' : `  ${counter}\n  </head>`);
    },
  };
}

/**
 * The app's own window and its use without internet (PHASE_DESKTOP2_SPEC 11): once everything is
 * written, the manifest and a service worker that knows this build's files.
 */
function ownWindow(): Plugin {
  let outDir = 'dist';
  return {
    name: 'own-window',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: () => [
      { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
    ],
    writeBundle() {
      const read = (file: string) => readFileSync(path.join(outDir, file), 'utf8');
      const page = read('index.html');
      const entry = /src="[^"]*\/(assets\/[^"]+\.js)"/.exec(page)?.[1];
      if (!entry) throw new Error('own-window: index.html names no script');
      writeFileSync(path.join(outDir, 'manifest.webmanifest'), webManifest(build.channel));
      const built = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((item) => item.isFile())
        .map((item) =>
          path.relative(outDir, path.join(item.parentPath, item.name)).split(path.sep).join('/'),
        );
      const files = offlineFiles(built);
      // The files outside assets/ do not carry their content in their names.
      const hash = createHash('sha256').update(page).update(files.join());
      for (const file of files.filter((name) => !name.startsWith('assets/'))) {
        hash.update(readFileSync(path.join(outDir, file)));
      }
      const id = hash.digest('hex').slice(0, 12);
      writeFileSync(path.join(outDir, 'sw.js'), offlineWorker({ id, entry, files }));
    },
  };
}

/** Full commit hash of the build: GitHub Actions provides it, locally ask git. */
function commitHash(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  base: '/sail-learn-and-train/',
  plugins: [siteUrl(), ownWindow()],
  // Every size in the style sheet follows the scale of a large monitor (PHASE_DESKTOP_SPEC 6.8).
  css: { postcss: { plugins: [scalePxPlugin()] } },
  define: {
    __BUILD_HASH__: JSON.stringify(commitHash()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __BUILD_CHANNEL__: JSON.stringify(build.channel),
    __BUILD_VERSION__: JSON.stringify(build.version),
  },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        // three.js in its own chunk: it changes rarely (better caching) and the size budget
        // in PHASE1_SPEC 10 is measured without it.
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
    // The three.js chunk alone is about 535 kB minified (about 133 kB gzipped).
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Some simulation sweeps take a few seconds; the 5 s default failed them on a busy machine.
    testTimeout: 30_000,
  },
});
