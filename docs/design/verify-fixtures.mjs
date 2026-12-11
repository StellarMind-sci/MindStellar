import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {PDFDocument,StandardFonts}=require('../../web/node_modules/pdf-lib');
const pdf=await PDFDocument.create();const font=await pdf.embedFont(StandardFonts.Helvetica);
for(let i=1;i<=3;i++){const page=pdf.addPage([480,640]);page.drawText('MindStellar reader verification',{x:40,y:570,font,size:21});page.drawText('Actual PDF page '+i,{x:40,y:520,font,size:18});page.drawText('Distinct content '+['Alpha','Beta','Gamma'][i-1],{x:40,y:470,font,size:16});}
await writeFile(new URL('./fixtures/reader-three-pages.pdf',import.meta.url),await pdf.save());
await writeFile(new URL('./fixtures/reader-note.md',import.meta.url),'# Verification note\n\n## First section\nAlpha\n\n## Second section\nBeta');
const rate=8000,frames=8000,b=Buffer.alloc(44+frames*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(frames*2,40);for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(800*Math.sin(i*2*Math.PI*440/rate)),44+i*2);await writeFile(new URL('./fixtures/reader-audio.wav',import.meta.url),b);
