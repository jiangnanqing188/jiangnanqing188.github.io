'use strict';

const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildSync } = require('esbuild');

hexo.extend.generator.register('notebook-about-deck', () => {
  const [{ text }] = buildSync({
    entryPoints: [path.join(hexo.theme_dir, 'components/bencho/CardSwap.tsx')],
    bundle: true,
    write: false,
    minify: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    legalComments: 'inline'
  }).outputFiles;
  scriptVersion = createHash('sha256').update(text).digest('hex').slice(0, 12);
  return { path: 'js/about-card-swap.js', data: text };
});

let scriptVersion;
hexo.extend.helper.register('notebook_about_deck_script', () => `/js/about-card-swap.js?v=${scriptVersion}`);
