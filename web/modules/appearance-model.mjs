export const BASE_APPEARANCE_STYLES=[{id:'modern',name:'现代简约风'},{id:'default',name:'原版风格'}];
export const APPEARANCE_STORAGE_KEY='mindstellar.appearance.v1';
const clone=v=>JSON.parse(JSON.stringify(v));
const hex=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v);
export const THEME_PRESETS=[
 {id:'modern',name:'现代简约风',light:{background:'#FAFAF9',accent:'#343638'},dark:{background:'#18191B',accent:'#D8DADD'},font:{kind:'sans'}},
 {id:'leaf',name:'青苔与暖纸',light:{background:'#F7F6EF',accent:'#4F775A'},dark:{background:'#19221E',accent:'#9BC6A0'},font:{kind:'serif'}},
 {id:'sky',name:'晴空',light:{background:'#F5F9FF',accent:'#78B6E8'},dark:{background:'#151E2B',accent:'#78B6E8'},font:{kind:'sans'}},
 {id:'ink',name:'墨与纸',light:{background:'#FAF8F3',accent:'#AA8AC8'},dark:{background:'#24212B',accent:'#BDA2DC'},font:{kind:'serif'}},
 {id:'clay',name:'陶土晨光',light:{background:'#FBF3EC',accent:'#A96542'},dark:{background:'#2A201D',accent:'#E2AE8B'},font:{kind:'serif'}},
 {id:'tidal',name:'潮汐蓝',light:{background:'#EEF5F6',accent:'#376C80'},dark:{background:'#15262E',accent:'#97CDDB'},font:{kind:'serif'}},
 {id:'rose',name:'雾粉玫瑰',light:{background:'#FBF3F5',accent:'#A75675'},dark:{background:'#291E28',accent:'#DEABC4'},font:{kind:'serif'}}
];
function cleanTheme(v,strict=false){
 if(!v||!['light','dark'].every(k=>hex(v[k]?.background)&&hex(v[k]?.accent))){if(strict)throw Error('主题格式无效');return clone(THEME_PRESETS[0]);}
 const font=['system','sans','serif'].includes(v.font?.kind)?{kind:v.font.kind}:v.font?.kind==='local'&&typeof v.font.id==='string'&&/^[\w-]{1,100}$/.test(v.font.id)?{kind:'local',id:v.font.id,name:String(v.font.name||'本地字体').slice(0,80)}:{kind:'serif'};
 return {id:typeof v.id==='string'?v.id.slice(0,100):'custom',name:String(v.name||'自定义主题').slice(0,80),light:{background:v.light.background.toUpperCase(),accent:v.light.accent.toUpperCase()},dark:{background:v.dark.background.toUpperCase(),accent:v.dark.accent.toUpperCase()},font};
}
export function normalizeAppearance(v){
 v=v&&typeof v==='object'&&!Array.isArray(v)?v:{};
 const theme=cleanTheme(v.theme||(['green','blue','violet'].includes(v.accent)?THEME_PRESETS.find(t=>t.id==='leaf'):undefined));
 if(!v.theme&&['blue','violet'].includes(v.accent)){theme.light.accent=v.accent==='blue'?'#78B6E8':'#B39ADB';theme.dark.accent=theme.light.accent;}
 const n=({standard:14,large:16,larger:18})[v.fontSize]??Number(v.fontSize??14);
 const eyeCareStrength=Number.isFinite(Number(v.eyeCareStrength))?Math.max(0,Math.min(100,Math.round(Number(v.eyeCareStrength)))):50;
 return {version:4,style:BASE_APPEARANCE_STYLES.some(s=>s.id===v.style)?v.style:(v.theme||v.accent?'default':'modern'),mode:['system','light','dark'].includes(v.mode)?v.mode:'system',fontSize:Number.isFinite(n)?Math.max(10,Math.min(30,Math.round(n))):14,theme,highContrast:v.highContrast===true,eyeCare:v.highContrast!==true&&v.eyeCare===true,eyeCareStrength,motion:v.motion!==false&&v.motion!=='reduced',customThemes:Array.isArray(v.customThemes)?v.customThemes.slice(0,50).flatMap(t=>{try{return [cleanTheme(t,true)];}catch{return [];}}):[]};
}
export function createAppearancePreferences(storage){
 let current;try{current=normalizeAppearance(JSON.parse(storage.getItem(APPEARANCE_STORAGE_KEY)));}catch{current=normalizeAppearance();}
 return {get:()=>clone(current),reload(){current=normalizeAppearance(JSON.parse(storage.getItem(APPEARANCE_STORAGE_KEY)));return clone(current);},update(patch){const next=normalizeAppearance({...current,...patch});storage.setItem(APPEARANCE_STORAGE_KEY,JSON.stringify(next));current=next;return clone(current);},reset(){return this.update(normalizeAppearance());}};
}
export function importTheme(raw){if(typeof raw!=='string'||raw.length>100000)throw Error('主题文件过大');const v=JSON.parse(raw);if(v?.format!=='mindstellar-theme'||v.version!==1)throw Error('不支持的主题文件');return cleanTheme(v.theme,true);}
export function exportTheme(theme){const t=cleanTheme(theme,true);if(t.font.kind==='local')t.font={kind:'system'};return JSON.stringify({format:'mindstellar-theme',version:1,theme:t},null,2);}
const rgb=h=>h.slice(1).match(/../g).map(n=>parseInt(n,16));
const color=a=>'#'+a.map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join('').toUpperCase();
export const mix=(a,b,t)=>color(rgb(a).map((n,i)=>n*(1-t)+rgb(b)[i]*t));
const luminance=h=>rgb(h).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
export const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
const readable=b=>contrast('#FFFFFF',b)>contrast('#000000',b)?'#FFFFFF':'#000000';
function fitContrast(candidate,target,backgrounds){
 // Check the rounded output colors, including every surface that carries text.
 for(let step=0;step<=100;step++){
  const result=mix(candidate,target,step/100);
  if(backgrounds.every(background=>contrast(result,background)>=4.5))return result;
 }
 return target;
}
export function themeTokens({background,accent},{highContrast=false,eyeCare=false,eyeCareStrength=50,style}={}){
 if(highContrast){const dark=luminance(background)<.35;background=dark?'#101310':'#FFFFFF';accent=dark?'#C8F5BE':'#194D2B';}
 else if(eyeCare){const strength=Math.max(0,Math.min(100,Number(eyeCareStrength)||0))/100,dark=luminance(background)<.35;background=mix(background,dark?'#272A1F':'#F2E9C9',.72*strength);accent=mix(accent,dark?'#BACB9B':'#53683D',.32*strength);}
 const modern=style==='modern'&&!highContrast,dark=readable(background)==='#FFFFFF';
 const text=modern?fitContrast(dark?'#EBECED':'#252729',dark?'#FFFFFF':'#000000',[background]):readable(background),opposite=dark?'#000000':'#FFFFFF';
 const surface=candidate=>fitContrast(candidate,opposite,[text]);
 const card=surface(modern&&!dark&&!eyeCare?mix(background,'#FFFFFF',.98):mix(background,text,modern?.045:.035)),bgSoft=surface(mix(background,text,.06)),hover=surface(mix(background,text,.09)),soft=surface(mix(background,accent,.12));
 const surfaces=[background,card,bgSoft,hover,soft];
 const muted=fitContrast(mix(background,text,.72),text,surfaces),ink=fitContrast(accent,text,surfaces);
 return {'--bg':background,'--bg-card':card,'--bg-soft':bgSoft,'--surface-hover':hover,'--text':text,'--text-muted':muted,'--border':mix(background,text,modern?.12:.22),'--accent':accent,'--accent-ink':ink,'--accent-soft':soft,'--on-accent':readable(accent),'--shadow-color':dark?'#00000055':'#00000012'};
}
export function validateFontBytes(buffer,name){if(buffer.byteLength>25*1024*1024||buffer.byteLength<8)throw Error('字体文件无效或超过 25 MB');const b=new Uint8Array(buffer);const magic=String.fromCharCode(...b.slice(0,4));const type=magic==='wOF2'?'woff2':magic==='OTTO'?'otf':b[0]===0&&b[1]===1&&b[2]===0&&b[3]===0?'ttf':null;if(!type||!new RegExp('\\.'+type+'$','i').test(name))throw Error('请选择有效的 TTF、OTF 或 WOFF2 字体');return type;}
export function hsvToHex(h,s,v){const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return color([f(5),f(3),f(1)].map(n=>n*255));}
export function hexToHsv(hex){const [r,g,b]=rgb(hex).map(n=>n/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;return {h:d?((max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60):0,s:max?d/max:0,v:max};}

