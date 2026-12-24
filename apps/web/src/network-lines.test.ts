import { expect, it } from 'vitest';
import { readNetworkLines, writeNetworkLines } from './network-lines.ts';

it('reads one address per line, typed or pasted from a table, and writes it back', () => {
  const text =
    'data; 192.0.2.10; a.example.com, b.example.com; 443\n\nControl\t192.0.2.20\tc.example.com\t443，1883\tMQTT';
  const { lines, bad } = readNetworkLines(text);
  expect(bad).toEqual([]);
  expect(lines).toEqual([
    { purpose: 'data', ip: '192.0.2.10', hosts: ['a.example.com', 'b.example.com'], ports: [443] },
    { purpose: 'control', ip: '192.0.2.20', hosts: ['c.example.com'], ports: [443, 1883], note: 'MQTT' },
  ]);
  expect(readNetworkLines(writeNetworkLines(lines)).lines).toEqual(lines);
});

it('names the lines it cannot read', () => {
  expect(
    readNetworkLines('video; 192.0.2.1; a.example.com; 443\ndata; 192.0.2.1; a.example.com; x').bad,
  ).toEqual([1, 2]);
});
