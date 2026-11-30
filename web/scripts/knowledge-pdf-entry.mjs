import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.mjs';

globalThis.pdfjsWorker = {WorkerMessageHandler};
window.reviewPdf = pdfjs;
