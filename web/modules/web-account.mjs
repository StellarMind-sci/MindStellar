import {ACCOUNT_CURRENT,ACCOUNT_LAST} from './account-session-store.mjs';
import {isPackagedWorkspace} from './browser-release.mjs';
import {packagedAccount} from './packaged-account.mjs';
import {createClient} from '@supabase/supabase-js';
import {supportsWebAccount,validAccountConfig} from './web-account-domain.mjs';
import {createAccountManager} from './account-manager.mjs';
import {createAccountView} from './account-view.mjs';
import {accountPluginLibrary} from './account-plugin-library.mjs';
import {createCommunityPlugins} from './community-plugins.mjs';
export function initializeWebAccount(options={}){
 if(isPackagedWorkspace())return packagedAccount();
 const enabled=supportsWebAccount(),config=options.config||window.MindStellarAccountConfig;
 if(enabled&&!options.manager&&localStorage.getItem(ACCOUNT_LAST)!==null)
  sessionStorage.setItem(ACCOUNT_CURRENT,localStorage.getItem(ACCOUNT_LAST));
 const manager=enabled?(options.manager||(validAccountConfig(config)?createAccountManager({createClient,config,storage:localStorage,tabStorage:sessionStorage,events:window}):null)):null;
 const view=manager?createAccountView({manager,config,workspace:options.workspace,exportBackup:options.exportBackup}):null;
 const releaseLibrary=accountPluginLibrary.bind(manager);
 document.querySelector('[data-settings-section=account]')?.toggleAttribute('hidden',!enabled);
 const query=new URL(location.href).searchParams,returning=query.get('ms_account')==='github'||query.get('account')==='1';
 manager?.start().then(()=>{if(returning&&!document.querySelector('.onboarding[open]'))(options.workspace||window.__mindstellarExperienceApi?.workspace)?.settings?.('account');});
 return {enabled,studyExchange:(owner,rows,seen)=>manager.studyExchange(owner,rows,seen),communityPlugins:manager?.communityPlugins||createCommunityPlugins(),render(host=document.querySelector('[data-account-panel]')){if(!host)return;if(view)view.render(host);else host.textContent=enabled?'账号服务尚未开放，请稍后再试。':'';},getState:()=>manager?.getState()||{status:'signed-out',user:null,accounts:[],busy:false,message:'',flow:null,deletion:null},subscribe:fn=>manager?.subscribe(fn)||(()=>{}),dispose(){releaseLibrary();view?.dispose();manager?.dispose();}};
}

