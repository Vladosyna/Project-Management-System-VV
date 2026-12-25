import { describe, expect, it } from 'vitest';
import { redirectTarget } from '../oauth-redirect.ts';

describe('redirectTarget (security review, 25 Dec)', () => {
  it('treats loopback and app schemes as an app on the person’s computer', () => {
    expect(redirectTarget('http://127.0.0.1:33418/callback')).toEqual({ kind: 'local', host: '' });
    expect(redirectTarget('http://localhost:6274/oauth/callback')).toEqual({ kind: 'local', host: '' });
    expect(redirectTarget('cursor://anysphere.cursor-mcp/oauth/callback')).toEqual({
      kind: 'local',
      host: '',
    });
  });

  it('names a known AI service', () => {
    expect(redirectTarget('https://claude.ai/api/mcp/auth_callback')).toEqual({
      kind: 'known',
      host: 'claude.ai',
    });
    expect(redirectTarget('https://chatgpt.com/connector_platform_oauth_redirect')).toEqual({
      kind: 'known',
      host: 'chatgpt.com',
    });
  });

  it('flags any other site, even one that only looks like a known one', () => {
    expect(redirectTarget('https://claude.ai.attacker.example/cb')).toEqual({
      kind: 'unknown',
      host: 'claude.ai.attacker.example',
    });
    expect(redirectTarget('https://notclaude.ai/cb')).toEqual({ kind: 'unknown', host: 'notclaude.ai' });
  });

  it('has nothing to show without a redirect address', () => {
    expect(redirectTarget(null)).toBeNull();
  });
});
