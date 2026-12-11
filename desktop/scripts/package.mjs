import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compileFlowMonitor} from '../../web/server/flow-monitor.mjs';
import {packager} from '@electron/packager';
import {createPackageStage,removePackageStage} from './package-stage.mjs';
const desktop=path.resolve(fileURLToPath(new URL('../',import.meta.url))),root=path.dirname(desktop);
const output=process.env.MINDSTELLAR_PACKAGE_OUTPUT_DIR?path.resolve(process.env.MINDSTELLAR_PACKAGE_OUTPUT_DIR):path.join(desktop,'dist/personal');
const {stage,metadata,report}=await createPackageStage(root);
try{
 const outputs=await packager({dir:stage,out:output,name:'MindStellar',extraResource:[await compileFlowMonitor()],platform:'win32',arch:'x64',electronVersion:metadata.devDependencies.electron,...(process.env.MINDSTELLAR_ELECTRON_ZIP_DIR?{electronZipDir:path.resolve(process.env.MINDSTELLAR_ELECTRON_ZIP_DIR)}:{}),asar:{unpackDir:'web/browser-extension'},overwrite:false,prune:false,win32metadata:{CompanyName:'MindStellar',FileDescription:'知星 MindStellar',ProductName:'知星 MindStellar'}});
 await mkdir(path.join(root,'tmp'),{recursive:true});await writeFile(path.join(root,'tmp/desktop-package-report.json'),JSON.stringify({...report,outputs},null,2));
 console.log(JSON.stringify({outputs,...report}));
}finally{await removePackageStage(stage);}
