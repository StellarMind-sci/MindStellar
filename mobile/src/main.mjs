import html2canvas from 'html2canvas';
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { startNativeStorage } from './native-bridge.mjs';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {App} from '@capacitor/app';
import {createNativeAdvisorBridge} from './ai-advisor-native.mjs';
import {installTimetableFileIntake} from './timetable-file-intake.mjs';

if(Capacitor.isNativePlatform()){
 window.__mindstellarSchoolBrowser=registerPlugin('MindStellarAcademicBrowser');
 installTimetableFileIntake({plugin:registerPlugin('MindStellarTimetableFiles')});
 const notifications=registerPlugin('MindStellarDeviceNotifications');
 window.__mindstellarPermissions={platform:'android',status:()=>notifications.status(),open:()=>notifications.open(),micStatus:()=>notifications.micStatus(),microphoneSettings:()=>notifications.appSettings(),show:input=>notifications.show(input),request:()=>window.__mindstellarAdvisorNative.request({action:'requestNotificationPermission',payload:{}})};
 const bars=registerPlugin('SystemBars');
 const syncBars=()=>bars.setStyle({style:document.documentElement.dataset.appearanceScheme==='dark'?'DARK':'LIGHT'}).catch(()=>{});
 new MutationObserver(syncBars).observe(document.documentElement,{attributes:true,attributeFilter:['data-appearance-scheme']});
 void App.addListener('resume',syncBars);void syncBars();
 window.__mindstellarAdvisorNative=createNativeAdvisorBridge();
 window.dispatchEvent(new Event('mindstellar-native-advisor-ready'));
}

window.html2canvas = html2canvas;
window.pdfjsLib = pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
window.MindStellarNativeModuleReady = startNativeStorage;
if (typeof window.__mindstellarNativeBridgeResolve === 'function') {
  window.__mindstellarNativeBridgeResolve({ start: startNativeStorage });
}

async function waitForPageBridge() {
  if (window.__mindstellarPageBridge) return window.__mindstellarPageBridge;
  return new Promise(resolve => {
    const timer = setInterval(() => {
      if (window.__mindstellarPageBridge) {
        clearInterval(timer);
        resolve(window.__mindstellarPageBridge);
      }
    }, 10);
  });
}

async function bootstrapNativeStorage() {
  const page = await waitForPageBridge();
  try {
    const storage = await startNativeStorage({
      defaults: page.getDefaults(),
      legacyState: page.getState(),
      legacyVoiceEnabled: page.getVoiceEnabled(),
      legacyPrimaryAbsent: page.wasDirectoryPrimaryAbsentAtStartup?.() === true,
      onError: error => console.error('MindStellar 本地存储错误', error),
    });
    window.__mindstellarNativeStorage = storage;
    window.__mindstellarNativeStorageReady = storage;
    if (storage.mode === 'sqlite') {
      page.attachNativeStorage(storage);
    }
  } catch (error) {
    console.error('MindStellar SQLite 启动失败，保留网页本地回退数据', error);
  }
}

window.__mindstellarNativeStorageBootstrap = bootstrapNativeStorage();
