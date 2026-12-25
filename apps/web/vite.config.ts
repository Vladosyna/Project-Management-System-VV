// Vite dev/preview server. /api is proxied to the API (OCS_API_URL), so the browser sees one origin —
// cookies stay SameSite=Strict and passkeys bind to this host.
// Sub-path deployment: build with OCS_WEB_BASE=/ocs/ to serve the app under a prefix (default: the root).
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const api = process.env.OCS_API_URL ?? 'http://localhost:3000';
const rawBase = process.env.OCS_WEB_BASE ?? '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
// The browser calls <base>api, <base>mcp and <base>/.well-known (see src/base-path.ts), so proxy those paths.
const proxy = Object.fromEntries(
  ['api', 'mcp', '.well-known'].map((prefix) => [`${base}${prefix}`, api] as const),
);

// Security review (25 Dec): the built page runs and calls only what comes from our own address, so text that slipped in
// as code would not run. Not in development, where Vite puts its own script into the page. Styles: React sets them inline.
const policy = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');
const contentSecurityPolicy: Plugin = {
  name: 'ocs-content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  base,
  plugins: [react(), contentSecurityPolicy],
  server: {
    port: Number(process.env.PORT ?? '5173'),
    strictPort: true,
    proxy,
  },
  preview: {
    port: Number(process.env.PORT ?? '5173'),
    strictPort: true,
    proxy,
  },
});
