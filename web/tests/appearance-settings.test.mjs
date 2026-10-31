import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../modules/appearance-settings.mjs';
const storage=(initial)=>{const map=new Map(Object.entries(initial||{}));return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};};
test('legacy preferences migrate to two schemes and pixel sizes',()=>{const p=m.normalizeAppearance({accent:'blue',fontSize:'larger'});assert.equal(p.fontSize,18);assert.equal(p.mode,'system');assert.equal(p.theme.light.accent,'#78B6E8');assert.ok(p.theme.dark.background);});
test('sizes are integer pixels clamped to 10–30 and themes preserve size',()=>{const p=m.createAppearancePreferences(storage());p.update({fontSize:40});assert.equal(p.get().fontSize,30);p.update({theme:m.THEME_PRESETS[1]});assert.equal(p.get().fontSize,30);p.update({fontSize:9});assert.equal(p.get().fontSize,10);});
test('theme exports contain both schemes but no learning data or font binaries',()=>{const p=m.normalizeAppearance();const raw=m.exportTheme({...p.theme,font:{kind:'local',name:'User font',id:'abc',data:'secret'},tasks:['private']});const theme=m.importTheme(raw);assert.ok(theme.light&&theme.dark);assert.equal(theme.font.kind,'system');assert.doesNotMatch(raw,/secret|private|tasks/);});
test('malformed import cannot replace saved state and persistence errors rollback',()=>{const s=storage();const p=m.createAppearancePreferences(s);const saved=p.get();for(const raw of ['{}','null','[]','{"version":2,"theme":{"light":{"background":"url(x)"}}}'])assert.throws(()=>m.importTheme(raw));assert.deepEqual(p.get(),saved);s.setItem=()=>{throw Error('quota');};assert.throws(()=>p.update({fontSize:24}),/quota/);assert.deepEqual(p.get(),saved);});
test('all arbitrary backgrounds and accents derive readable foreground tokens',()=>{for(const background of ['#FFFFFF','#000000','#888888','#FF0000']){const t=m.themeTokens({background,accent:'#808080'});assert.ok(m.contrast(t['--text'],background)>=4.5);assert.ok(m.contrast(t['--on-accent'],'#808080')>=4.5);}});
test('local font files require supported magic and a bounded size',()=>{assert.equal(m.validateFontBytes(new Uint8Array([119,79,70,50,0,0,0,0]).buffer,'x.woff2'),'woff2');assert.throws(()=>m.validateFontBytes(new Uint8Array([60,115,118,103]).buffer,'x.ttf'));});

test('external storage refresh updates preferences without writing over another tab',()=>{const s=storage();const p=m.createAppearancePreferences(s);s.setItem(m.APPEARANCE_STORAGE_KEY,JSON.stringify({...p.get(),fontSize:22}));p.reload();assert.equal(p.get().fontSize,22);});

test('middle gray foregrounds and all derived surfaces meet normal text contrast',()=>{
 const backgrounds=['#797979','#777777','#757575',...m.THEME_PRESETS.flatMap(t=>[t.light.background,t.dark.background])];
 for(let r=0;r<=255;r+=51)for(let g=0;g<=255;g+=51)for(let b=0;b<=255;b+=51)backgrounds.push('#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join(''));
 for(const background of backgrounds)for(const accent of ['#777777','#797979','#000000','#FFFFFF','#FF0000','#00FF00','#0000FF']){
  const t=m.themeTokens({background,accent});
  assert.equal(t['--bg'],background);assert.equal(t['--accent'],accent);
  for(const surface of ['--bg','--bg-card','--bg-soft','--surface-hover','--accent-soft'])for(const foreground of ['--text','--text-muted','--accent-ink']){
   const ratio=m.contrast(t[foreground],t[surface]);
   assert.ok(ratio>=4.5,`${background}/${accent}: ${foreground} on ${surface} = ${ratio}`);
  }
  assert.ok(m.contrast(t['--on-accent'],accent)>=4.5,`button foreground on ${accent}`);
 }
});
