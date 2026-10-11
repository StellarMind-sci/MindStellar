import html2canvas from 'html2canvas';
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { startNativeStorage } from './native-bridge.mjs';
import {Capacitor} from '@capacitor/core';
import {createNativeAdvisorBridge} from './ai-advisor-native.mjs';

if(Capacitor.isNativePlatform()){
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
