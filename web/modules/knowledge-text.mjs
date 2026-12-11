// Match the inline Markdown currently rendered by the knowledge workspace.
export function visibleKnowledgeText(value){return String(value||'').replace(/\*\*(.+?)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1').replace(/\s+/g,' ').trim();}
export function containsKnowledgeQuote(text,quote,type='note'){const normalized=value=>type==='note'?visibleKnowledgeText(value):String(value).replace(/\s+/g,' ').trim();return normalized(text).includes(normalized(quote));}
