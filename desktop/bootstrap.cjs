// Release Electron's startup loop before the asynchronous main module awaits app readiness.
import('./main.mjs').catch(()=>{console.error('mindstellar_desktop_startup_failed');require('electron').app.exit(1);});
