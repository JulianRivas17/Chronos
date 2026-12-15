import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

/**
 * Adds a Content-Security-Policy to the built page: scripts only from the app (plus the
 * hashed inline theme script), network only to Supabase. Build only: the dev server needs
 * inline scripts for hot reload.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml(html) {
      const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`
      )
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${inlineScripts.join(' ')}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
        "base-uri 'none'",
        "object-src 'none'"
      ].join('; ')
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend'
        }
      ]
    }
  }
}

export default defineConfig({
  main: {
    build: { lib: { entry: resolve('electron/main.ts') } }
  },
  preload: {
    build: {
      lib: { entry: resolve('electron/preload.ts') },
      // Sandboxed preloads must be CommonJS.
      rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } }
    }
  },
  renderer: {
    // The same index.html and src/ as the web build.
    root: '.',
    build: { rolldownOptions: { input: resolve('index.html') } },
    plugins: [react(), contentSecurityPolicy()]
  }
})
