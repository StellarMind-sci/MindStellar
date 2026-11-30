import './knowledge-formats-runtime-entry.mjs';
import './knowledge-document-runtime-entry.mjs';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.mjs';
import './knowledge-workspace.mjs';
globalThis.pdfjsLib=pdfjs;globalThis.pdfjsWorker={WorkerMessageHandler};
