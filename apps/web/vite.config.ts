// Vite dev/preview server. /api is proxied to the API (OCS_API_URL), so the browser sees one origin —
// cookies stay SameSite=Strict and passkeys bind to this host.
// Sub-path deployment: build with OCS_WEB_BASE=/ocs/ to serve the app under a prefix (default: the root).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const api = process.env.OCS_API_URL ?? 'http://localhost:3000';
const rawBase = process.env.OCS_WEB_BASE ?? '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
// The browser calls <base>api, <base>mcp and <base>/.well-known (see src/base-path.ts), so proxy those paths.
const proxy = Object.fromEntries(
  ['api', 'mcp', '.well-known'].map((prefix) => [`${base}${prefix}`, api] as const),
);

export default defineConfig({
  base,
  plugins: [react()],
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
