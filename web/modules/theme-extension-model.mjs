export const THEME_EXTENSION_STORAGE_KEY='mindstellar.theme-extension.v1';
const clone=value=>structuredClone(value);
const clamp=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
const hex=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
export const THEME_STYLES=[
 {id:'inherit',name:'跟随基础风格',geometry:{radius:12,border:1,shadow:.15}},
 {id:'default',name:'原版风格',geometry:{radius:16,border:1,shadow:.35}},
 {id:'soft',name:'新拟物',geometry:{radius:20,border:1,shadow:.55}},
 {id:'editorial',name:'杂志编辑风',geometry:{radius:4,border:1,shadow:0}},
 {id:'brutalist',name:'新粗野主义',geometry:{radius:4,border:2,shadow:.65}},
 {id:'nature',name:'自然风',geometry:{radius:20,border:1,shadow:.35}}
];
export const THEME_PALETTES=[
 {id:'forest',name:'林间',light:{background:'#F3F5EA',accent:'#4B7345'},dark:{background:'#16231B',accent:'#A3C797'}},
 {id:'sakura',name:'樱雪',light:{background:'#FBF3F3',accent:'#A95676'},dark:{background:'#261D29',accent:'#E7ABC4'}},
 {id:'lake',name:'山湖',light:{background:'#F0F6F8',accent:'#39728C'},dark:{background:'#16242E',accent:'#9ACCDC'}},
 {id:'paper',name:'书页',light:{background:'#F7F2E8',accent:'#906544'},dark:{background:'#29231D',accent:'#D9B18E'}}
];
export const THEME_SCENES=[{id:'auto',name:'随风格'},{id:'none',name:'无背景'},{id:'meadow',name:'草甸晨光',file:'meadow-v1.webp'},{id:'forest',name:'林间日光',file:'forest.png'},{id:'sakura',name:'雪山樱花',file:'sakura.png'},{id:'lake',name:'山湖倒影',file:'lake.png'}];
export function normalizeThemeExtension(input={}){
 const value=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const font=['inherit','system','sans','serif'].includes(value.font?.kind)?{kind:value.font.kind}:value.font?.kind==='local'&&/^[\w-]{1,100}$/.test(value.font.id||'')?{kind:'local',id:value.font.id,name:String(value.font.name||'本地字体').slice(0,80)}:{kind:'inherit'};
 const palette=['custom','inherit'].includes(value.palette)||THEME_PALETTES.some(item=>item.id===value.palette)?value.palette:'inherit',fallback=THEME_PALETTES.find(item=>item.id===palette)||THEME_PALETTES[0];
 const colors=Object.fromEntries(['light','dark'].map(mode=>[mode,Object.fromEntries(['background','accent'].map(key=>[key,hex(value.colors?.[mode]?.[key])?value.colors[mode][key].toUpperCase():fallback[mode][key]]))]));
 const background=value.background||{},assetId=/^[\w-]{1,100}$/.test(background.assetId||'')?background.assetId:'';
 const meadow=value.style==='nature'&&['auto','meadow',undefined].includes(background.source);
 const legacyExposure=meadow&&!background.exposureAdjusted&&Number(background.opacity)===.18&&Number(background.mask)===.08;
 const mutedDefault=background.source&&background.source!=='auto'&&!meadow;
 return {version:1,style:THEME_STYLES.some(item=>item.id===value.style)?value.style:'inherit',palette,colors,font,fontSize:value.fontSize==='inherit'||value.fontSize===undefined?'inherit':Math.round(clamp(value.fontSize,10,30,14)),background:{source:background.source==='custom'&&assetId?'custom':THEME_SCENES.some(item=>item.id===background.source)?background.source:'auto',assetId,exposureAdjusted:background.exposureAdjusted===true,opacity:legacyExposure?1:clamp(background.opacity,0,1,mutedDefault?.18:1),blur:clamp(background.blur,0,16,0),positionX:clamp(background.positionX,0,100,50),positionY:clamp(background.positionY,0,100,50),mask:legacyExposure?0:clamp(background.mask,0,.8,mutedDefault?.08:0),motion:background.motion===true,paused:background.paused===true,speed:clamp(background.speed,20,180,80)},geometry:{radius:clamp(value.geometry?.radius,0,28,['inherit','modern',undefined].includes(value.style)?12:16),spacing:clamp(value.geometry?.spacing,.85,1.2,1),border:clamp(value.geometry?.border,0,4,1),shadow:clamp(value.geometry?.shadow,0,1,.35),panelOpacity:clamp(value.geometry?.panelOpacity,.75,1,1),motionIntensity:clamp(value.geometry?.motionIntensity,0,1,.5)}};
}
export function createThemeExtensionPreferences(storage){
 const read=()=>{try{return normalizeThemeExtension(JSON.parse(storage.getItem(THEME_EXTENSION_STORAGE_KEY)));}catch{return normalizeThemeExtension();}};
 let saved=read(),draft=clone(saved),revision=storage.getItem(THEME_EXTENSION_STORAGE_KEY)||null;
 return {get:()=>clone(saved),current:()=>clone(draft),preview(patch){draft=normalizeThemeExtension({...draft,...patch});return clone(draft);},cancel(){draft=clone(saved);return clone(draft);},reload(){saved=read();draft=clone(saved);revision=storage.getItem(THEME_EXTENSION_STORAGE_KEY)||null;return clone(saved);},save(){if((storage.getItem(THEME_EXTENSION_STORAGE_KEY)||null)!==revision)throw Error('外观已在另一窗口更新，请重新打开编辑器。');const serialized=JSON.stringify(draft);storage.setItem(THEME_EXTENSION_STORAGE_KEY,serialized);revision=serialized;saved=clone(draft);return clone(saved);}};
}
export function composeAppearance(base,extension){
 const value=clone(base);if(!extension)return value;
 const theme=normalizeThemeExtension(extension);value.style=theme.style==='inherit'?base.style:theme.style;value.theme={...value.theme,light:clone(theme.palette==='inherit'?value.theme.light:theme.colors.light),dark:clone(theme.palette==='inherit'?value.theme.dark:theme.colors.dark),font:theme.font.kind==='inherit'?value.theme.font:clone(theme.font)};if(theme.fontSize!=='inherit')value.fontSize=theme.fontSize;
 return value;
}
export function validateThemeAsset(file){
 if(!file||file.size<=0||file.size>50*1024*1024)throw Error('背景文件需小于 50 MB。');
 const types={'image/png':['image',false],'image/jpeg':['image',false],'image/webp':['image',true],'image/gif':['image',true],'video/mp4':['video',true],'video/webm':['video',true]};
 if(!types[file.type])throw Error('请选择 PNG、JPG、WebP、GIF、MP4 或 WebM 文件。');
 const [kind,animated]=types[file.type];return {kind,animated};
}

// Automatic scenery belongs to its style; explicit media and no-background choices remain unchanged.
export function resolveThemeBackground(theme){return theme.background.source==='auto'?(theme.style==='nature'?'meadow':'none'):theme.background.source;}
