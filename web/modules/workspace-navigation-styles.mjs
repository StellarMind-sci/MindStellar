export const workspaceNavigationStyles=`
.workspace-nav-row.is-dragging{opacity:.45}.workspace-nav-row.sort-target{box-shadow:inset 0 3px var(--accent)}

body.has-workspace-navigation{--workspace-sidebar-width:260px;padding-left:var(--workspace-sidebar-width)}
.workspace-account-symbol{display:grid!important;place-items:center;flex:none;width:26px;height:26px}.workspace-account-symbol img{width:26px;height:26px;object-fit:cover;border-radius:50%}.workspace-account-tooltip{position:fixed;z-index:1100;max-width:min(300px,calc(100vw - 16px));box-sizing:border-box;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-elev);color:var(--text);font-size:12px;line-height:1.5;overflow-wrap:anywhere;pointer-events:none;box-shadow:0 4px 16px #0002}.workspace-account-tooltip[hidden]{display:none}
body.workspace-nav-collapsed{--workspace-sidebar-width:76px}
#workspace-sidebar{position:fixed;inset:0 auto 0 0;width:var(--workspace-sidebar-width);z-index:65;display:flex;flex-direction:column;gap:18px;padding:18px 14px;background:var(--bg-card);border-right:1px solid var(--border);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
#workspace-sidebar button{font:inherit;color:var(--text);cursor:pointer;background:transparent;border:0;border-radius:12px;min-height:42px}
#workspace-sidebar button:hover{background:var(--bg-elev)}
#workspace-sidebar button:focus-visible,.workspace-mobile-menu:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#workspace-sidebar .experience-icon{width:21px;height:21px;flex:none}
.workspace-nav-heading{display:flex;align-items:center;gap:8px}.workspace-nav-name{font-weight:700;letter-spacing:3px;font-size:1.25em;flex:1;padding-left:8px}
.workspace-nav-heading button{width:42px;display:grid;place-items:center}.workspace-nav-heading [data-nav-action=close]{display:none!important}
.workspace-search-button{display:flex;align-items:center;gap:10px;padding:10px 12px!important;border:1px solid var(--border)!important;background:var(--bg)!important;text-align:left}.workspace-search-button kbd{font-size:.7em;margin-left:auto;color:var(--text-muted)}
.workspace-nav-main{display:flex;flex-direction:column;gap:20px;flex:1}.workspace-nav-row{display:flex;align-items:center;gap:0;margin-bottom:5px;border-radius:12px}.workspace-nav-link{display:flex;align-items:center;gap:12px;padding:10px 12px;width:100%;text-align:left;min-width:0;text-decoration:none}.workspace-nav-link span{overflow-wrap:anywhere}.workspace-nav-link[aria-current]{background:color-mix(in srgb,var(--accent) 12%,transparent)!important;color:var(--accent-ink)!important;font-weight:600}
.workspace-nav-group{display:flex;align-items:center;justify-content:space-between;padding:0 12px;color:var(--text-muted)!important;font-size:.88em!important}.workspace-nav-group[aria-expanded=false] svg{transform:rotate(-90deg)}
.workspace-nav-settings{opacity:0;pointer-events:none;min-width:36px;width:36px!important;display:grid;place-items:center}.workspace-nav-row:hover .workspace-nav-settings,.workspace-nav-row:focus-within .workspace-nav-settings{opacity:1;pointer-events:auto}
@media(hover:none),(pointer:coarse){.workspace-nav-settings{opacity:1;pointer-events:auto;min-width:44px;min-height:44px!important}}
.workspace-nav-footer{display:grid;gap:14px;margin-top:10px}.workspace-stat-card{border:1px solid var(--border);border-radius:18px;padding:16px;background:linear-gradient(145deg,var(--bg-card),var(--bg));font-size:calc(14px * var(--appearance-font-scale,1))}.workspace-stat-today>span{display:flex;align-items:center;gap:7px;color:var(--text-muted)}.workspace-stat-today>strong{display:block;font-size:2em;line-height:1.8;font-variant-numeric:tabular-nums;color:var(--accent-ink)}.workspace-stat-card small{font-size:.78em;font-weight:400;color:var(--text-muted)}.workspace-stat-secondary{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-top:10px;border-top:1px solid var(--border)}.workspace-stat-secondary>div:first-child{grid-column:1/-1;display:flex;justify-content:space-between;gap:6px}.workspace-stat-secondary span{font-size:1em;color:var(--text-muted);display:flex;gap:4px;align-items:center}.workspace-stat-secondary strong{display:block;font-variant-numeric:tabular-nums}.workspace-stat-secondary button{text-align:left;padding:0!important;min-height:0!important}.workspace-stat-secondary svg{width:18px!important;height:18px!important}
.workspace-stat-trigger{display:none!important}.workspace-stats-dialog{border:1px solid var(--border);border-radius:20px;padding:18px;width:min(340px,90vw);background:var(--bg-card);color:var(--text);margin:auto}.workspace-stats-dialog::backdrop{background:#0005}.workspace-stats-dialog>[data-close-stats]{display:flex;margin-left:auto;margin-bottom:8px}
.workspace-goal-atmosphere{margin-top:18px;padding-top:12px;border-top:1px solid var(--border);font-size:.9em;color:var(--text-muted);line-height:1.65}
.workspace-mobile-menu{display:none;border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--bg-card);color:var(--text)}.workspace-mobile-menu svg{width:22px;height:22px}.workspace-nav-veil{display:none}
#workspace-sidebar.is-collapsed .workspace-nav-name,#workspace-sidebar.is-collapsed .workspace-nav-link span,#workspace-sidebar.is-collapsed .workspace-search-button span,#workspace-sidebar.is-collapsed .workspace-search-button kbd,#workspace-sidebar.is-collapsed .workspace-nav-group span,#workspace-sidebar.is-collapsed .workspace-nav-settings,#workspace-sidebar.is-collapsed [data-sidebar-stat-card]{display:none}
#workspace-sidebar.is-collapsed{padding:16px 10px}#workspace-sidebar.is-collapsed .workspace-nav-link,#workspace-sidebar.is-collapsed .workspace-nav-group{justify-content:center;padding:10px}#workspace-sidebar.is-collapsed .workspace-stat-trigger{display:grid!important;place-items:center}
@media(max-width:1100px){body.has-workspace-navigation .layout{grid-template-columns:1fr}}
@media(max-width:820px){body.has-workspace-navigation{padding-left:0;--workspace-sidebar-width:min(310px,88vw)}.workspace-mobile-menu{display:grid;place-items:center}.workspace-nav-veil:not([hidden]){display:block;position:fixed;inset:0;border:0;background:#0006;z-index:1000}#workspace-sidebar{transform:translateX(-110%);z-index:1001}#workspace-sidebar.is-open{transform:translateX(0)}.workspace-nav-heading [data-nav-action=close]{display:grid!important}.workspace-nav-heading [data-nav-action=collapse]{display:none!important}.workspace-drawer-open{overflow:hidden}#workspace-sidebar.is-collapsed .workspace-nav-name,#workspace-sidebar.is-collapsed .workspace-nav-link span,#workspace-sidebar.is-collapsed .workspace-search-button span,#workspace-sidebar.is-collapsed .workspace-nav-group span,#workspace-sidebar.is-collapsed [data-sidebar-stat-card]{display:revert}#workspace-sidebar.is-collapsed .workspace-nav-settings{display:grid}#workspace-sidebar.is-collapsed .workspace-stat-trigger{display:none!important}#workspace-sidebar.is-collapsed .workspace-nav-link{justify-content:flex-start}#workspace-sidebar.is-collapsed .workspace-nav-group{justify-content:space-between}}
body.workspace-settings-open{--workspace-sidebar-width:228px}
.workspace-mobile-bar{display:none}
#workspace-sidebar.is-settings> :not(.settings-sidebar){display:none!important}
#workspace-sidebar .settings-sidebar[hidden]{display:none!important}
#workspace-sidebar.is-settings .settings-sidebar{display:flex;flex-direction:column;gap:18px;padding:0;border:0;background:transparent;overflow:visible;animation:workspaceSettingsEnter .24s ease-out}
#workspace-sidebar .settings-section-nav{display:grid;gap:5px;min-width:0}
#workspace-sidebar .settings-section-nav button{width:100%;justify-content:flex-start;min-width:0;padding:10px 12px}
#workspace-sidebar .settings-section-nav button[hidden]{display:none}
#workspace-sidebar .settings-section-nav button span:last-child{display:block;overflow-wrap:anywhere}
#workspace-sidebar .settings-section-nav button.active{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent-ink);font-weight:600}
#workspace-sidebar .settings-back-button{width:42px;display:grid;place-items:center}
#workspace-sidebar .settings-sidebar svg{width:20px;height:20px;flex:none}
#workspace-sidebar .workspace-settings-close{display:none;position:absolute;right:14px;top:18px;width:42px}
body.has-workspace-navigation .settings-workspace{grid-template-columns:minmax(0,1fr);margin:20px auto;max-width:1200px}
@keyframes workspaceSettingsEnter{from{transform:translateX(-20px);opacity:0}to{transform:translateX(0);opacity:1}}
@media(max-width:820px){body.workspace-settings-open{--workspace-sidebar-width:min(270px,88vw)}.workspace-mobile-bar{display:flex;padding:8px 14px;background:var(--bg-card);border-bottom:1px solid var(--border)}#workspace-sidebar .workspace-settings-close{display:grid;place-items:center}body.has-workspace-navigation .settings-workspace{margin:12px}#workspace-sidebar .settings-section-nav:has(.settings-function-subnav.open){display:grid}}
@media(prefers-reduced-motion:reduce){#workspace-sidebar.is-settings .settings-sidebar{animation:none}}
body.has-workspace-navigation.workspace-knowledge-open{padding-left:0;overflow:hidden}
body.workspace-knowledge-open>#workspace-sidebar,body.workspace-knowledge-open>.workspace-mobile-bar,body.workspace-knowledge-open>#countdown-bar{display:none!important}
body.workspace-knowledge-open>#page-knowledge-base.active{height:100dvh;margin:0;padding:0;max-width:none}

body.has-workspace-navigation{transition:padding-left var(--motion-panel,230ms) var(--motion-ease,ease)}
#workspace-sidebar{transition:width var(--motion-panel,230ms) var(--motion-ease,ease),padding var(--motion-panel,230ms) var(--motion-ease,ease),transform var(--motion-panel,230ms) var(--motion-ease,ease)}
#workspace-sidebar button{transition:background-color var(--motion-control,170ms),color var(--motion-control,170ms),box-shadow var(--motion-control,170ms),transform var(--motion-quick,110ms)}
#workspace-sidebar .workspace-nav-group svg{transition:transform var(--motion-panel,230ms) var(--motion-ease,ease)}
#workspace-sidebar .workspace-nav-settings{transition:opacity var(--motion-control,170ms),background-color var(--motion-control,170ms)}
#workspace-extension-items{min-height:0;transform-origin:top}
.workspace-nav-veil{opacity:1;transition:opacity var(--motion-panel,230ms),display var(--motion-panel,230ms) allow-discrete}.workspace-nav-veil[hidden]{opacity:0}
@starting-style{.workspace-nav-veil:not([hidden]){opacity:0}}
@media(hover:hover){#workspace-sidebar .workspace-nav-link:hover{transform:translateX(3px)}#workspace-sidebar .workspace-stat-secondary button:hover{color:var(--accent-ink);background:var(--accent-soft)}}
@media(prefers-reduced-motion:reduce){body.has-workspace-navigation,#workspace-sidebar,#workspace-sidebar *{transition:none!important;animation:none!important}}

@media(max-width:820px){body.has-workspace-navigation{transition:none}}
`;
