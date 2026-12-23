// Sub-path deployment (/ocs): API paths get the mount prefix once; everything else, and the root deployment, is
// unchanged. The auth client's basePath goes through the same helper, or sign-in and 2FA hit the host's root.
import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async (base: string) => {
  vi.resetModules();
  vi.stubEnv('BASE_URL', base);
  return import('../base-path.ts');
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('base path', () => {
  it('prefixes API, MCP and discovery paths under /ocs, once', async () => {
    const { withBase } = await load('/ocs/');
    expect(withBase('/api/auth')).toBe('/ocs/api/auth');
    expect(withBase('/api/sites/1?x=1')).toBe('/ocs/api/sites/1?x=1');
    expect(withBase('/mcp')).toBe('/ocs/mcp');
    expect(withBase('/.well-known/oauth-authorization-server')).toBe(
      '/ocs/.well-known/oauth-authorization-server',
    );
    expect(withBase('/ocs/api/auth')).toBe('/ocs/api/auth');
    expect(withBase('/assets/index.js')).toBe('/assets/index.js');
    expect(withBase('/apis')).toBe('/apis');
  });

  it('gives a page its address under the base; withBase is for the API only', async () => {
    const under = await load('/ocs/');
    expect(under.pageHref('/cases?case=1')).toBe('/ocs/cases?case=1');
    expect(under.withBase('/sites/1/forms')).toBe('/sites/1/forms');
    expect((await load('/')).pageHref('/cases')).toBe('/cases');
  });

  it('leaves every path unchanged at the root', async () => {
    const { withBase } = await load('/');
    expect(withBase('/api/auth')).toBe('/api/auth');
  });
});
