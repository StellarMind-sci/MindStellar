const nature = ':root[data-theme-style=nature]:not([data-appearance-contrast=high])';
const boards = ':is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.skill-detail,.km-panel)';
const clock = '#page-learning-clock';
const activeNav = '#workspace-sidebar :is(.workspace-nav-link[aria-current]:not([aria-current=false]),.settings-section-nav button.active)';
const activeMode = `${clock} :is(.pomo-mode button.active,.study-kind-tabs button[aria-pressed=true])`;
const paperSlips = `:is(${activeNav},${activeMode},${clock} :is(.task-item,.goal-item,.learning-log-row))`;
const workboards = ':is(#settings-workspace-content,.tt-planner,.rx-report,.events-shell,.reminders-center,.health-shell,.skill-workspace,#page-ai-advisor .ai-advisor-workspace)';
const paperPanels = ':is(.appearance-group,.account-view>section,.learning-heatmap,.plugin-market-card,.msdm-card,.rx-kpi,.rx-panel,.hx-card,.reminder-card,.events-add,.important-events-section,.skill-tree-card,.st-panel,.as-provider,.au-card,.settings-other-card,.ob-main,.tt-section,.tt-grid-scroll,.flow-challenge-host:not([hidden]))';
const windows = ':is(dialog:not(.duration-dialog),.modal-backdrop>.modal,.duration-dialog>.modal,.te-panel,#ai-advisor-window,.tt-menu,.appearance-popover,.reminder-dialog,.hx-dialog)';

export const natureThemeStyles = `
${nature} {
  --nature-paper:#362519; --bark-ink:#342418; --bark-muted:#594431;
  --wood-light:linear-gradient(rgb(39 26 26 / var(--wood-shade,0)),rgb(39 26 26 / var(--wood-shade,0)));
  --ash-face:linear-gradient(110deg,#fff1cfcb,#f4e4c8ad 66%,#dbb9908a),var(--nature-ash);
  --dark-face:linear-gradient(108deg,#26190e55,#281b16ab 49%,#30201750),var(--nature-chestnut);
  --wood-depth:inset 0 1px 0 #ffe8be9c,inset 0 -3px 1px #452d1d78,1px 5px 1px #48331f,3px 14px 20px #16241059;
  --note-ink:#352918;--note-stock:#dcc7a2;--note-rule:#775533;
  --paper-face:linear-gradient(rgb(86 61 37 / calc(var(--wood-shade,0)*.57)),rgb(86 61 37 / calc(var(--wood-shade,0)*.57))),var(--nature-field-note);
  --paper-lift:inset 0 1px #ebd8b6,0 1px 1px #33241752;
  --etched-light:0 -.65px .3px #39230f,0 .7px .2px #f2c99466;
  --etched-dark:0 -.55px .3px #3b281b9c,0 .85px .25px #fff2d0bd;
}
${nature} body{background-color:#e4e5cf}
${nature}[data-appearance-scheme=dark] body{background-color:#18241d}
.nature-sky{display:none}
${nature} .nature-sky,.nature-sky::before,.nature-sky::after{display:block;position:absolute;inset:0;pointer-events:none;background-size:cover;background-position:var(--te-position-x,50%) var(--te-position-y,50%)}
${nature} .nature-sky{background-image:linear-gradient(rgb(10 23 41 / calc(var(--wood-shade,0)*2)),rgb(10 23 41 / calc(var(--wood-shade,0)*2)))}
${nature} .nature-sky::before,${nature} .nature-sky::after{mask-image:linear-gradient(black 32%,#000c 55%,transparent 84%)}
${nature} .nature-sky::before{content:"";background-image:var(--sky-base);opacity:var(--sky-base-opacity)}
${nature} .nature-sky::after{content:"";background-image:var(--sky-overlay);opacity:var(--sky-overlay-opacity)}
${nature} #workspace-sidebar{
  --text:#fff7e5;--text-muted:#f0e2c7;--text-faint:#e6d5b7;--accent-ink:#ffefd1;--bg-elev:#433329;--border:#af97724d;
  color:var(--text);background:var(--wood-light),linear-gradient(90deg,#231a12a8,#37271c99),var(--nature-post) center/cover;
  border-right:4px solid #51402b;box-shadow:4px 0 13px #16221255
}
${nature} #workspace-sidebar :is(.workspace-search-button,.workspace-stat-card,.workspace-goal-atmosphere){
  color:var(--text);background:#302419b8!important;border-color:#e4c99d55!important
}
${nature} #workspace-sidebar :is(.workspace-nav-link,.settings-section-nav button){
  color:#fff0d4;background:transparent;border-radius:2px;text-shadow:var(--etched-light)
}
${nature} #workspace-sidebar .workspace-nav-link{margin-block:3px;text-align:left;min-height:49px}
${nature} #workspace-sidebar :is(.workspace-nav-link,.settings-section-nav button):hover{background:#ffe8bf1c}
${nature} ${activeNav}{
  color:var(--note-ink)!important;text-shadow:none;font-weight:650;--slip-inset:3px 6px 4px 3px
}
${nature} :is(#countdown-bar,.workspace-mobile-bar){
  --text:#342418;--text-muted:#584732;--accent-ink:#35422a;color:var(--text);
  background:linear-gradient(90deg,#f5ecd9ed,#e3d2b8e8),var(--nature-ash) center/cover;
  border-color:#8d765349
}
${nature} #countdown-bar .countdown-calendar-button{color:#352d21!important;background:#f4ebd9!important;border-color:#927f63}
${nature} ${boards}{
  position:relative;min-width:0;color:var(--bark-ink);--text:var(--bark-ink);--text-muted:var(--bark-muted);--text-faint:var(--bark-muted);
  --accent-ink:#354328;--bg-card:#f1e3c9;--bg-elev:#f5ebd9;--border:#9f8865;
  background-color:color-mix(in srgb,#d8bf98 calc(var(--te-panel-opacity,1)*100%),transparent)!important;background-image:var(--wood-light),var(--ash-face)!important;background-size:cover!important;
  border:var(--te-border,1px) solid #8b7353!important;border-radius:var(--te-radius,12px) 8px 12px 6px!important;box-shadow:var(--wood-depth)!important
}
${nature} .page.active ${boards}::before{
  content:"";position:absolute;z-index:1;pointer-events:none;top:-29px;left:8%;right:8%;height:40px;
  background:var(--nature-hanger) left top/auto 100% no-repeat,var(--nature-hanger) right top/auto 100% no-repeat
}
${nature} .page.active ${boards}::after{
  content:"";position:absolute;pointer-events:none;z-index:1;right:-4px;top:-9px;width:min(24%,108px);height:35px;
  background:var(--nature-sprig) right top/contain no-repeat
}
${nature} ${clock} .layout{
  display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.9fr);gap:46px 26px;align-items:stretch;
  padding-top:clamp(50px,9vh,108px)
}
${nature} ${clock} :is(.col-left,.col-right){display:contents}
${nature} ${clock} .card{overflow:visible}
${nature} ${clock} .layout>.col-left>.card,${nature} ${clock} .layout>.col-right>.card{
  isolation:isolate;border:var(--te-border,1px) solid transparent!important;background:transparent!important;box-shadow:none!important;
  padding:clamp(24px,2.6vw,45px)!important
}
${nature} ${clock}.active .layout .card::before{top:-45px;height:58px;left:12%;right:12%}
${nature} ${clock}.active .layout .card.pomodoro::before,
${nature} ${clock}.active .layout .card:has(#task-list)::before{top:-84px;height:112px}
${nature} ${clock}.active .layout .card::after{
  content:"";position:absolute;inset:-6px;pointer-events:none;z-index:-1;width:auto;height:auto;
  background:none;border-image:var(--nature-birch-board) 30% 22% 24% 40% fill / min(30%,160px) min(22%,140px) min(24%,130px) min(40%,250px) / 0 stretch;
  opacity:var(--te-panel-opacity,1);filter:url(#nature-board-edge) brightness(calc(1 - var(--wood-shade,0)*.65)) drop-shadow(2px 6px 4px #201b1870)
}
${nature} ${clock}.active .layout .card.pomodoro::after{border-image-source:var(--nature-focus-board)}
${nature} ${clock} .card.pomodoro{
  grid-column:1;grid-row:1/span 2;display:flex;flex-direction:column;align-items:stretch;justify-content:center;
  --text:#fff6e6;--text-muted:#eddfc7;--text-faint:#e6d5ba;--accent-ink:#f2e5c8;--border:#bca17b;
  --bg-card:#433528;--bg-elev:#49392c;color:var(--text);
  background-color:var(--nature-paper)!important;background-image:var(--wood-light),var(--dark-face)!important
}
${nature} ${clock} .card:has(#task-list){grid-column:2;grid-row:1}
${nature} ${clock} .card:has(#goal-time-val){grid-column:2;grid-row:2}
${nature} ${clock} .learning-log-card{grid-column:1/-1}
${nature} ${clock} :is(.card-title,.card-label,.goal-label,.empty-state,.goal-value,.learning-log-count){color:var(--text)!important}
${nature} :is(.card-title,.card-label,.rx-panel-head h4){text-shadow:var(--etched-dark)}
${nature} :is(.card-title>.experience-title,.card-label,.rx-panel-head h4,.workspace-nav-name),
${nature} #workspace-sidebar .workspace-nav-link:not([aria-current]):not(:hover):not(:focus-visible),
${nature} ${clock} :is(.study-kind-tabs button[aria-pressed=false],.pomo-mode button:not(.active)):not(:focus-visible){
  filter:url(#nature-cut-fine)
}
${nature} ${clock} .card-title{border-bottom:1px solid #866a4c66;padding-bottom:9px}
${nature} ${clock} .pomodoro .card-label{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;color:#fff0d4!important;background:linear-gradient(#40291be8,#392516dc),var(--nature-chestnut) center/cover;border-radius:3px;text-shadow:var(--etched-light)}
${nature} ${clock} :is(.pomo-header,.card-title){padding-left:clamp(16px,2vw,30px)}
${nature} ${clock} :is(.task-item,.goal-item,.learning-log-row,.task-add input,.task-add select){
  --text:var(--note-ink);--text-muted:#5e4c37;--text-faint:#665441;
  color:var(--note-ink)!important;background:var(--paper-face),var(--note-stock)!important;background-size:cover!important;
  border:1px solid #998466!important;border-radius:2px!important;box-shadow:var(--paper-lift)
}
${nature} ${clock} .task-item.selected{border-inline-start:3px solid var(--note-rule)!important}
${nature} ${clock} .goals-row{gap:12px}
${nature} ${clock} .goal-item{min-width:0}
${nature} ${clock} .progress-bar{height:16px;overflow:hidden;background:#b9a47d55;border-radius:4px}
${nature} ${clock} .progress-fill{height:100%;background:var(--nature-sprig) left center/auto 100% repeat-x!important;border-radius:0}
${nature} ${clock} :is(.pomo-header,.pomo-mode,.study-kind-tabs){position:relative;z-index:2}
${nature} ${clock} :is(.pomo-mode,.study-kind-tabs){display:flex;flex-wrap:wrap;gap:3px;background:linear-gradient(90deg,#37241994,#301e1580);border:0;border-bottom:1px solid #f2d9b258;border-radius:2px;padding:3px}
${nature} ${clock} :is(.pomo-mode,.study-kind-tabs) button{flex:1;min-width:0;color:#fff3dc;background:transparent;border:0;border-radius:2px!important;text-shadow:var(--etched-light)}
${nature} ${activeMode}{
  color:var(--note-ink)!important;font-weight:650;text-shadow:none;--slip-inset:2px 5px;--slip-edge:4px 10px 5px
}
/* Fix the material to the board; leave text, hit targets and focus outlines level. */
${nature} ${paperSlips}{
  isolation:isolate;position:relative;background:transparent!important;box-shadow:none!important;border-color:transparent!important
}
${nature} ${paperSlips}::before{
  content:"";position:absolute;pointer-events:none;inset:var(--slip-inset,-1px);z-index:-1;
  border-image:var(--nature-field-note) 12% 8% 16% 8% fill / var(--slip-edge,10px 18px 13px);
  filter:brightness(calc(.97 - var(--wood-shade,0)*.36)) drop-shadow(.4px 1px .65px #32211580);
  opacity:.96;transform:rotate(var(--paper-angle,-.32deg))
}
${nature} ${clock} :is(.goal-item,.task-item):nth-child(even){--paper-angle:.28deg}
${nature} ${clock} .task-item.selected{outline:1px solid var(--note-rule);outline-offset:-4px}
${nature} ${clock} .countdown-dial{position:relative;width:min(310px,89%);margin:24px auto 14px;aspect-ratio:1;background:none;box-shadow:none}
${nature} ${clock} .countdown-dial:has(.nature-growth) :is(.countdown-track,.countdown-arc){opacity:0}
${nature} .nature-growth{position:absolute;inset:0;pointer-events:none}
${nature} .nature-growth::before{content:"";position:absolute;inset:0;background:var(--nature-ring) center/100% 100% no-repeat;mask-image:conic-gradient(black 0deg var(--sweep,0deg),transparent var(--sweep,0deg) 360deg)}
${nature} .nature-growth i{position:absolute;width:14%;height:14%;transform:translate(-50%,-60%) rotate(var(--tilt));pointer-events:none}
${nature} .nature-growth i::before,${nature} .nature-growth i::after{content:"";position:absolute;inset:0;background:var(--bud) center bottom/contain no-repeat;opacity:calc(1 - var(--open,0));transform-origin:center bottom}
${nature} .nature-growth i::after{background-image:var(--flower);opacity:var(--open,0);transform:scale(calc(.48 + var(--open,0)*.52))}
${nature} ${clock} .pomo-timer{
  font:normal 500 clamp(48px,5.1vw,76px)/1.2 Georgia,var(--serif,serif)!important;
  color:#f0d5a9;letter-spacing:-.035em;font-variant-numeric:lining-nums tabular-nums;
  background-image:linear-gradient(162deg,#a97c4e65,#f6dcb4ad 46%,#d5ad7880),var(--nature-ash);
  background-size:100% 100%,210px 82px;background-clip:text;-webkit-background-clip:text;
  -webkit-text-fill-color:transparent;text-shadow:none;filter:url(#nature-cut-deep)
}
${nature} ${clock} :is(.countdown-caption,.countdown-meta,.pomo-current-task){color:#fff0d7;text-shadow:var(--etched-light)}
${nature} ${clock} :is(.pomo-controls button,.learning-log-tools button,.card-title button,.task-add button){
  color:var(--note-ink)!important;background:var(--paper-face),var(--note-stock)!important;background-size:cover!important;
  border:1px solid #b59c74!important;border-radius:2px!important;box-shadow:var(--paper-lift)
}
${nature} ${clock} .pomo-controls .btn-primary{color:#f9f3dd!important;background:linear-gradient(#35482dd9,#34452cde),var(--nature-field-note) center/cover,#43553a!important;font-weight:650}
${nature} ${clock} #pomo-stop{color:#693526!important}
${nature} ${clock} :is(.pomo-mode,.study-kind-tabs) button:disabled{opacity:.85}
${nature} ${clock} .pomo-controls{margin-top:auto}
.te-editor .te-sample.nature{background:var(--nature-ash) center/cover!important}
.te-editor .te-sample.nature::before{background:var(--nature-post) center/cover!important}
.te-editor .te-sample.nature::after{background:var(--nature-ring) center/contain no-repeat,var(--nature-chestnut) center/cover!important}
@media(forced-colors:active){
  ${nature} ${clock} .pomo-timer{background:none;filter:none;color:CanvasText;-webkit-text-fill-color:CanvasText}
  ${nature} ${paperSlips}::before{display:none}
  ${nature} :is(${activeNav},${activeMode}){outline:2px solid Highlight;outline-offset:-2px}
}
@keyframes nature-board-arrive{
  from{transform:translateY(calc(-28px * var(--te-motion-intensity,.5))) rotate(-.55deg);opacity:.35}
  72%{transform:translateY(2px) rotate(.16deg);opacity:1}
  to{transform:none;opacity:1}
}
@media(prefers-reduced-motion:no-preference){
  ${nature}:not([data-appearance-motion=reduced]) .page.active ${boards}{animation:nature-board-arrive calc(620ms * var(--te-motion-intensity,.5)) ease-out both;transform-origin:50% -18px}
  ${nature}:not([data-appearance-motion=reduced]) ${clock}.active .card:has(#task-list){animation-delay:calc(85ms * var(--te-motion-intensity,.5))}
}
@media(max-width:1080px){${nature} ${clock} .layout{gap:38px 18px;grid-template-columns:minmax(0,1.15fr) minmax(250px,.85fr)}}
@media(max-width:820px){
  ${nature} ${clock} .layout{grid-template-columns:minmax(0,1fr);padding-top:34px;gap:37px}
  ${nature} ${clock} .card.pomodoro{grid-column:1;grid-row:1}
  ${nature} ${clock} .card:has(#task-list){grid-column:1;grid-row:2}
  ${nature} ${clock} .card:has(#goal-time-val){grid-column:1;grid-row:3}
  ${nature} ${clock} .countdown-dial{width:min(254px,85%)}
}
${nature}{
  --text:#332719!important;--text-muted:#574630!important;--text-faint:#65533c!important;
  --bg:#e4dbbd!important;--bg-card:#f1e5ca!important;--bg-elev:#f7edd8!important;--bg-soft:#e8dabb!important;
  --border:#a58d6d!important;--border-strong:#7e674b!important;--accent:#43603a!important;--accent-ink:#324d2b!important;
  --accent-soft:#d9e2c5!important;--on-accent:#fff9e8!important;--soft-surface:var(--bg-card);--soft-line:var(--border);
  --sheet:linear-gradient(110deg,#fff5dfeb,#f0e0bfdb),var(--nature-field-note);
}
${nature} body.has-workspace-navigation:has(>.te-background){background:var(--bg)!important}
${nature} #workspace-sidebar.is-settings .settings-sidebar{background:transparent!important;border:0!important;padding:0!important}
${nature} #workspace-sidebar.is-settings button:not(.active){color:#fff2db!important}
${nature} #workspace-sidebar .product-settings-search{background:#32271ccc!important;border:1px solid #bd9f745e!important}
${nature} #workspace-sidebar .settings-section-nav button.active svg{color:var(--note-ink)!important}
${nature} #page-settings .settings-workspace{background:transparent!important;min-width:0}
${nature} .page.active:not(#page-learning-clock) ${workboards}{
  color:var(--bark-ink);background:linear-gradient(125deg,#f7e7cbd4,#ead4adbf),var(--nature-ash) center/cover!important;
  border:1px solid #84613c!important;border-bottom:4px solid #735232!important;border-image:none!important;
  box-shadow:inset 0 1px #fff5d799,0 5px 10px #271e1745!important;border-radius:9px 6px 10px 7px!important;
  padding:clamp(18px,2.5vw,38px)!important;min-width:0
}
${nature} .page.active .tt-planner::before{height:34px;top:-21px}
${nature} .tt-planner .timetable-v2-toolbar{background:transparent!important;border-bottom:1px solid #96744f7a;border-radius:0}
${nature} :is(.tt-planner .timetable-v2-empty,.reminders-center .reminder-empty,.tt-week-empty){
  box-sizing:border-box;width:min(100%,38rem);margin:clamp(18px,4vw,48px) auto;padding:clamp(18px,3vw,40px);
  min-height:0;color:var(--bark-ink);background:var(--sheet) center/cover!important;border-radius:3px 5px 4px 2px;box-shadow:var(--paper-lift)
}
${nature} .reminders-center :is(.reminder-tabs,.reminder-toolbar,.reminder-selection-bar){
  display:flex;align-items:center;flex-wrap:wrap;gap:7px;padding:8px 0;background:transparent!important;border-color:#9c805b
}
${nature} .reminder-tabs button{color:#42331e;background:var(--sheet) center/cover;border:1px solid #aa9070;border-radius:3px}
${nature} .reminder-tabs button[aria-selected=true]{color:#fff9e8;background:#405536}
${nature} .te-background:not([data-playing=true]){inset:0;transform:none;animation:none}

${nature} .tt-planner .timetable-v2-toolbar{padding:10px}
${nature} :is(.report-controls,.reminder-toolbar,.ai-advisor-toolbar,.tt-drawer-header,.ob-rail,.skill-toolbar){
  color:var(--bark-ink);background:var(--ash-face) center/cover!important;border-color:var(--border)!important
}
${nature} ${paperPanels}{
  background:var(--sheet) center/cover!important;color:var(--bark-ink);border:1px solid #aa9070!important;
  border-radius:5px 7px 4px 5px!important;box-shadow:0 2px 3px #39291430!important
}
${nature} .page.active ${paperPanels}::before,${nature} .page.active ${paperPanels}::after{background-image:none}
${nature} #settings-workspace-content{overflow-wrap:anywhere}
${nature} #page-settings.page.active #settings-workspace-content{
  border-image:none!important;
  background:#d6ba90 linear-gradient(105deg,#f5e6cdb3,#e8d2b18f) padding-box!important;
  background-image:linear-gradient(105deg,#f5e6cdb3,#e8d2b18f),var(--nature-ash)!important;
  background-size:auto,cover!important
}
${nature} :is(#settings-workspace-content h1,.rx-head,.hx-section-head,.reminder-page-title){
  width:fit-content;max-width:100%;padding:5px 14px;color:var(--note-ink)!important;
  background:var(--paper-face) center/100% 100%;text-shadow:var(--etched-dark)
}
${nature} #ai-advisor-window :is(.ai-advisor-toolbar,.ai-advisor-header){
  background:var(--ash-face) center/cover!important;color:var(--bark-ink)
}
${nature} #ai-advisor-window{border-inline:7px solid #7c6241!important;border-bottom:6px solid #604b35!important}
${nature} :is(.account-method,.account-row,.appearance-row,.tt-field,.rx-kpi,.plugin-market-card){min-width:0}
${nature} ${windows}{
  color:var(--bark-ink)!important;background:var(--sheet) center/cover!important;
  background-color:#f2e4c8!important;
  border:1px solid #886f4c!important;border-top:6px solid #795737!important;box-shadow:0 10px 36px #26190d5c,inset 0 1px #fff4d5!important
}
${nature} dialog::backdrop{background:#19241570}
${nature} :is(dialog,.modal,.te-panel,#settings-workspace-content) :is(input:not([type]),input:is([type=text],[type=number],[type=search],[type=password],[type=email],[type=date],[type=time]),textarea,select){
  color:#352918!important;background-color:#fff5df!important;border-color:#a49170!important;color-scheme:light
}
${nature} :is(dialog,.modal,#settings-workspace-content,.reminders-center,.tt-planner) :is(.btn,.tt-icon-button,.experience-icon-button,.timetable-v2-button):not(:disabled){
  color:#42331e!important;background:var(--sheet) center/cover!important;border-color:#a78f6d!important
}
${nature} :is(dialog,.modal,#settings-workspace-content,.tt-planner) :is(.btn-primary,.tt-primary,.plugin-market-primary):not(:disabled){
  color:#fff9e8!important;background:#405536!important
}
${nature} :focus-visible{outline:2px solid #416237;outline-offset:2px}
${nature} #workspace-sidebar :focus-visible{outline-color:#fff0c8}
@media(max-width:820px){
  ${nature} .page.active:not(#page-learning-clock) ${workboards}{padding:17px 12px!important;border-image:none!important}
  ${nature} #page-settings .settings-workspace{margin-inline:5px}
}
`;

