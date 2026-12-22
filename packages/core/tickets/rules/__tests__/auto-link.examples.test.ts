// D-65 (2) — examples of when a ticket is linked without a person.
import { expect, it } from 'vitest';
import { decideAutoLink, type PastLink, type Store, type TicketKeys } from '../auto-link.ts';

const keys = (accountName: string | null, storeCode: string | null, deviceSn: string | null): TicketKeys => ({
  accountName,
  storeCode,
  deviceSn,
});
const past = (linkId: string, k: TicketKeys, clientId = 'A', siteId: string | null = 'a1'): PastLink => ({
  ...k,
  linkId,
  clientId,
  countryCode: 'ES',
  siteId,
});
const store = (id: string, name: string): Store => ({
  id,
  name,
  clientId: 'A',
  countryCode: 'ES',
  projectId: `CLIENTA-ES-MAD-${id}`,
});
const history = [past('l1', keys('acc-a', 'S-1', 'SN1')), past('l2', keys('acc-a', 'S-2', null), 'A', 'a2')];
const stores = [store('a1', 'S-1'), store('a3', 'S-3'), store('a4', 'Twin'), store('a5', 'Twin')];

it.each([
  ['same device', keys(null, null, ' sn1 '), 'a1', 'device_sn', 'l1'],
  ['same store code', keys('acc-a', 's-2', null), 'a2', 'store_code', 'l2'],
  ['known account, code is one store', keys('acc-a', 'S-3', null), 'a3', 'store_match', 'l1'],
] as const)('links: %s', (_n, ticket, siteId, basis, followed) => {
  expect(decideAutoLink(ticket, history, stores).link).toMatchObject({ siteId, basis, followed });
});

it('an account that always went to one place leads there, a country included', () => {
  const country = [past('l3', keys('acc-c', null, null), 'A', null)];
  expect(decideAutoLink(keys('acc-c', null, null), country, stores).link).toMatchObject({
    siteId: null,
    countryCode: 'ES',
    basis: 'account',
  });
});

it.each([
  ['account of several stores, no code', keys('acc-a', null, null), ['A']],
  ['a new device of a known account', keys('acc-a', null, 'SN9'), ['A']],
  ['code of two stores', keys('acc-a', 'Twin', null), ['A']],
  ['device and code disagree on the store', keys('acc-a', 'S-2', 'SN1'), ['A']],
  ['unknown account, even when the code is a store', keys('acc-x', 'S-3', null), []],
  ['no identifier at all', keys(null, ' ', null), []],
] as const)('asks a person: %s', (_n, ticket, candidateClientIds) => {
  expect(decideAutoLink(ticket, history, stores)).toEqual({ link: null, candidateClientIds });
});

it('one earlier ticket that named its store says nothing about a ticket that names none', () => {
  expect(decideAutoLink(keys('acc-a', null, null), history.slice(0, 1), stores).link).toBeNull();
});

it('asks a person when history names two clients', () => {
  const two = [...history, past('l9', keys('acc-b', null, 'SN7'), 'B', 'b1')];
  expect(decideAutoLink(keys('acc-a', null, 'SN7'), two, stores)).toEqual({
    link: null,
    candidateClientIds: ['B', 'A'],
  });
});
