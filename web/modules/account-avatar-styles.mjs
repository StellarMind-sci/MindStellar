export const avatarEditorStyles=`
.avatar-editor{display:grid;gap:14px;min-width:0;color:var(--text,#252936);font:inherit}
.avatar-editor *{box-sizing:border-box}.avatar-editor .avatar-file{display:grid;gap:8px;min-width:0}.avatar-editor input[type=file]{max-width:100%;min-width:0;width:100%;font:inherit;color:inherit}
.avatar-editor .account-crop{width:100%;max-width:320px;height:auto;aspect-ratio:1;display:block;justify-self:center;touch-action:none;cursor:grab;border-radius:50%;background:var(--bg-elev,#e8edf5);border:2px solid var(--border,#d9dfeb)}
.avatar-editor .account-crop:active{cursor:grabbing}.avatar-editor .account-crop[aria-disabled=true]{cursor:default}.avatar-editor :focus-visible{outline:2px solid var(--accent,#526dc4);outline-offset:3px}
.avatar-editor .avatar-hint{margin:0;text-align:center;color:var(--text-muted,#656b78);font-size:.85em}.avatar-editor .avatar-tools{display:flex;align-items:center;justify-content:center;gap:16px}.avatar-editor output{min-width:4ch;text-align:center;font-variant-numeric:tabular-nums}
.avatar-editor button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:44px;min-height:44px;padding:8px 12px;border:1px solid var(--border,#ddd);border-radius:8px;background:var(--bg-elev,#f7f8fa);color:inherit;font:inherit;cursor:pointer}.avatar-editor button:disabled{opacity:.5;cursor:default}.avatar-editor button:hover:not(:disabled){background:var(--bg-hover,#e8edf5)}.avatar-editor button svg{width:20px;height:20px;flex:none}
`;
