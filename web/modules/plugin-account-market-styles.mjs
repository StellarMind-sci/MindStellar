export function installAccountPluginMarketStyles(doc){
 if(doc.getElementById('account-plugin-market-styles'))return;
 const style=doc.createElement('style');style.id='account-plugin-market-styles';style.textContent=`
 .plugin-account-library{border:1px solid var(--border);border-radius:14px;padding:16px;background:var(--bg-card)}
 .plugin-account-library header,.plugin-account-row,.plugin-account-options{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 .plugin-account-library h3{margin:0;font-size:1em}.plugin-account-library p{font-size:.85em;line-height:1.6;color:var(--text-muted);margin:8px 0}
 .plugin-account-options{margin:12px 0;font-size:.85em}.plugin-account-options label,.plugin-account-preference{display:flex;align-items:center;gap:7px}
 .plugin-account-row{padding:12px 0;border-top:1px solid var(--border)}.plugin-account-row>div:first-child{flex:1;min-width:140px}.plugin-account-row strong{font-weight:600;overflow-wrap:anywhere}.plugin-account-row small{display:block;color:var(--text-muted);margin-top:4px}
 .plugin-account-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.plugin-account-preference{font-size:.85em}.plugin-account-library input{accent-color:var(--accent)}
 .plugin-account-library [data-account-message]:empty{display:none}.plugin-account-library [data-account-message]{color:var(--danger,#b94335)}
 .plugin-market-card .plugin-account-save{justify-content:flex-start;font-size:.8em;min-height:36px;background:transparent;border:0;padding:5px 0;color:var(--accent)}
 @media(max-width:600px){.plugin-account-library{padding:12px}.plugin-account-actions{width:100%}.plugin-account-options{align-items:flex-start}}
 `;doc.head.append(style);
}
