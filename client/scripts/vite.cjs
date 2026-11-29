#!/usr/bin/env node
/**
 * Launches the Vite CLI with scripts/random-fallback.cjs preloaded into Vite AND every Node child it
 * spawns (esbuild-wasm runs as a separate `node` process and inherits NODE_OPTIONS).
 * Usage (package.json): node scripts/vite.cjs [dev|build|preview] [...vite args]
 */
'use strict';
const path = require('node:path');
const { spawn } = require('node:child_process');

// Forward slashes keep NODE_OPTIONS quoting simple on Windows (Node accepts them).
const preload = path.join(__dirname, 'random-fallback.cjs').replace(/\\/g, '/');
const flag = `--require "${preload}"`;
const env = { ...process.env };
if (!(env.NODE_OPTIONS || '').includes('random-fallback.cjs')) {
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ? env.NODE_OPTIONS + ' ' : ''}${flag}`;
}

// vite's package "exports" hide bin/, so locate it via package.json
let vitePkg;
try {
  vitePkg = require.resolve('vite/package.json', { paths: [path.join(__dirname, '..')] });
} catch {
  console.error('\n  Vite is not installed in client/node_modules.\n  Run "npm install" inside the client folder (or "npm run install:all" in the project root) first.\n');
  process.exit(1);
}
const viteBin = path.join(path.dirname(vitePkg), 'bin', 'vite.js');
const child = spawn(process.execPath, [viteBin, ...process.argv.slice(2)], { stdio: 'inherit', env });

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code, signal) => (signal ? process.kill(process.pid, signal) : process.exit(code ?? 0)));
