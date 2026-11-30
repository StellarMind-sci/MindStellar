export const BROWSER_VERSION = '2.4.1';
export const BROWSER_EXTENSION_ORIGIN = 'chrome-extension://bbigkcighbgfalmlffmkojlncoachiip';
export function isPackagedWorkspace(win=globalThis.window){
 return win?.location?.origin===BROWSER_EXTENSION_ORIGIN&&win.location.pathname.startsWith('/workspace/');
}
export const BROWSER_PACKAGE = `downloads/mindstellar-browser-${BROWSER_VERSION}.zip`;
