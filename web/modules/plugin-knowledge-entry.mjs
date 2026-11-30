import {createKnowledgePluginRuntime} from './knowledge-plugin-runtime.mjs';
export function activate(api,{package:pkg}){return createKnowledgePluginRuntime(api,pkg);}
