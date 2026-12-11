export const natureAssets = [
  'chestnut', 'ash', 'post', 'ring', 'hanger', 'sprig',
  'rose-bud', 'rose-flower', 'jasmine-bud', 'jasmine-flower',
  'bell-bud', 'bell-flower', 'dawn', 'sunset', 'night',
  'focus-board', 'birch-board', 'field-note'
];

export function natureAssetStyles(files = {}, baseURI) {
  const properties = natureAssets.map(name => {
    const path = 'assets/nature/' + name + '.webp';
    const url = /^data:image\/webp;base64,[A-Za-z\d+/=]+$/.test(files[path])
      ? files[path] : new URL(path, baseURI).href;
    return '--nature-' + name + ':url("' + url + '")';
  });
  return ':root{' + properties.join(';') + '}';
}

// Each keyframe describes local civil time. Hold midday/night scenes between transitions.
const lightKeys = [[0,'night'],[5,'night'],[6,'dawn'],[7,'dawn'],[8,'day'],
  [16.5,'day'],[18,'sunset'],[18.75,'sunset'],[20,'night'],[24,'night']];
const shade = {day:0,dawn:.09,sunset:.15,night:.38};
export function landscapeLight(date) {
  const hour = date.getHours() + date.getMinutes()/60;
  const index = lightKeys.findIndex(([key]) => key > hour);
  const [start, from] = lightKeys[index-1], [end, to] = lightKeys[index];
  const mix = (hour-start)/(end-start);
  return {from,to,mix,shade:shade[from]*(1-mix)+shade[to]*mix};
}

// Attachment points on the actual curved stem, measured on its alpha silhouette.
const blossoms = [
  [5,54,4.2,'bell'],[16,62.4,6.7,'rose'],[26,69.3,10.5,'jasmine'],
  [43,78.6,19.3,'bell'],[58,88.2,26.2,'jasmine'],[65,85.3,33.5,'jasmine'],
  [77,90.9,40.6,'rose'],[92,91,51.4,'bell'],[103,89.9,59.2,'rose'],
  [119,88.5,71.3,'bell'],[131,80.9,76.9,'jasmine'],[148,74.9,89.9,'rose'],
  [159,65.8,91.1,'bell'],[170,58.2,96.3,'jasmine'],[185,45.9,96.8,'jasmine'],
  [199,35,93.5,'bell'],[213,24.4,89.4,'rose'],[220,23,82.2,'jasmine'],
  [236,14.4,74,'bell'],[249,9.9,65.4,'rose'],[260,8.6,57.3,'bell'],
  [277,6.3,44.6,'jasmine'],[288,10.1,37,'rose'],[302,14.4,27.7,'jasmine'],
  [314,19.8,20.8,'bell'],[329,27.3,12.3,'jasmine'],[341,35,6.5,'rose'],[350,42,4.7,'bell']
];
const clamp = value => Math.max(0, Math.min(1, value));

// Offset the glyph silhouette inward to model the two faces of a cut.
// Use separate depths so small Chinese counters remain open at UI sizes.
function mountWoodcuts() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','0');
  svg.setAttribute('height','0');
  svg.setAttribute('aria-hidden','true');
  svg.style.position='absolute';
  const relief = (name, depth) => `<filter id="nature-cut-${name}" x="-10%" y="-12%" width="120%" height="130%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="${depth*.32}" result="edge"/>
    <feOffset in="edge" dx="${depth*.7}" dy="${depth}" result="down"/>
    <feOffset in="edge" dx="${-depth*.7}" dy="${-depth}" result="up"/>
    <feComposite in="SourceAlpha" in2="down" operator="out" result="nearWall"/>
    <feComposite in="SourceAlpha" in2="up" operator="out" result="farWall"/>
    <feComposite in="down" in2="SourceAlpha" operator="out" result="lip"/>
    <feFlood flood-color="#301a0b" flood-opacity=".88"/><feComposite in2="nearWall" operator="in" result="shade"/>
    <feFlood flood-color="#edc88c" flood-opacity=".9"/><feComposite in2="farWall" operator="in" result="cut"/>
    <feFlood flood-color="#ffe0a7" flood-opacity=".65"/><feComposite in2="lip" operator="in" result="rim"/>
    <feMerge><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/><feMergeNode in="shade"/><feMergeNode in="cut"/></feMerge>
  </filter>`;
  // Only key neutral matte near the transparent silhouette. The opaque wood and printed labels stay intact.
  const edgeMatte = `<filter id="nature-board-edge" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="erode" radius="22" result="inside"/>
    <feComposite in="SourceAlpha" in2="inside" operator="out" result="rim"/>
    <feColorMatrix in="SourceGraphic" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0" result="red"/>
    <feColorMatrix in="SourceGraphic" values="0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 1 0" result="green"/>
    <feColorMatrix in="SourceGraphic" values="0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 1 0" result="blue"/>
    <feBlend in="red" in2="green" mode="darken"/><feBlend in2="blue" mode="darken"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  5 0 0 0 -2" result="light"/>
    <feColorMatrix in="SourceGraphic" type="saturate" values="5"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1.5 0 -.15"/>
    <feComposite in2="light" operator="in"/><feComposite in2="rim" operator="in"/>
    <feMorphology operator="dilate" radius=".7"/><feComposite in="SourceGraphic" operator="out"/>
  </filter>`;
  svg.innerHTML='<defs>'+edgeMatte+relief('fine',.65)+relief('deep',2.3)+'</defs>';
  document.body.append(svg);
  return svg;
}

export function startNatureEnvironment(root, background) {
  const woodcuts = mountWoodcuts();
  // The bundled notebook has its own same-origin document and stylesheet.
  const frame=document.getElementById('knowledge-workspace-frame');
  let notebookStyle;
  function dressNotebook(){
    const doc=frame?.contentDocument;
    if(!frame?.hasAttribute('srcdoc')||!doc?.head||!doc.querySelector('.app'))return;
    notebookStyle?.remove();
    notebookStyle=doc.createElement('style');
    notebookStyle.textContent=`
      :root,body{--bg:#e5d6b7!important;--surface:#f4e7cc!important;--paper:#fff7e6!important;--side:#ecdebd!important;--text:#34291b!important;--muted:#62523e!important;--line:#b6a383!important;--accent:#3f6039!important;--hover:#dfd4b7!important;--soft:#dae2c6!important}
      .app{background:linear-gradient(#efe1bfd4,#e5d7b9c9),url("assets/nature/ash.webp") center/cover}
      .sidebar,.document-bar,.editing-bar{background:linear-gradient(#f5e9cfe8,#eadac0eb),url("assets/nature/field-note.webp") center/cover;color:var(--text)}
      .reading-space,.composer,dialog{background:var(--paper)!important;color:var(--text)}
      .main{border-color:var(--line);box-shadow:0 3px 8px #38241429}
    `;
    doc.head.append(notebookStyle);
  }
  frame?.addEventListener('load',dressNotebook);
  dressNotebook();
  const dial = document.querySelector('[data-countdown-progress]');
  const arc = dial?.querySelector('[data-countdown-arc]');
  const ring = document.createElement('div');
  ring.className = 'nature-growth';
  ring.setAttribute('aria-hidden','true');
  const flowers = blossoms.map(([angle,x,y,species]) => {
    const node = document.createElement('i');
    node.style.cssText = 'left:'+x+'%;top:'+y+'%;--bud:var(--nature-'+species+'-bud);--flower:var(--nature-'+species+'-flower);--tilt:'+Math.round(15*Math.sin(angle))+'deg';
    const size=species==='rose'?12:8+(angle%4);
    node.style.width=size+'%';node.style.height=size+'%';
    ring.append(node);
    return node;
  });
  function grow() {
    const offset = parseFloat(arc?.style.strokeDashoffset) || 0;
    const elapsed = clamp((dial?.dataset.timerMode === 'free' ? 100-offset : offset)/100);
    ring.style.setProperty('--sweep', elapsed*360+'deg');
    flowers.forEach((flower,i) => {
      const growth = (elapsed*360-blossoms[i][0])/7;
      flower.style.opacity = String(clamp(growth*3));
      flower.style.setProperty('--open',clamp(growth-.25));
    });
  }
  const observer = new MutationObserver(grow);
  if (arc) {
    dial.prepend(ring);
    observer.observe(arc,{attributes:true,attributeFilter:['style']});
    observer.observe(dial,{attributes:true,attributeFilter:['data-timer-mode']});
    grow();
  }
  let wake;
  function refreshLight() {
    clearTimeout(wake);
    const now = new Date(), {from,to,mix,shade} = landscapeLight(now);
    root.style.setProperty('--wood-shade',shade);
    const image = name => name === 'day' ? 'none' : 'var(--nature-'+name+')';
    background.style.setProperty('--sky-base',image(from));
    background.style.setProperty('--sky-overlay',image(to));
    background.style.setProperty('--sky-base-opacity',to==='day'?1-mix:1);
    background.style.setProperty('--sky-overlay-opacity',mix);
    if (!document.hidden) wake = setTimeout(refreshLight,60000-now.getSeconds()*1000-now.getMilliseconds());
  }
  document.addEventListener('visibilitychange',refreshLight);
  window.addEventListener('pageshow',refreshLight);
  refreshLight();
  return () => {
    frame?.removeEventListener('load',dressNotebook);notebookStyle?.remove();
    observer.disconnect();ring.remove();woodcuts.remove();clearTimeout(wake);
    document.removeEventListener('visibilitychange',refreshLight);window.removeEventListener('pageshow',refreshLight);
    root.style.removeProperty('--wood-shade');
    for (const prop of ['--sky-base','--sky-overlay','--sky-base-opacity','--sky-overlay-opacity']) background.style.removeProperty(prop);
  };
}
