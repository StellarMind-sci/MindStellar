export const natureAssets = [
  'chestnut', 'ash', 'post', 'ring', 'hanger', 'sprig',
  'rose-bud', 'rose-flower', 'jasmine-bud', 'jasmine-flower',
  'bell-bud', 'bell-flower', 'dawn', 'sunset', 'night',
  'focus-board', 'birch-board', 'climber', 'field-note'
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
  [25,68.8,9.7,'jasmine'],[73,87.6,38.5,'rose'],[118,87.6,70,'bell'],
  [166,61.1,94.5,'jasmine'],[213,24.7,89,'rose'],[258,8.8,58.8,'bell'],
  [301,14,28.4,'jasmine'],[340,34.3,6.8,'rose']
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
  svg.innerHTML='<defs>'+relief('fine',.65)+relief('deep',2.3)+'</defs>';
  document.body.append(svg);
  return svg;
}

export function startNatureEnvironment(root, background) {
  const woodcuts = mountWoodcuts();
  const dial = document.querySelector('[data-countdown-progress]');
  const arc = dial?.querySelector('[data-countdown-arc]');
  const ring = document.createElement('div');
  ring.className = 'nature-growth';
  ring.setAttribute('aria-hidden','true');
  const flowers = blossoms.map(([angle,x,y,species]) => {
    const node = document.createElement('i');
    node.style.cssText = 'left:'+x+'%;top:'+y+'%;--bud:var(--nature-'+species+'-bud);--flower:var(--nature-'+species+'-flower);--tilt:'+Math.round(15*Math.sin(angle))+'deg';
    ring.append(node);
    return node;
  });
  function grow() {
    const offset = parseFloat(arc?.style.strokeDashoffset) || 0;
    const elapsed = clamp((dial?.dataset.timerMode === 'free' ? 100-offset : offset)/100);
    ring.style.setProperty('--sweep', elapsed*360+'deg');
    flowers.forEach((flower,i) => {
      const growth = (elapsed*360-blossoms[i][0])/12;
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
    observer.disconnect();ring.remove();woodcuts.remove();clearTimeout(wake);
    document.removeEventListener('visibilitychange',refreshLight);window.removeEventListener('pageshow',refreshLight);
    root.style.removeProperty('--wood-shade');
    for (const prop of ['--sky-base','--sky-overlay','--sky-base-opacity','--sky-overlay-opacity']) background.style.removeProperty(prop);
  };
}
