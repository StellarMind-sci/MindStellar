// Original painted landscapes are included in the offline theme package.
export const ILLUSTRATION_ASSETS=[
 {id:'alpine',file:'alpine-dawn-v1.webp'},
 {id:'forest',file:'forest-river-v1.webp'},
];
export const CARD_ILLUSTRATIONS=['var(--te-art-alpine)','var(--te-art-forest)','var(--te-art-alpine)'];
export function illustrationAssetStyles(files={},baseURI){
 return ':root{'+ILLUSTRATION_ASSETS.map(({id,file})=>{
  const key='assets/illustrations/'+file,packed=files[key];
  const source=typeof packed==='string'&&/^data:image\/webp;base64,[A-Za-z\d+/=]+$/.test(packed)?packed:new URL(key,baseURI).href;
  return '--te-art-'+id+':url("'+source.replace(/["\\\n\r]/g,encodeURIComponent)+'")';
 }).join(';')+'}';
}
