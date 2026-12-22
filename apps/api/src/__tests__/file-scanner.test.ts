// 03 §7: only a clear "OK" from the scanner lets a file through. A small server speaks ClamAV's INSTREAM.
import { createServer, type AddressInfo, type Server } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { clamavScanner } from '../file-scanner.ts';

let server: Server | undefined;
afterEach(() => {
  server?.close();
});

/** Answers once the closing empty chunk arrived; returns what it received. */
async function scanner(answer: string) {
  let received = Buffer.alloc(0);
  const running = createServer((socket) => {
    socket.on('data', (d) => {
      received = Buffer.concat([received, d]);
      if (received.subarray(-4).equals(Buffer.alloc(4))) socket.end(answer);
    });
  });
  server = running;
  await new Promise<void>((done) => running.listen(0, '127.0.0.1', done));
  const { port } = running.address() as AddressInfo;
  return { scan: clamavScanner('127.0.0.1', port), received: () => received };
}

it('sends the whole file in chunks and trusts an OK', async () => {
  const { scan, received } = await scanner('stream: OK\0');
  const file = new Uint8Array(100_000).fill(7);
  expect(await scan.isClean(file)).toBe(true);
  // The command, two chunks with their size, and the closing empty one.
  expect(received().byteLength).toBe('zINSTREAM\0'.length + 4 + 65_536 + 4 + 34_464 + 4);
});

it('a found virus is not clean; no verdict and no scanner are errors', async () => {
  expect(await (await scanner('stream: Eicar-Test-Signature FOUND\0')).scan.isClean(new Uint8Array(3))).toBe(
    false,
  );
  const odd = await scanner('INSTREAM size limit exceeded. ERROR\0');
  await expect(odd.scan.isClean(new Uint8Array(3))).rejects.toThrow('no verdict');
  await expect(clamavScanner('127.0.0.1', 1).isClean(new Uint8Array(3))).rejects.toThrow();
});
