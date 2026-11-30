import {initializeAdvisorRuntime} from './ai-advisor-runtime.mjs';
export function activate(api,{host}={}){return initializeAdvisorRuntime({...api,importGeneratedPlugin:host?.importGeneratedPlugin,confirmPluginUninstall:async()=>true});}
