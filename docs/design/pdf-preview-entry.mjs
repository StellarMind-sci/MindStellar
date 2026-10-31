import * as pdfjs from '../../web/node_modules/pdfjs-dist/build/pdf.mjs';
import { WorkerMessageHandler } from '../../web/node_modules/pdfjs-dist/build/pdf.worker.mjs';
globalThis.pdfjsWorker={WorkerMessageHandler};
window.reviewPdf=pdfjs;
