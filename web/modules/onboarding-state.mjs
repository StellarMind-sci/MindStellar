export const ONBOARDING_KEY='mindstellar.onboarding.v1';
export const ONBOARDING_STEPS=['welcome','account','plugins','theme'];
export function createOnboardingProgress(storage,{fresh=false}={}){
 let state;
 const initial=()=>({version:1,status:fresh?'in-progress':'existing',step:'welcome'});
 function read(){try{const value=JSON.parse(storage.getItem(ONBOARDING_KEY));if(value?.version>1)return {version:value.version,status:'existing',step:'welcome'};if(value?.version===1&&['in-progress','completed','dismissed','existing'].includes(value.status))return {...value,step:ONBOARDING_STEPS.includes(value.step)?value.step:'welcome'};}catch{}return initial();}
 state=read();
 function write(patch){state={...state,...patch,version:1};try{storage.setItem(ONBOARDING_KEY,JSON.stringify(state));return true;}catch{return false;}}
 return {get:()=>({...state}),shouldOpen:()=>state.status==='in-progress',reload(){state=read();return this.get();},begin:()=>write({status:'in-progress',step:'welcome'}),move:step=>ONBOARDING_STEPS.includes(step)?write({status:'in-progress',step}):false,finish:()=>write({status:'completed'}),dismiss:()=>write({status:'dismissed'})};
}
