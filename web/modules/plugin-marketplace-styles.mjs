export function installPluginMarketplaceStyles(document = globalThis.document) {
  if (!document || document.getElementById('plugin-marketplace-styles')) return;
  const style = document.createElement('style');
  style.id = 'plugin-marketplace-styles';
  style.textContent = `
.plugin-marketplace{display:grid;gap:20px;min-width:0;color:var(--text)}
.plugin-market-summary,.plugin-market-heading-actions,.plugin-market-directory,.plugin-market-scope{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.plugin-market-summary{justify-content:space-between}.plugin-market-directory{font-size:.87em;color:var(--text-muted)}
.plugin-marketplace .plugin-market-directory button{min-height:36px;padding:7px}
.plugin-marketplace [aria-disabled=true]{opacity:.55}
.plugin-market-scope{border-bottom:1px solid var(--border)}
.plugin-marketplace .plugin-market-scope button{border:0;border-radius:0;border-bottom:2px solid transparent;background:transparent}
.plugin-marketplace .plugin-market-scope [aria-pressed=true]{border-color:var(--accent);color:var(--accent-ink);font-weight:650}
.plugin-marketplace [data-account-library][hidden]{display:none}
.plugin-marketplace h2,.plugin-marketplace h3,.plugin-market-dialog h3{margin:0;font-size:1.15em;line-height:1.4}
.plugin-marketplace button,.plugin-market-dialog button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;padding:9px 13px;border:1px solid var(--border);border-radius:11px;background:var(--bg-card);color:var(--text);font:inherit;line-height:1.3;cursor:pointer}
.plugin-marketplace button:hover,.plugin-market-dialog button:hover{background:var(--bg-elev)}
.plugin-marketplace button:disabled,.plugin-market-dialog button:disabled{opacity:.55;cursor:wait}
.plugin-marketplace :is(button,input):focus-visible,.plugin-market-dialog button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.plugin-marketplace svg,.plugin-market-dialog svg{height:20px;width:20px;flex:none}
.plugin-market-heading,.plugin-market-tools,.plugin-market-filters,.plugin-market-actions,.plugin-market-tags{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.plugin-market-heading{justify-content:space-between}.plugin-market-tools{align-items:stretch}.plugin-market-search{position:relative;flex:1;min-width:180px}
.plugin-market-search>svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-muted);pointer-events:none}
.plugin-market-search input{width:100%;min-height:44px;box-sizing:border-box;padding:10px 12px 10px 40px;border:1px solid var(--border);border-radius:12px;background:var(--bg);color:var(--text);font:inherit}
.plugin-market-filters{gap:7px}.plugin-market-filters button{border-radius:30px;padding:7px 12px;min-height:38px;font-size:.88em}
.plugin-market-filters button[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 14%,var(--bg-card));border-color:var(--accent);color:var(--accent-ink,var(--accent));font-weight:600}
.plugin-market-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;min-width:0}
.plugin-market-card{display:flex;flex-direction:column;gap:14px;padding:20px;min-width:0;border:1px solid var(--border);border-radius:18px;background:var(--bg-card)}
.plugin-market-card-heading{display:flex;align-items:center;gap:12px;min-width:0}.plugin-market-card-heading>div:last-child{min-width:0;flex:1}.plugin-market-card h3{overflow-wrap:anywhere}
.plugin-market-glyph{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;flex:none;background:color-mix(in srgb,var(--accent) 11%,var(--bg-card));color:var(--accent-ink,var(--accent))}.plugin-market-glyph svg{width:25px;height:25px}
.plugin-market-version,.plugin-market-muted{font-size:.85em;color:var(--text-muted)}.plugin-market-description{margin:0;line-height:1.65;overflow-wrap:anywhere;color:var(--text-secondary,var(--text-muted));flex:1}
.plugin-market-tags{gap:6px}.plugin-market-tag{font-size:.76em;line-height:1.5;background:var(--bg-elev);border-radius:6px;padding:3px 7px;color:var(--text-muted);overflow-wrap:anywhere}
.plugin-market-tag.is-official{color:var(--accent-ink,var(--accent));background:color-mix(in srgb,var(--accent) 10%,var(--bg-card))}
.plugin-market-actions{margin-top:auto;justify-content:flex-end}.plugin-market-actions>[data-action=uninstall]{margin-right:auto}.plugin-marketplace .plugin-market-icon,.plugin-market-dialog .plugin-market-icon{padding:10px;min-width:42px}
.plugin-marketplace .plugin-market-primary,.plugin-market-dialog .plugin-market-primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.plugin-marketplace .plugin-market-primary:hover,.plugin-market-dialog .plugin-market-primary:hover{filter:brightness(.94)}
.plugin-market-progress{display:grid;gap:7px;width:100%;font-size:.85em;color:var(--text-muted);font-variant-numeric:tabular-nums}.plugin-market-progress progress{width:100%;height:6px;accent-color:var(--accent)}
.plugin-market-error{margin:0;line-height:1.6;font-size:.9em;color:var(--danger,#c43b39);overflow-wrap:anywhere}.plugin-market-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 15px;background:var(--bg-elev);border-radius:12px}.plugin-market-banner[hidden]{display:none}
.plugin-market-empty{grid-column:1/-1;text-align:center;padding:36px 12px;color:var(--text-muted)}
.plugin-market-dialog{position:fixed;inset:0;width:min(460px,calc(100vw - 32px));box-sizing:border-box;max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:24px;border:1px solid var(--border);border-radius:20px;color:var(--text);background:var(--bg-card);box-shadow:0 16px 60px #0003;font:inherit}
.plugin-market-dialog::backdrop{background:#0007}.plugin-market-dialog header{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-bottom:16px}.plugin-market-dialog p{line-height:1.7;overflow-wrap:anywhere}.plugin-market-dialog footer{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:22px}.plugin-market-dialog .plugin-market-tags{margin:14px 0}.plugin-market-dialog dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;font-size:.9em}.plugin-market-dialog dt{color:var(--text-muted)}.plugin-market-dialog dd{margin:0;overflow-wrap:anywhere}
#mindstellar-browser-install label{display:grid;gap:7px}#mindstellar-browser-install select{font:inherit;padding:9px;border:1px solid var(--border);border-radius:10px;color:var(--text);background:var(--bg-card)}#mindstellar-browser-install a{color:var(--accent);display:inline-flex;align-items:center;gap:8px}#mindstellar-browser-install footer{align-items:center;justify-content:space-between;border-top:1px solid var(--border);padding-top:12px}#mindstellar-browser-install [hidden]{display:none}
@media(max-width:600px){.plugin-marketplace{gap:16px}.plugin-market-heading{align-items:flex-start}.plugin-market-card{padding:16px}.plugin-market-dialog{padding:18px}.plugin-marketplace button,.plugin-market-dialog button{min-height:44px}.plugin-market-heading>button{padding:9px 11px}}
@media(prefers-reduced-motion:reduce){.plugin-marketplace *,.plugin-market-dialog *{animation:none!important;transition:none!important}}
`;
  document.head.append(style);
}
