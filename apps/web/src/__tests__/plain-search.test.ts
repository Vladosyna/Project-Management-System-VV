import { describe, expect, it } from 'vitest';
import { parsePlainSearch, stringifyPlainSearch } from '../plain-search.ts';

describe('plain search params (signed OAuth query survives the router)', () => {
  it('keeps a signed OAuth query exactly as sent, repeated keys included', () => {
    const signed =
      '?client_id=abc&scope=openid+profile&exp=1796663559&ba_param=ba_iat&ba_param=client_id&sig=hOI2ZB%3D';
    expect(stringifyPlainSearch(parsePlainSearch(signed))).toBe(signed);
  });

  it('an empty query stays empty', () => {
    expect(stringifyPlainSearch(parsePlainSearch(''))).toBe('');
  });
});
