import { describe, expect, it } from 'vitest';
import { PlatformError, type DevicePlatform } from '../client.ts';
import { fakeDevicePlatform, sampleWorld, type FakePlatformWorld } from '../fake.ts';
import { combinePlatforms } from '../many.ts';

function worldB(): FakePlatformWorld {
  return {
    malls: [{ plazaUnid: 'mall-b', plazaName: 'Mall B', cityName: 'Lisbon' }],
    areas: { 'mall-b': [{ plazaUnid: 'store-b1', plazaName: 'Store B1', cityName: 'Lisbon' }] },
    gates: {
      'store-b1': [
        { plazaUnid: 'store-b1', gateUnid: 'gate-9', gateName: 'Gate 9', isMallGate: 0, gateStatus: 1 },
      ],
    },
    devices: {
      'mall-b': [
        {
          serialnum: 'SN-0009',
          mac: '00-10-ff-00-00-09',
          status: 1,
          localIp: '192.168.2.19',
          hardware: 'G6',
          channelList: [{ channelNo: '01', serialnum: 'SN-0009-01', site: { gateUnid: 'gate-9' } }],
        },
      ],
    },
  };
}

const down: DevicePlatform = {
  malls: () => Promise.reject(new PlatformError('/api/v2/base/plazaInfo: unreachable')),
  areas: () => Promise.reject(new PlatformError('unreachable')),
  gates: () => Promise.reject(new PlatformError('unreachable')),
  devices: () => Promise.reject(new PlatformError('unreachable')),
};

describe('combinePlatforms', () => {
  it('lists the malls of every address', async () => {
    const p = combinePlatforms([fakeDevicePlatform(sampleWorld()), fakeDevicePlatform(worldB())]);
    expect((await p.malls()).map((m) => m.plazaUnid)).toEqual(['mall-a', 'mall-b']);
  });

  it('asks the address that lists the mall, also for its stores', async () => {
    const p = combinePlatforms([fakeDevicePlatform(sampleWorld()), fakeDevicePlatform(worldB())]);
    expect((await p.devices('mall-b')).map((d) => d.serialnum)).toEqual(['SN-0009']);
    expect((await p.devices('mall-a')).map((d) => d.serialnum)).toEqual(['SN-0001', 'SN-0002']);
    expect((await p.areas('mall-b')).map((a) => a.plazaUnid)).toEqual(['store-b1']);
    expect((await p.gates('store-b1')).map((g) => g.gateUnid)).toEqual(['gate-9']);
  });

  it('one address down: the other still works, its malls are not found', async () => {
    const p = combinePlatforms([down, fakeDevicePlatform(worldB())]);
    expect((await p.malls()).map((m) => m.plazaUnid)).toEqual(['mall-b']);
    expect((await p.devices('mall-b')).length).toBe(1);
    await expect(p.devices('mall-a')).rejects.toThrow('mall not on any reachable platform address');
  });

  it('every address down: malls() fails', async () => {
    await expect(combinePlatforms([down, down]).malls()).rejects.toThrow('no platform address reachable');
  });

  it('one address: the client itself', () => {
    const only = fakeDevicePlatform(sampleWorld());
    expect(combinePlatforms([only])).toBe(only);
  });
});
