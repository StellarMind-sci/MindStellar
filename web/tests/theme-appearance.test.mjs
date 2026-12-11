import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAppearance,themeTokens,contrast,THEME_PRESETS} from '../modules/appearance-model.mjs';
import {THEME_STYLES,normalizeThemeExtension,createThemeExtensionPreferences,composeAppearance,THEME_EXTENSION_STORAGE_KEY,validateThemeAsset} from '../modules/theme-extension-model.mjs';

const storage=()=>{const map=new Map();return {getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};};
test('nature restores the old muted meadow default while respecting manual exposure and other scenes',()=>{
 for(const [source,adjusted,opacity] of [['auto',false,1],['meadow',false,1],['meadow',true,.18],['forest',false,.18],['none',false,.18]]){
  const theme=normalizeThemeExtension({style:'nature',background:{source,opacity:.18,mask:.08,exposureAdjusted:adjusted}});
  assert.equal(theme.background.source,source);
  assert.equal(theme.background.opacity,opacity);
  assert.deepEqual(normalizeThemeExtension(theme),theme);
 }
});
test('new base preferences use modern sans and preserve existing themes and fonts',()=>{
 assert.equal(normalizeAppearance().theme.id,'modern');
 assert.equal(normalizeAppearance().style,'modern');
 assert.equal(normalizeAppearance({theme:THEME_PRESETS[1]}).style,'default');
 assert.equal(normalizeAppearance().theme.font.kind,'sans');
 for(const theme of THEME_PRESETS.slice(1))assert.deepEqual(normalizeAppearance({theme}).theme,theme);
 assert.equal(normalizeAppearance({accent:'green'}).theme.id,'leaf');
 const existing=normalizeAppearance();existing.theme.font={kind:'sans'};
 assert.equal(normalizeAppearance(existing).theme.font.kind,'sans');
 delete existing.theme.font;assert.equal(normalizeAppearance(existing).theme.font.kind,'serif');assert.ok(THEME_PRESETS.length>=6);
 assert.equal(normalizeAppearance({highContrast:true,eyeCare:true}).eyeCare,false);
});
test('modern theme has neutral readable light and dark surfaces',()=>{
 const appearance=normalizeAppearance();
 for(const mode of ['light','dark']){
  const tokens=themeTokens(appearance.theme[mode],appearance);
  for(const bg of ['--bg','--bg-card','--bg-soft','--surface-hover','--accent-soft'])for(const fg of ['--text','--text-muted','--accent-ink'])assert.ok(contrast(tokens[fg],tokens[bg])>=4.5);
 }
 assert.equal(themeTokens(appearance.theme.light,appearance)['--bg-card'],'#FFFFFF');
});
test('legacy extension modern style inherits the base without changing other preferences',()=>{
 const base=normalizeAppearance({style:'modern',theme:THEME_PRESETS.find(t=>t.id==='rose')});
 assert.equal(base.style,'modern');
 assert.equal(composeAppearance(base,normalizeThemeExtension()).style,'modern');
 assert.equal(composeAppearance(base,normalizeThemeExtension({style:'default'})).style,'default');
 const prior={style:'modern',palette:'lake',background:{source:'forest',opacity:.31},geometry:{radius:19}};
 const migrated=normalizeThemeExtension(prior);
 assert.equal(migrated.style,'inherit');
 assert.equal(composeAppearance({...base,style:'default'},migrated).style,'default');
 assert.equal(migrated.palette,'lake');
 assert.equal(migrated.background.source,'forest');
 assert.equal(migrated.background.opacity,.31);
 assert.equal(migrated.geometry.radius,19);
 const prefs=createThemeExtensionPreferences(storage());assert.equal(prefs.get().style,'inherit');
});
test('eye-care intensity changes the applied palette and is preserved by normalization',()=>{
 const base=normalizeAppearance({eyeCare:true,eyeCareStrength:85});assert.equal(base.eyeCareStrength,85);
 assert.notEqual(themeTokens(base.theme.light,{eyeCare:true,eyeCareStrength:10})['--bg'],themeTokens(base.theme.light,{eyeCare:true,eyeCareStrength:90})['--bg']);
});
test('extension keeps inherited and explicit style, color, font, and asset choices',()=>{
 assert.deepEqual(THEME_STYLES.map(s=>s.id),['inherit','default','soft','editorial','brutalist','nature']);
 const v=normalizeThemeExtension({style:'editorial',palette:'lake',font:{kind:'sans'},background:{source:'forest',motion:true},geometry:{radius:14}});
 assert.equal(v.palette,'lake');assert.equal(v.style,'editorial');assert.equal(v.font.kind,'sans');assert.equal(v.background.source,'forest');assert.equal(v.background.motion,true);assert.equal(v.geometry.radius,14);
 assert.equal(normalizeThemeExtension().background.motion,false);
});
test('all fine appearance controls normalize, compose, and persist without altering base choices',()=>{
 const prefs=createThemeExtensionPreferences(storage()),base=normalizeAppearance(),value={fontSize:22,geometry:{border:3,panelOpacity:.8,motionIntensity:.75},background:{positionX:20,positionY:80,mask:.6,paused:true}};
 prefs.preview(value);prefs.save();const current=prefs.get();assert.equal(current.fontSize,22);assert.equal(current.geometry.border,3);assert.equal(current.geometry.panelOpacity,.8);assert.equal(current.geometry.motionIntensity,.75);assert.equal(current.background.positionX,20);assert.equal(current.background.positionY,80);assert.equal(current.background.mask,.6);assert.equal(current.background.paused,true);assert.equal(composeAppearance(base,current).fontSize,22);assert.equal(base.fontSize,14);
});
test('extension preview never persists, cancellation restores saved settings, and failed writes retain saved state',()=>{
 const s=storage(),p=createThemeExtensionPreferences(s),saved=p.get();
 p.preview({style:'nature'});assert.equal(p.current().style,'nature');assert.equal(s.getItem(THEME_EXTENSION_STORAGE_KEY),undefined);
 p.cancel();assert.deepEqual(p.current(),saved);
 p.preview({style:'editorial'});p.save();assert.equal(JSON.parse(s.getItem(THEME_EXTENSION_STORAGE_KEY)).style,'editorial');
 s.setItem=()=>{throw Error('quota');};p.preview({style:'soft'});assert.throws(()=>p.save(),/quota/);assert.equal(p.get().style,'editorial');
});
test('base contrast preference takes priority over extension colors and never changes underlying base preferences',()=>{
 const base=normalizeAppearance({highContrast:true}),copy=structuredClone(base),extension=normalizeThemeExtension({palette:'lake',font:{kind:'sans'}});
 const combined=composeAppearance(base,extension);assert.deepEqual(base,copy);assert.equal(combined.highContrast,true);
 for(const mode of ['light','dark']){const tokens=themeTokens(combined.theme[mode],{highContrast:true});for(const bg of ['--bg','--bg-card','--bg-soft','--surface-hover','--accent-soft'])assert.ok(contrast(tokens['--text'],tokens[bg])>=7);}
});
test('theme assets only admit bounded supported image and video formats',()=>{
 assert.equal(validateThemeAsset({size:1024,type:'image/png'}).kind,'image');
 assert.equal(validateThemeAsset({size:1024,type:'video/webm'}).kind,'video');
 assert.equal(validateThemeAsset({size:1024,type:'image/gif'}).animated,true);
 assert.throws(()=>validateThemeAsset({size:1024,type:'image/svg+xml'}),/PNG/);
 assert.throws(()=>validateThemeAsset({size:100*1024*1024,type:'video/mp4'}),/50 MB/);
});
test('stale theme editors do not overwrite a newer window, and cancellation can reload it',()=>{
 const s=storage(),first=createThemeExtensionPreferences(s),second=createThemeExtensionPreferences(s);
 first.preview({style:'editorial'});second.preview({style:'nature'});second.save();
 assert.throws(()=>first.save(),/另一窗口/);first.reload();assert.equal(first.current().style,'nature');
 first.preview({style:'soft'});first.save();assert.equal(JSON.parse(s.getItem(THEME_EXTENSION_STORAGE_KEY)).style,'soft');
});

test('retired illustration keeps its saved palette, font size and explicit background',()=>{
 const old={style:'illustration',palette:'lake',fontSize:19,background:{source:'sakura',opacity:.63}};
 const saved=normalizeThemeExtension(old);
 assert.equal(saved.style,'inherit');
 assert.equal(saved.palette,'lake');
 assert.equal(saved.fontSize,19);
 assert.equal(saved.background.source,'sakura');
 assert.equal(saved.background.opacity,.63);
});
