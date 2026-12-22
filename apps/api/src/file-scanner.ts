// 03-engineering-rules §7: files from outside are scanned for viruses before they are kept. ClamAV's daemon runs next to
// OCS, so no file leaves the deployment; the bytes go over its INSTREAM command. No answer or an unknown one counts as
// "not clean": the file is refused, never let through.
import { connect } from 'node:net';

export interface FileScanner {
  /** True only when the scanner said the file is clean. Throws when it cannot be asked. */
  isClean(data: Uint8Array): Promise<boolean>;
}

const TIMEOUT_MS = 60_000;
const CHUNK = 64 * 1024;

export function clamavScanner(host: string, port: number): FileScanner {
  return {
    isClean: (data) =>
      new Promise((resolve, reject) => {
        const socket = connect({ host, port });
        let reply = '';
        socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('the virus scanner did not answer')));
        socket.on('error', reject);
        socket.on('data', (d) => {
          reply += d.toString('latin1');
        });
        socket.on('close', () => {
          if (reply.startsWith('stream: OK')) resolve(true);
          else if (reply.includes(' FOUND')) resolve(false);
          else reject(new Error('the virus scanner gave no verdict'));
        });
        socket.write('zINSTREAM\0');
        for (let at = 0; at < data.byteLength; at += CHUNK) {
          const part = data.subarray(at, at + CHUNK);
          const size = Buffer.alloc(4);
          size.writeUInt32BE(part.byteLength);
          socket.write(size);
          socket.write(part);
        }
        socket.write(Buffer.alloc(4));
      }),
  };
}
