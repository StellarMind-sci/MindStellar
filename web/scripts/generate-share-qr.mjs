// Regenerate the offline, fixed application QR; no third-party QR service.
import qrcode from 'qrcode-generator';
import {writeFile} from 'node:fs/promises';
import {APP_SHARE_URL} from '../modules/share-service.mjs';
const qr=qrcode(0,'M');qr.addData(APP_SHARE_URL);qr.make();
await writeFile(new URL('../modules/share-qr.mjs',import.meta.url),'// Fixed application QR generated locally by qrcode-generator 1.4.4 (MIT).\nexport function appQrSvg(){return '+JSON.stringify(qr.createSvgTag({cellSize:6,margin:24,scalable:true}))+';}\n');
