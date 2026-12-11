import {build,Platform,Arch} from 'electron-builder';
import {access,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {extractFile} from '@electron/asar';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPackageStage,removePackageStage} from './package-stage.mjs';
import {compileFlowMonitor} from '../../web/server/flow-monitor.mjs';

const desktop=fileURLToPath(new URL('../',import.meta.url)),root=path.dirname(path.resolve(desktop));
const {stage,metadata,report}=await createPackageStage(root);
const output=process.env.MINDSTELLAR_PACKAGE_OUTPUT_DIR?path.resolve(process.env.MINDSTELLAR_PACKAGE_OUTPUT_DIR):path.join(desktop,'dist','windows-'+metadata.version);
try{
 const artifacts=await build({projectDir:stage,targets:Platform.WINDOWS.createTarget(['nsis','zip'],Arch.x64),publish:'never',config:{
  appId:'com.mindstellar.desktop',productName:'MindStellar',
  electronVersion:metadata.devDependencies.electron,electronDist:path.join(desktop,'node_modules/electron/dist'),
  directories:{output,buildResources:path.join(desktop,'assets')},
  npmRebuild:false,asar:true,asarUnpack:['web/browser-extension/**/*'],files:['**/*'],forceCodeSigning:false,
  extraResources:[{from:await compileFlowMonitor(),to:'MindStellar-flow.exe'}],
  afterPack:async context=>{
   const resources=path.join(context.appOutDir,'resources'),archive=path.join(resources,'app.asar');
   // A developer machine can resolve missing dependencies from an ancestor folder.
   // Verify the archive itself before producing any distributable.
   const dependency=JSON.parse(extractFile(archive,path.join('node_modules','jose','package.json')).toString());
   if(dependency.version!==metadata.dependencies.jose)throw new Error('Packaged runtime dependency mismatch');
   const browser=path.join(resources,'app.asar.unpacked','web','browser-extension');
   await Promise.all([access(path.join(resources,'MindStellar-flow.exe')),access(path.join(browser,'desktop-academic.html')),
    access(path.join(browser,'workspace','index.html'))]);
   const manifest=JSON.parse(await readFile(path.join(browser,'manifest.json'),'utf8'));
   const zip=extractFile(archive,path.join('web','downloads','mindstellar-browser-'+manifest.version+'.zip'));
   if(createHash('sha256').update(zip).digest('hex')!==report.browserExtension.sha256)throw new Error('Packaged browser ZIP mismatch');
  },
  win:{icon:path.join(desktop,'assets/mindstellar.ico'),artifactName:'MindStellar-${version}-windows-${arch}.${ext}'},
  nsis:{oneClick:false,perMachine:false,allowElevation:false,allowToChangeInstallationDirectory:true,
   deleteAppDataOnUninstall:false,runAfterFinish:false,createDesktopShortcut:true,createStartMenuShortcut:true,
   shortcutName:'知星 MindStellar',uninstallDisplayName:'知星 MindStellar',
   artifactName:'MindStellar-${version}-windows-${arch}-setup.${ext}',installerLanguages:['zh_CN','en_US']}
 }});
 const distributables=artifacts.filter(file=>/\.(exe|zip)$/.test(file));
 const checksums=[];
 for(const file of distributables)checksums.push(createHash('sha256').update(await readFile(file)).digest('hex')+'  '+path.basename(file));
 await mkdir(output,{recursive:true});
 await writeFile(path.join(output,'SHA256SUMS.txt'),checksums.join('\n')+'\n');
 await writeFile(path.join(output,'release.json'),JSON.stringify({version:metadata.version,platform:'win32',arch:'x64',minimumOS:'Windows 10',signed:false,artifacts:distributables.map(file=>path.basename(file)),...report},null,2));
 await writeFile(path.join(output,'使用说明.txt'),'知星 MindStellar '+metadata.version+'\n\n支持 Windows 10/11 64 位。\n安装版：运行 setup.exe，可选择安装位置；开始菜单和桌面均有入口。\n免安装版：完整解压 ZIP，运行 MindStellar.exe，不要只移动 exe。\n数据保存在当前 Windows 用户的应用数据目录，卸载保留数据。\n登录同一知星账号后可同步支持的学习记录和官方插件状态。完整资料可在设置的数据管理中导出、导入。\n更新前建议导出备份，再关闭程序并安装新版。本版不自动下载或安装更新。\n本版尚未代码签名；发布来源和文件完整性可通过 SHA256SUMS.txt 核验。\n');
 console.log(JSON.stringify({output,artifacts:distributables}));
}finally{await removePackageStage(stage);}
