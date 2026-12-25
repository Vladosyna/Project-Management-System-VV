// Runs in a thread of its own (document-text.ts), so that a PDF made to keep the reader busy or to fill the memory can be
// stopped. Text only: no pictures are decoded and nothing in the file is run or fetched.
import { parentPort, workerData } from 'node:worker_threads';
import { extractText, getDocumentProxy } from 'unpdf';

const { file, pages } = workerData as { file: Uint8Array; pages: number };
const pdf = await getDocumentProxy(file, { maxImageSize: 1 });
const { text } = await extractText(pdf, { pages: Array.from({ length: pages }, (_, n) => n + 1) });
parentPort?.postMessage(text.join('\n\n').slice(0, 200_000));
