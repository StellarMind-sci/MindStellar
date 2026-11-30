import {natureThemeStyles} from './theme-nature-styles.mjs';
const soft=':root[data-theme-style=soft]:not([data-appearance-contrast=high])';
export const themeExtensionStyles=`
body:has(>.te-background){isolation:isolate}.te-background{position:fixed;inset:-3%;z-index:-1;pointer-events:none;overflow:hidden;opacity:var(--te-bg-opacity,.18);filter:blur(var(--te-bg-blur,0px));background-position:var(--te-position-x,50%) var(--te-position-y,50%);background-size:cover;animation:te-drift var(--te-speed,80s) ease-in-out infinite alternate;animation-play-state:paused;will-change:auto}.te-background[data-playing=true]{animation-play-state:running;will-change:transform}.te-background:after{content:"";position:absolute;inset:0;background:var(--bg);opacity:var(--te-mask,.08)}.te-background img,.te-background video{width:100%;height:100%;object-fit:cover;object-position:var(--te-position-x,50%) var(--te-position-y,50%)}.te-background[hidden]{display:none!important}@keyframes te-drift{from{transform:scale(1) translateX(calc(var(--te-motion-intensity,.5)*-1.2%))}to{transform:scale(calc(1 + var(--te-motion-intensity,.5)*.08)) translateX(calc(var(--te-motion-intensity,.5)*1.2%))}}

:root[data-theme-style] :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel){border-radius:var(--te-radius,16px)!important;border-width:var(--te-border,1px)!important;border-style:solid;background-color:color-mix(in srgb,var(--bg-card) calc(var(--te-panel-opacity,1)*100%),transparent)!important}
${soft}{
 --te-raised:calc(5px + var(--te-shadow,.55)*12px);
 --te-soft-surface:color-mix(in srgb,var(--bg) 92%,var(--text));
 --te-soft-rail:color-mix(in srgb,var(--bg) 96%,var(--text));
 --te-soft-dark:color-mix(in srgb,var(--text) 19%,transparent);
 --te-soft-light:#ffffffe0;
 --te-soft-lift:3px 3px 7px var(--te-soft-dark),-3px -3px 7px var(--te-soft-light);
 --te-soft-inset:inset 3px 3px 7px var(--te-soft-dark),inset -3px -3px 7px var(--te-soft-light);
}
${soft}[data-appearance-scheme=dark]{
 --te-soft-surface:color-mix(in srgb,var(--bg) 95%,black);
 --te-soft-rail:color-mix(in srgb,var(--bg) 90%,black);
 --te-soft-dark:#000a;
 --te-soft-light:color-mix(in srgb,var(--bg-card) 88%,white);
}
${soft} :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel){
 background:var(--bg)!important;border-color:color-mix(in srgb,var(--bg-card) 80%,var(--border))!important;
 box-shadow:var(--te-raised) var(--te-raised) calc(var(--te-raised)*2) var(--te-soft-dark),calc(var(--te-raised)*-1) calc(var(--te-raised)*-1) calc(var(--te-raised)*2) var(--te-soft-light)!important;
}
${soft} :is(input:not([type=range],[type=checkbox],[type=radio],[type=color],[type=file]),select,textarea,.pomo-mode,.goal-item){
 background-color:var(--te-soft-rail)!important;border-color:var(--border)!important;box-shadow:var(--te-soft-inset)!important;
}
${soft} :is(.btn,.experience-icon-button,.pomo-mode button,.task-add button,.appearance-controls button,.te-editor button){
 box-shadow:var(--te-soft-lift)!important;border-color:transparent!important;
}
${soft} :is(.pomo-mode button.active,button[aria-pressed=true],.btn:enabled:active,.experience-icon-button:enabled:active,.te-editor button:enabled:active){
 box-shadow:var(--te-soft-inset)!important;
}
${soft} #workspace-sidebar{
 background:var(--te-soft-rail);
 box-shadow:inset -1px 0 0 var(--te-soft-light),3px 0 14px var(--te-soft-dark);
}
${soft} #workspace-sidebar :is(.workspace-search-button,.product-settings-search:not([data-onboarding-entry])){
 background:var(--te-soft-surface)!important;border-color:transparent!important;box-shadow:var(--te-soft-inset);
}
${soft} #workspace-sidebar :is(.workspace-nav-heading button,.settings-back-button,.workspace-settings-close,[data-onboarding-entry],.workspace-stat-trigger),
${soft} .workspace-mobile-menu{
 background:var(--te-soft-rail)!important;border-color:transparent!important;box-shadow:var(--te-soft-lift);
}
${soft} #workspace-sidebar :is(.workspace-nav-link,.settings-section-nav button):hover{
 background:var(--te-soft-rail);box-shadow:var(--te-soft-lift);transform:none;
}
${soft} #workspace-sidebar :is(.workspace-nav-link[aria-current],.settings-section-nav button.active){
 background:color-mix(in srgb,var(--te-soft-rail) 92%,var(--accent))!important;
 color:var(--accent-ink);box-shadow:var(--te-soft-inset);
}
${soft} #workspace-sidebar .workspace-stat-card{
 background:var(--te-soft-rail)!important;box-shadow:var(--te-soft-lift)!important;
}
:root[data-theme-style=editorial] :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel){border-radius:var(--te-radius,4px)!important;border-color:var(--border)!important;border-top:calc(2px + var(--te-border,1px)) solid var(--text)!important;box-shadow:none!important;background-image:none!important}
:root[data-theme-style=editorial] :is(.card-title,.card-label,.settings-panel-heading h1,.hx-heading,.rx-heading){letter-spacing:.035em;font-weight:750!important;color:var(--text)!important;border-bottom:3px double var(--text)!important;padding-bottom:14px!important}
:root[data-theme-style=editorial] #page-learning-clock .card-title{font-size:calc(22px * var(--appearance-font-scale,1))!important}
:root[data-theme-style=editorial] :is(.goal-value,.pomo-timer){font-weight:400!important;letter-spacing:-.05em}
:root[data-theme-style=editorial] :is(.btn,.task-item,.goal-item,input,select,.workspace-search-button){border-radius:2px!important;box-shadow:none!important}
:root[data-theme-style=editorial] .learning-log-row{border-bottom:1px solid var(--text);padding-block:22px}
:root[data-theme-style=brutalist] :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel){border:var(--te-border,2px) solid var(--text)!important;border-radius:var(--te-radius,4px)!important;box-shadow:calc(4px + var(--te-shadow)*5px) calc(4px + var(--te-shadow)*5px) 0 var(--text)!important}
:root[data-theme-style=brutalist] :is(.card-title,.card-label){color:var(--text)!important;font-weight:800!important;letter-spacing:.03em;border-bottom:2px solid var(--text)!important}
:root[data-theme-style=brutalist] :is(.btn,.experience-icon-button,.appearance-controls button,.te-editor button,.task-item,.task-add button){border:2px solid var(--text)!important;border-radius:3px!important;box-shadow:3px 3px 0 var(--text)!important}
:root[data-theme-style=brutalist] :is(.goal-item,.pomo-mode){border:2px solid var(--text)!important;border-radius:3px!important;background:var(--accent-soft)!important}
:root[data-theme-style=brutalist] :is(.btn,.experience-icon-button,.te-editor button):active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--text)!important}
${natureThemeStyles}

:root[data-theme-style] #page-learning-clock .card{padding:calc(var(--te-spacing,1)*24px)!important}
:root[data-appearance-motion=reduced] .te-background{animation:none!important}
:root[data-appearance-contrast=high] .te-background{display:none!important}
:root[data-appearance-contrast=high][data-theme-style] :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel){box-shadow:none!important;background-image:none!important;border:2px solid var(--text)!important;background-color:var(--bg-card)!important}
:root[data-appearance-contrast=high][data-theme-style] :is(.card,.settings-other-card,.hx-card,.rx-panel,.tt-planner,.knowledge-card,.st-panel,.st-card,.workspace-stat-card,.skill-detail,.km-panel)::before{display:none!important}
:root[data-appearance-contrast=high][data-theme-style] :is(input,textarea,select,button,.goal-item,.task-item,.pomo-mode){box-shadow:none!important;border-color:var(--text)!important;background-image:none!important}
.te-dialog{position:fixed;inset:0;z-index:10080;background:#0005;display:grid;place-items:center;padding:20px}.te-panel{will-change:transform,opacity;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:20px;box-shadow:0 22px 80px #0003;width:min(900px,100%);max-height:calc(100dvh - 40px);display:flex;flex-direction:column;overflow:hidden}.te-header{padding:16px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:12px;flex:none}.te-header h2{font:700 1.2em var(--appearance-font-family);margin:0;flex:1}.te-editor{padding:20px;overflow:auto;min-height:0;overscroll-behavior:contain;font-family:var(--appearance-font-family);font-size:calc(14px * var(--appearance-font-scale,1));color:var(--text);display:grid;gap:18px;container-type:inline-size}.te-editor *{box-sizing:border-box}.te-editor h3{font:600 1em var(--appearance-font-family);margin:0 0 10px}.te-editor p{margin:0}.te-editor button,.te-header button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:42px;min-height:42px;padding:8px 12px;font:inherit;color:var(--text);background:var(--bg-card);border:1px solid var(--border);border-radius:10px;cursor:pointer}.te-editor svg,.te-header svg{width:20px;height:20px;flex:0 0 20px}.te-editor :is(button,input,select):disabled{opacity:.45;cursor:not-allowed}.te-editor :is(button,input,select):focus-visible,.te-header button:focus-visible{outline:2px solid var(--accent-ink);outline-offset:3px}.te-editor input,.te-editor select{min-width:0;max-width:100%;min-height:42px;font:inherit;color:var(--text);background:var(--bg-card);border:1px solid var(--border);border-radius:9px;padding:7px}.te-editor input[type=checkbox]{appearance:auto;width:20px;height:20px;min-height:20px;accent-color:var(--accent)}.te-editor input[type=range]:disabled{opacity:.45;cursor:not-allowed}.te-editor input[type=range]{padding:0;accent-color:var(--accent);width:min(240px,100%)}.te-editor input[type=color]{width:46px;padding:4px}.te-editor label{font:inherit;color:var(--text);margin:0;display:flex;flex-direction:row;align-items:center;gap:12px}.te-styles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:9px}.te-style{flex-direction:column;align-items:stretch!important;text-align:left;gap:8px!important;padding:10px!important}.te-style[aria-pressed=true],.te-palette[aria-pressed=true]{outline:2px solid var(--accent-ink);outline-offset:2px}.te-sample{height:62px;display:grid;grid-template-columns:25% 1fr;gap:7px;padding:9px;background:var(--bg-soft);border-radius:8px}.te-sample:before{content:'';background:var(--accent);border-radius:5px;opacity:.75}.te-sample:after{content:'';background:linear-gradient(var(--text-muted),var(--text-muted)) 0 1px/75% 3px no-repeat,linear-gradient(var(--accent),var(--accent)) 0 18px/45% 5px no-repeat,var(--bg-card);border-radius:5px}.te-sample.soft{box-shadow:inset 2px 2px 4px #0002}.te-sample.editorial{border-top:3px solid var(--text);border-radius:0}.te-sample.brutalist{border:2px solid var(--text);box-shadow:3px 3px 0 var(--text);border-radius:0}.te-sample.nature{background:linear-gradient(150deg,var(--accent-soft),var(--bg-card));border-radius:16px 6px 16px 6px}.te-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 0}.te-row+.te-row{border-top:1px solid var(--border)}.te-row>span,.te-row>label{font-weight:600}.te-row>select{max-width:65%}.te-palettes{display:flex;gap:10px;flex-wrap:wrap}.te-palette i{width:18px;height:18px;background:var(--te-swatch);border-radius:50%;border:1px solid var(--border)}.te-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;align-items:center}.te-actions .te-primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.te-advanced{border:1px solid var(--border);border-radius:12px;padding:12px}.te-advanced summary{cursor:pointer;min-height:32px;display:flex;align-items:center;gap:8px}.te-advanced summary svg{margin-left:auto}.te-advanced[open] summary svg{transform:rotate(180deg)}.te-advanced summary::-webkit-details-marker{display:none}.te-status{font-size:.9em;line-height:1.5;color:var(--text-muted)}.te-status:empty{display:none}.te-status[data-error=true]{color:var(--danger,#A42F39)}.te-upload-name{overflow-wrap:anywhere;min-width:0}.te-editor [hidden]{display:none!important}.te-disabled{opacity:.55}.te-preview-notice{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:.85em;color:var(--text-muted)}
@media(max-width:600px){.te-dialog{padding:6px}.te-panel{max-height:calc(100dvh - 12px);border-radius:14px}.te-header{padding:12px}.te-editor{padding:12px}.te-row>select{width:100%;max-width:100%}.te-styles{grid-template-columns:repeat(auto-fit,minmax(min(100%,10em),1fr))}.te-style{min-width:0}.te-row{align-items:flex-start}.te-actions{justify-content:flex-start}}
@media(prefers-reduced-motion:reduce){.te-background{animation:none!important}.te-editor *,.te-header *{transition:none!important}}

#settings-theme-extension:empty{display:none}#settings-theme-extension{border-top:1px solid var(--border);margin-top:24px;padding-top:8px}
#settings-theme-extension [data-te-common]{display:none}
#settings-theme-extension .te-editor{padding:16px 0;overflow:visible}
.settings-appearance-page{max-width:100%;min-width:0}
.settings-appearance-page .settings-appearance-card{border:0!important;box-shadow:none!important;padding:0!important;display:block;background:none!important}
.settings-appearance-page .settings-appearance-card>.settings-card-icon{display:none}
.settings-appearance-page .settings-appearance-card>details>summary{display:none}
.te-sample.soft{background:var(--bg);box-shadow:4px 4px 9px #0003,-4px -4px 9px #fff9}.te-sample.soft:after{box-shadow:inset 2px 2px 4px #0003}


:root[data-theme-style] .settings-appearance-page .settings-appearance-card{border:0!important;box-shadow:none!important;background-color:transparent!important;background-image:none!important}
`;
