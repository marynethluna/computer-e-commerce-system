/**
 * Dev-tool-only workaround for Windows:
 *   Error: error:1C8000BA:Provider routines::entropy source strength too weak
 *   (ERR_OSSL_ENTROPY_SOURCE_STRENGTH_TOO_WEAK) at runtime.getRandomData (esbuild/wasm_exec.js)
 *
 * On some Windows setups a freshly started Node process cannot seed OpenSSL's random generator.
 * esbuild's WebAssembly build asks for random bytes the moment it starts (Go runtime hash seeds),
 * so Vite dies while loading its config.
 *
 * This file is preloaded ONLY into the Vite/esbuild processes (via NODE_OPTIONS in scripts/vite.cjs).
 * It keeps the real crypto.getRandomValues() and only when that throws an OpenSSL entropy error does it
 * fill the buffer with Math.random(). Those bytes seed bundler hash tables – nothing security-related.
 * The Express server (sessions, bcrypt) never loads this file.
 */
'use strict';
const nodeCrypto = require('node:crypto');

const isEntropyError = (e) =>
  e && (e.code === 'ERR_OSSL_ENTROPY_SOURCE_STRENGTH_TOO_WEAK' || /entropy|drbg/i.test(String(e.message)));

function fillWeak(arr) {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (Math.random() * 256) | 0;
  return arr;
}

let warned = false;
function wrap(original, self) {
  if (typeof original !== 'function' || original.__randomFallback) return original;
  const wrapped = function getRandomValues(arr) {
    try {
      return original.call(self ?? this, arr);
    } catch (e) {
      if (!isEntropyError(e)) throw e;
      if (!warned && process.env.RANDOM_FALLBACK_DEBUG) {
        warned = true;
        console.warn('[random-fallback] OpenSSL entropy unavailable – using Math.random for build-tool seeds');
      }
      return fillWeak(arr);
    }
  };
  wrapped.__randomFallback = true;
  return wrapped;
}

const web = globalThis.crypto || nodeCrypto.webcrypto;
if (web) {
  try {
    web.getRandomValues = wrap(web.getRandomValues, web);
  } catch {
    /* read-only in some runtimes – ignore */
  }
}
try {
  nodeCrypto.getRandomValues = wrap(nodeCrypto.getRandomValues, web);
} catch {
  /* ignore */
}
