export const advisorWindowStyles = `
[data-ai-advisor-root] { --text:#292820; --text-muted:#6b6258; --advisor-surface:var(--soft-surface,#fffdf8); --advisor-line:var(--soft-line,#e2ded2); --advisor-green:var(--accent,#53B559); --advisor-ink:var(--accent-ink,#246b2a); color-scheme: light; font: 14px/1.5 var(--sans,system-ui), sans-serif; color: var(--text,#292820); }
[data-ai-advisor-root] *, [data-ai-advisor-root] *::before { box-sizing: border-box; }
[data-ai-advisor-root] [hidden] { display: none !important; }
[data-ai-advisor-root] button, [data-ai-advisor-root] select, [data-ai-advisor-root] textarea { font: inherit; color: inherit; }
[data-ai-advisor-root] button { border: 1px solid var(--advisor-line); border-radius: 12px; background: var(--advisor-surface); padding: 7px 10px; cursor: pointer; color:var(--advisor-ink); }
[data-ai-advisor-root] button:hover { background: var(--accent-soft,#eaf7eb); }
[data-ai-advisor-root] button:disabled { opacity: .55; cursor: wait; }
[data-ai-advisor-root] :focus-visible { outline: 2px solid var(--advisor-green); outline-offset: 3px; }
.advisor-icon { width:20px; height:20px; flex-shrink:0; vertical-align:middle; }
#ai-advisor-launcher { position: fixed; display:grid;place-items:center; width: 48px; height: 48px; border-radius: 50% !important; background: #dedbe9; color: #5b6174; border:2px solid var(--advisor-surface); box-shadow: 0 6px 24px #65647b24; z-index: 2147483000; touch-action: none; padding: 0; }
#ai-advisor-launcher:hover { background: #d5d2e3; color:#53596c; }
#ai-advisor-launcher .advisor-icon{width:25px;height:25px}
#ai-advisor-window { position: fixed; z-index: 2147483001; display: flex; flex-direction: column; overflow: hidden; background: var(--advisor-surface); border: 1px solid var(--advisor-line); border-radius: 24px; box-shadow: 0 18px 60px #30291d26,0 3px 12px #30291d0d; max-width: 100vw; max-height: 100dvh; }
.ai-advisor-header { background: var(--advisor-surface); border-bottom: 1px solid var(--advisor-line); flex: none; padding: 12px; }
.ai-advisor-title-line, .ai-advisor-toolbar, .ai-advisor-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.ai-advisor-title-line { flex-wrap: nowrap; }
[data-advisor-drag] { flex: 1; min-width: 0; text-align: left; touch-action: none; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: move !important; }
.ai-advisor-title-line button{border:0;background:transparent;padding:6px;min-width:30px;min-height:32px;border-radius:50%}
.ai-advisor-title-line [data-advisor-drag]{border-radius:8px;font-weight:600;color:var(--text,#292820);font-size:13px}
.ai-advisor-toolbar { margin-top: 6px; }
.ai-advisor-toolbar select { min-width: 0; max-width: 100%; border: 1px solid #cbd5df; border-radius: 7px; padding: 3px; background: #fff; }
.ai-advisor-body { flex: 1; min-height: 0; min-width: 0; overflow: auto; padding: 12px; overscroll-behavior: contain; }
#ai-advisor-messages, #ai-advisor-proposals, #ai-advisor-references, #ai-advisor-pending-drafts { min-width: 0; overflow-wrap: anywhere; }
.ai-advisor-message { margin: 0 0 16px; padding: 12px; border-radius: 16px; background: #f6f3eb; }
.ai-advisor-message[data-message-role="user"] { background: var(--accent-soft,#eaf7eb);margin-left:20px; }
.ai-advisor-message p { white-space: pre-wrap; margin: 4px 0; }
.ai-advisor-role { font-size: 11px; color: var(--text-muted,#6b6258); }
.ai-advisor-reference, .ai-advisor-proposal, .ai-advisor-pending-draft { border: 1px solid var(--advisor-line); border-radius: 14px; padding: 9px; margin: 0 0 10px; }
.ai-advisor-reference{display:flex;align-items:start;gap:8px;background:var(--accent-soft,#eaf7eb);font-size:12px}.ai-advisor-reference details{flex:1;min-width:0}.ai-advisor-reference summary{cursor:pointer}.ai-advisor-reference button{padding:2px;border:0;background:transparent}.ai-advisor-reference pre{max-height:100px;overflow:auto}
.ai-advisor-pending-draft p { white-space: pre-wrap; margin: 5px 0; }
.ai-advisor-proposal-meta { display: flex; flex-wrap: wrap; gap: 2px 8px; font-size: 12px; margin: 2px 0 5px; }
[data-ai-advisor-root] pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 12px/1.5 ui-monospace, monospace; margin: 5px 0; }
.ai-advisor-composer { flex: none; padding: 8px 14px 12px; min-width: 0; max-height: 48%; overflow: auto; }
.ai-advisor-input-box{border:1px solid var(--advisor-line);border-radius:20px;background:var(--advisor-surface);box-shadow:0 2px 9px #30291d08;padding:10px}
.ai-advisor-input-box:focus-within{border-color:var(--advisor-green);box-shadow:0 0 0 3px #53b55912}
#ai-advisor-input, .ai-advisor-editor { display: block; width: 100%; min-width: 0; resize: vertical; min-height: 52px; max-height: 140px; border: 0 !important; border-radius: 9px; padding: 5px !important; margin: 0 0 8px; background: transparent !important; box-shadow:none !important; }
#ai-advisor-input:focus{outline:0}.ai-advisor-editor{border:1px solid var(--advisor-line)!important}
.ai-advisor-actions{flex-wrap:nowrap}.ai-advisor-actions button{display:grid;place-items:center;padding:7px;border:0;background:transparent;border-radius:50%;width:34px;height:34px}
.ai-advisor-spacer{flex:1}#ai-advisor-send,#ai-advisor-stop{background:var(--advisor-green);color:var(--on-accent,#102d14)}
.ai-advisor-composer-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:9px}
#ai-advisor-model{display:flex;align-items:center;gap:7px;min-width:0;border:0;background:transparent;padding:0;text-align:left;font-size:12px}#ai-advisor-model>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ai-advisor-model>span:last-child{flex-shrink:0}
.ai-advisor-model-symbol{display:grid;place-items:center;flex-shrink:0;width:32px;height:32px;border-radius:50%;background:var(--accent-soft,#eaf7eb)}
#ai-advisor-mode{display:grid;place-items:center;border:0;width:32px;height:32px;padding:5px;border-radius:50%;background:var(--accent-soft,#eaf7eb)}
.ai-advisor-empty{text-align:center;color:var(--text-muted,#6b6258);padding:clamp(18px,5vh,55px) 15px}.ai-advisor-empty>.advisor-icon{width:38px;height:38px;color:var(--advisor-green);margin-bottom:16px}.ai-advisor-empty h3{font-size:17px;font-weight:500;margin:0 0 9px;color:var(--text,#292820)}.ai-advisor-empty p{font-size:12px;line-height:1.8}
.ai-advisor-popover{position:absolute;z-index:5;top:58px;left:12px;right:12px;max-height:calc(100% - 90px);overflow:auto;border:1px solid var(--advisor-line);border-radius:18px;background:var(--advisor-surface);box-shadow:0 12px 28px #30291d26;padding:10px;display:grid;gap:4px}
.ai-advisor-popover>strong{font-size:12px;padding:8px;color:var(--text-muted,#6b6258)}.ai-advisor-popover button{display:flex;align-items:center;gap:10px;border:0;background:transparent;text-align:left}.ai-advisor-popover button[aria-current=true]{background:var(--accent-soft,#eaf7eb)}.ai-advisor-popover select{max-width:100%;padding:10px;border:1px solid var(--advisor-line);border-radius:12px}
.ai-advisor-dock-preview{position:fixed;z-index:2147482999;pointer-events:none;background:#53b55918;border:2px solid var(--advisor-green);border-radius:24px;top:8px;bottom:8px;width:35vw}.ai-advisor-dock-preview[data-side=left]{left:8px}.ai-advisor-dock-preview[data-side=right]{right:8px}.ai-advisor-dock-preview[data-side=bottom]{top:auto;height:40vh;left:8px;right:8px;width:auto}
#ai-advisor-status { overflow-wrap: anywhere; font-size: 11px;color:var(--text-muted,#6b6258);margin-top:6px; }#ai-advisor-status:empty{display:none}
#ai-advisor-status[data-error="true"] { color: #a22d2d; }
.ai-advisor-resize { position: absolute; touch-action: none; border: 0 !important; padding: 0 !important; background: transparent !important; border-radius: 0 !important; z-index: 2; }
[data-advisor-resize="n"], [data-advisor-resize="s"] { height: 6px; left: 12px; right: 12px; cursor: ns-resize; }
[data-advisor-resize="n"] { top: 0; } [data-advisor-resize="s"] { bottom: 0; }
[data-advisor-resize="e"], [data-advisor-resize="w"] { width: 6px; top: 12px; bottom: 12px; cursor: ew-resize; }
[data-advisor-resize="e"] { right: 0; } [data-advisor-resize="w"] { left: 0; }
[data-advisor-resize="ne"], [data-advisor-resize="nw"], [data-advisor-resize="se"], [data-advisor-resize="sw"] { width: 22px; height: 22px; }
[data-advisor-resize="ne"], [data-advisor-resize="nw"] { top: 0; }
[data-advisor-resize="se"], [data-advisor-resize="sw"] { bottom: 0; }
[data-advisor-resize="ne"], [data-advisor-resize="se"] { right: 0; }
[data-advisor-resize="nw"], [data-advisor-resize="sw"] { left: 0; }
[data-advisor-resize="nw"], [data-advisor-resize="se"] { cursor: nwse-resize; }
[data-advisor-resize="ne"], [data-advisor-resize="sw"] { cursor: nesw-resize; }
#ai-advisor-window[data-minimized="true"] .ai-advisor-toolbar { display: none; }
#ai-advisor-model{flex-wrap:wrap;min-width:0;max-width:80%;gap:5px}
#ai-advisor-model>span:nth-child(2){max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ai-advisor-usage-label{font-size:10px;color:var(--text-muted,#6b6258)}
[data-advisor-manage-usage]{font-size:11px;color:var(--accent-ink,#246b2a);white-space:nowrap}
@media (prefers-reduced-motion: no-preference) { #ai-advisor-launcher:hover { box-shadow: 0 4px 20px #65647b38; } }
`;
