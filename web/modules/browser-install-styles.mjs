export function installBrowserInstallStyles(doc) {
 if(doc.getElementById('browser-install-styles'))return;
 const style=doc.createElement('style');style.id='browser-install-styles';style.textContent=`
 #mindstellar-browser-install{width:min(820px,calc(100vw - 32px));padding:24px}
 #mindstellar-browser-install .browser-choice{display:flex;align-items:end;gap:12px;margin:18px 0 10px}
 #mindstellar-browser-install .browser-choice label{flex:1;min-width:0;font-size:13px}
 #mindstellar-browser-install .browser-choice a{min-height:42px;padding:9px 12px;border:1px solid var(--border);border-radius:11px;text-decoration:none;white-space:nowrap}
 #mindstellar-browser-install [data-instructions]{font-size:13px;color:var(--text-muted);margin:0 0 18px}
 #mindstellar-browser-install .browser-guide{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;padding:0;margin:0}
 #mindstellar-browser-install .browser-step{min-width:0;display:flex;flex-direction:column;gap:10px}
 #mindstellar-browser-install .browser-step h4{display:flex;align-items:center;gap:8px;margin:0;font-size:14px;line-height:1.5}
 #mindstellar-browser-install .browser-step h4 span{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--accent);color:var(--accent-text,#fff);font-size:12px;flex:none}
 #mindstellar-browser-install .browser-step p{font-size:12px;line-height:1.65;margin:0;color:var(--text-muted)}
 #mindstellar-browser-install .browser-step figure{margin:0;border:1px solid var(--border);border-radius:10px;background:var(--bg-elev);overflow:hidden}
 #mindstellar-browser-install .browser-step figure svg{display:block;width:100%;height:112px;color:var(--text)}
 #mindstellar-browser-install .browser-step figure text{fill:currentColor;font:10px system-ui,sans-serif}
 #mindstellar-browser-install .browser-step figure .guide-accent{fill:var(--accent);stroke:none}
 #mindstellar-browser-install .browser-step figure .guide-on-accent{fill:var(--accent-text,#fff)}
 #mindstellar-browser-install [data-download]{justify-content:center;min-height:42px;padding:9px;border:1px solid var(--accent);border-radius:10px;text-decoration:none;font-size:13px}
 #mindstellar-browser-install .browser-address{display:flex;gap:6px;min-width:0}
 #mindstellar-browser-install .browser-address input{width:100%;min-width:0;padding:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text);border-radius:8px;font:12px ui-monospace,monospace}
 #mindstellar-browser-install [data-copy]{padding:8px;min-width:38px;min-height:38px}
 #mindstellar-browser-install [data-open]{font-size:12px;padding:8px;min-height:38px}
 #mindstellar-browser-install .browser-guide-label{font-size:12px;color:var(--text-muted);margin:10px 0 16px}
 #mindstellar-browser-install [data-launch-status]{font-size:13px;line-height:1.6;margin:0 0 14px;padding:10px;border-radius:8px;background:var(--bg-elev)}
 #mindstellar-browser-install footer{margin-top:4px;font-size:13px;gap:12px;flex-wrap:wrap}
 #mindstellar-browser-install :is(a,input,select):focus-visible{outline:2px solid var(--accent);outline-offset:3px}
 @media(max-width:650px){#mindstellar-browser-install{padding:18px}#mindstellar-browser-install .browser-guide{grid-template-columns:1fr;gap:20px}#mindstellar-browser-install .browser-step figure svg{height:120px}#mindstellar-browser-install .browser-choice{align-items:stretch;flex-direction:column}#mindstellar-browser-install .browser-choice a{justify-content:center}}
 `;doc.head.append(style);
}
