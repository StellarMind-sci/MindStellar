import {initializeAdvisorRuntime} from './ai-advisor-runtime.mjs';
export function activate(api){return initializeAdvisorRuntime({...api,confirmPluginUninstall:async()=>true});}
