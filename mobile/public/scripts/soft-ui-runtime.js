(function () {
  const style = document.createElement('style');
  style.id = 'mindstellar-soft-ui';
  style.textContent = `
:root {
  --soft-surface: var(--bg-card);
  --soft-surface-raised: var(--bg-soft,var(--bg-card));
  --soft-surface-tint: var(--accent-soft);
  --soft-line: var(--border);
  --soft-line-light: var(--border);
  --soft-shadow: 0 10px 28px rgba(88, 68, 37, .055), 0 2px 7px rgba(88, 68, 37, .035);
  --soft-shadow-hover: 0 14px 32px rgba(88, 68, 37, .10), 0 3px 9px rgba(88, 68, 37, .05);
  --soft-radius-panel: 24px;
  --soft-radius-card: 18px;
  --soft-radius-control: 14px;
  --soft-radius-pill: 999px;
  --soft-ease: cubic-bezier(.22, .8, .32, 1);
  --soft-duration: 180ms;
}

body {
  background:var(--bg) !important;
  letter-spacing:.005em;
}

.topbar {
  min-height:94px;
  padding:14px 28px !important;
  background:color-mix(in srgb, var(--bg-card) 90%, transparent) !important;
  border-bottom:1px solid var(--soft-line) !important;
  box-shadow:0 4px 20px rgba(88, 68, 37, .025);
}
.brand-settings-button, .settings-inline-voice-test, .page-card-default, .settings-card-action {
  border-radius:var(--soft-radius-pill) !important;
  transition:transform var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease) !important;
}
.nav-tabs {
  padding:5px !important;
  gap:3px !important;
  background:color-mix(in srgb, var(--bg-card) 76%, transparent) !important;
  border:0 !important;
  border-radius:22px !important;
  box-shadow:0 5px 18px rgba(80, 61, 34, .045);
}
.nav-tab {
  min-height:56px !important;
  border:0 !important;
  border-radius:16px !important;
  color:var(--text-muted) !important;
  transition:transform var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease), color var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease) !important;
}
.nav-tab::after { display:none !important; }
.nav-tab:hover { background:color-mix(in srgb, var(--bg-card) 70%, transparent) !important; transform:translateY(-1px); }
.nav-tab.active { background:var(--soft-surface) !important; color:var(--accent-ink) !important; box-shadow:0 3px 10px rgba(80, 61, 34, .07) !important; }
.status-bar { gap:8px !important; }
.stat-chip {
  min-height:38px;
  padding:6px 12px !important;
  background:color-mix(in srgb, var(--bg-card) 72%, transparent) !important;
  border:1px solid var(--soft-line) !important;
  border-radius:var(--soft-radius-control) !important;
  box-shadow:none !important;
}
.countdown-bar, .daily-greeting, .alert-bar {
  background:color-mix(in srgb, var(--bg-card) 66%, transparent) !important;
  border-color:var(--soft-line-light) !important;
}

.card, .report-card, .settings-workspace, .modal, .import-modal {
  background:var(--soft-surface) !important;
  border:1px solid var(--soft-line-light) !important;
  border-radius:var(--soft-radius-panel) !important;
  box-shadow:var(--soft-shadow) !important;
}
.card { padding:22px !important; }
.card-title, .report-section-title { border-color:var(--soft-line-light) !important; }
.card-title { padding-bottom:12px !important; }
.layout, .report-shell { gap:20px !important; }

.btn, button:not(.nav-tab):not(.settings-section-nav button):not(.timetable-v2-management-nav button) {
  border-radius:var(--soft-radius-control) !important;
  transition:transform var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease), color var(--soft-duration) var(--soft-ease), border-color var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease) !important;
}
.btn {
  border-color:var(--soft-line) !important;
  background:color-mix(in srgb, var(--bg-card) 88%, transparent) !important;
  box-shadow:0 2px 5px rgba(88,68,37,.025) !important;
}
.btn:hover, .timetable-v2-button:hover { transform:translateY(-1px) !important; box-shadow:0 6px 14px rgba(88,68,37,.09) !important; }
.btn:active, .timetable-v2-button:active, .soft-press { transform:scale(.975) !important; }
.btn-primary { background:var(--accent) !important; border-color:var(--accent) !important; color:var(--on-accent) !important; }
.btn-primary:hover { filter:saturate(1.05) brightness(.98); }
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline:3px solid color-mix(in srgb, var(--accent) 20%, transparent) !important;
  outline-offset:2px !important;
}

input, select, textarea, .report-controls select, .report-controls input, .modal textarea, .modal input[type="text"], .modal input[type="number"], .modal input[type="date"], .modal select {
  background:var(--bg-card) !important;
  border:1px solid var(--soft-line) !important;
  border-radius:var(--soft-radius-control) !important;
  box-shadow:inset 0 1px 1px rgba(88,68,37,.02) !important;
  transition:border-color var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease) !important;
}
input:hover, select:hover, textarea:hover { border-color:color-mix(in srgb, var(--accent) 32%, transparent) !important; }
input:focus, select:focus, textarea:focus { background:var(--bg-card) !important; border-color:var(--accent) !important; box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 10%, transparent) !important; }

.pomodoro { overflow:hidden; }
.pomo-mode, .timer-mode-tabs, .report-controls { border-color:var(--soft-line-light) !important; border-radius:var(--soft-radius-pill) !important; }
.pomo-mode button { border-radius:var(--soft-radius-pill) !important; border:0 !important; }
.pomo-mode button.active { border-radius:var(--soft-radius-pill) !important; box-shadow:0 3px 10px color-mix(in srgb, var(--accent) 20%, transparent); }
.pomo-controls .btn { min-width:92px; border-radius:var(--soft-radius-pill) !important; }
.pomo-timer { letter-spacing:-4px; }

.report-card { padding:26px !important; }
.report-controls { gap:10px !important; }
.report-section { padding:17px 0; border-bottom:1px solid var(--soft-line-light); }
.report-section:last-child { border-bottom:0; }
.report-text-block, .report-stat, .report-summary-card { border-radius:var(--soft-radius-card) !important; }

.modal-backdrop { background:rgba(38,31,22,.27) !important; backdrop-filter:blur(5px); }
.modal { padding:24px !important; max-height:calc(100vh - 40px); overflow:auto; }
.modal-actions { gap:9px !important; }
.toast { border-radius:var(--soft-radius-pill) !important; box-shadow:var(--soft-shadow-hover) !important; }

.settings-workspace {
  grid-template-columns:222px minmax(0,1fr) !important;
  overflow:hidden;
}
body.has-workspace-navigation .settings-workspace { grid-template-columns:minmax(0,1fr) !important; }
.settings-sidebar { background:var(--bg-soft,var(--bg-card)) !important; border-right:0 !important; padding:20px 14px !important; }
.settings-section-nav { gap:5px !important; }
.settings-section-nav button {
  border:0 !important;
  border-radius:var(--soft-radius-control) !important;
  background:transparent !important;
  min-height:47px;
  transition:transform var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease), color var(--soft-duration) var(--soft-ease) !important;
}
.settings-section-nav button:hover { background:color-mix(in srgb, var(--bg-card) 66%, transparent) !important; transform:translateX(2px); }
.settings-section-nav button.active { background:var(--soft-surface) !important; box-shadow:0 4px 12px rgba(88,68,37,.045); }
.settings-workspace-content { padding:34px 38px !important; }
.settings-page-card, .settings-plugin-card, .settings-other-card { border-radius:var(--soft-radius-card) !important; border-color:var(--soft-line) !important; box-shadow:none !important; }

/* Timetable management deliberately mirrors the settings workspace: lightweight navigation, one quiet content surface. */
.timetable-v2 { max-width:1180px !important; padding:22px 20px 34px !important; }
.timetable-v2-toolbar {
  padding:22px 26px !important;
  background:var(--soft-surface) !important;
  border:1px solid var(--soft-line-light) !important;
  border-radius:var(--soft-radius-panel) !important;
  box-shadow:var(--soft-shadow) !important;
}
.timetable-v2-weekbar {
  border:0 !important;
  border-radius:var(--soft-radius-pill) !important;
  background:color-mix(in srgb, var(--bg-card) 72%, transparent) !important;
  box-shadow:none !important;
  padding:8px 11px !important;
}
.timetable-v2-grid { border:0 !important; border-radius:var(--soft-radius-panel) !important; overflow:hidden; box-shadow:var(--soft-shadow); }
.timetable-v2-grid > div { border-color:var(--soft-line-light) !important; }
.timetable-v2-card { border-radius:11px !important; border-left-width:3px !important; background:var(--bg-card) !important; transition:transform var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease), background var(--soft-duration) var(--soft-ease) !important; }
.timetable-v2-card:hover { transform:translateY(-1px); background:var(--bg-card) !important; box-shadow:0 5px 10px rgba(88,68,37,.08); }
.timetable-v2-management {
  grid-template-columns:202px minmax(0,1fr) !important;
  min-height:560px !important;
  margin-top:16px !important;
  background:transparent !important;
  border:0 !important;
  box-shadow:none !important;
}
.timetable-v2-management-nav {
  padding:18px 12px !important;
  border:0 !important;
  background:transparent !important;
}
.timetable-v2-management-nav .timetable-v2-button {
  min-height:46px !important;
  margin:0 0 5px !important;
  padding:10px 13px !important;
  border:0 !important;
  border-radius:var(--soft-radius-control) !important;
  background:transparent !important;
  color:var(--text-muted) !important;
  box-shadow:none !important;
}
.timetable-v2-management-nav .timetable-v2-button:hover { background:color-mix(in srgb, var(--bg-card) 65%, transparent) !important; transform:translateX(2px) !important; }
.timetable-v2-management-nav .timetable-v2-button.active { background:var(--soft-surface) !important; color:var(--accent-ink) !important; box-shadow:0 4px 13px rgba(88,68,37,.055) !important; }
.timetable-v2-management-main {
  padding:31px 34px !important;
  background:var(--soft-surface) !important;
  border:1px solid var(--soft-line-light) !important;
  border-radius:var(--soft-radius-panel) !important;
  box-shadow:var(--soft-shadow) !important;
}
.timetable-v2-button { border-radius:var(--soft-radius-control) !important; border-color:var(--soft-line) !important; background:color-mix(in srgb, var(--bg-card) 90%, transparent) !important; }
.timetable-v2-button.active { background:var(--accent) !important; border-color:var(--accent) !important; color:var(--on-accent) !important; }
.timetable-v2-plan, .timetable-v2-card-row, .timetable-v2-panel {
  border:1px solid var(--soft-line-light) !important;
  border-radius:var(--soft-radius-card) !important;
  background:var(--bg-card) !important;
  box-shadow:none !important;
}
.timetable-v2-plan { padding:14px 15px !important; transition:transform var(--soft-duration) var(--soft-ease), box-shadow var(--soft-duration) var(--soft-ease), border-color var(--soft-duration) var(--soft-ease) !important; }
.timetable-v2-plan:hover { transform:translateY(-1px); border-color:color-mix(in srgb, var(--accent) 28%, transparent) !important; box-shadow:0 7px 17px rgba(88,68,37,.055) !important; }
.timetable-v2-plan.selected { border-left:1px solid var(--soft-line-light) !important; outline:2px solid color-mix(in srgb, var(--accent) 35%, transparent); outline-offset:-2px; }
.timetable-v2-plan-actions { gap:7px !important; }
.timetable-v2-icon-button { width:31px; height:31px; display:grid; place-items:center; border-radius:var(--soft-radius-pill) !important; background:var(--accent-soft) !important; }
.timetable-v2-icon-button:hover { background:color-mix(in srgb, var(--accent) 10%, transparent) !important; color:var(--accent-ink) !important; }
.timetable-v2-panel { padding:20px !important; }
.timetable-v2-form { gap:15px !important; }
.timetable-v2-timeline-row { border-color:var(--soft-line-light) !important; }
.timetable-v2-week-grid button { border-radius:11px !important; }
.timetable-v2-badge { border-radius:var(--soft-radius-pill) !important; padding:3px 8px !important; }

@media (max-width: 820px) {
  .topbar { min-height:auto; padding:12px 16px !important; }
  .settings-workspace { grid-template-columns:1fr !important; border-radius:20px !important; }
  .settings-sidebar { padding:8px !important; }
  .settings-section-nav button { min-height:42px; border-radius:var(--soft-radius-pill) !important; }
  .settings-workspace-content { padding:22px 16px !important; }
  .timetable-v2 { padding:14px 12px 28px !important; }
  .timetable-v2-management { grid-template-columns:1fr !important; min-height:auto !important; }
  .timetable-v2-management-nav { display:flex !important; gap:5px !important; overflow-x:auto; padding:8px 2px 12px !important; }
  .timetable-v2-management-nav .timetable-v2-button { width:auto !important; flex:0 0 auto; margin:0 !important; border-radius:var(--soft-radius-pill) !important; }
  .timetable-v2-management-main { padding:22px 16px !important; border-radius:20px !important; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior:auto !important; transition-duration:.01ms !important; animation-duration:.01ms !important; animation-iteration-count:1 !important; }
}
/* Legacy inline labels retain their hierarchy at the selected base size. */
body [style*="font-size:8px"],body [style*="font-size: 8px"]{font-size:calc(8px * var(--appearance-font-scale,1))!important}
body [style*="font-size:9px"],body [style*="font-size: 9px"]{font-size:calc(9px * var(--appearance-font-scale,1))!important}
body [style*="font-size:10px"],body [style*="font-size: 10px"]{font-size:calc(10px * var(--appearance-font-scale,1))!important}
body [style*="font-size:11px"],body [style*="font-size: 11px"]{font-size:calc(11px * var(--appearance-font-scale,1))!important}
body [style*="font-size:12px"],body [style*="font-size: 12px"]{font-size:calc(12px * var(--appearance-font-scale,1))!important}
body [style*="font-size:13px"],body [style*="font-size: 13px"]{font-size:calc(13px * var(--appearance-font-scale,1))!important}
body [style*="font-size:14px"],body [style*="font-size: 14px"]{font-size:calc(14px * var(--appearance-font-scale,1))!important}
body [style*="font-size:15px"],body [style*="font-size: 15px"]{font-size:calc(15px * var(--appearance-font-scale,1))!important}
body [style*="font-size:16px"],body [style*="font-size: 16px"]{font-size:calc(16px * var(--appearance-font-scale,1))!important}
body [style*="font-size:17px"],body [style*="font-size: 17px"]{font-size:calc(17px * var(--appearance-font-scale,1))!important}
body [style*="font-size:18px"],body [style*="font-size: 18px"]{font-size:calc(18px * var(--appearance-font-scale,1))!important}
body [style*="font-size:19px"],body [style*="font-size: 19px"]{font-size:calc(19px * var(--appearance-font-scale,1))!important}
body [style*="font-size:20px"],body [style*="font-size: 20px"]{font-size:calc(20px * var(--appearance-font-scale,1))!important}
body [style*="font-size:21px"],body [style*="font-size: 21px"]{font-size:calc(21px * var(--appearance-font-scale,1))!important}
body [style*="font-size:22px"],body [style*="font-size: 22px"]{font-size:calc(22px * var(--appearance-font-scale,1))!important}
body [style*="font-size:23px"],body [style*="font-size: 23px"]{font-size:calc(23px * var(--appearance-font-scale,1))!important}
body [style*="font-size:24px"],body [style*="font-size: 24px"]{font-size:calc(24px * var(--appearance-font-scale,1))!important}
body [style*="font-size:25px"],body [style*="font-size: 25px"]{font-size:calc(25px * var(--appearance-font-scale,1))!important}
body [style*="font-size:26px"],body [style*="font-size: 26px"]{font-size:calc(26px * var(--appearance-font-scale,1))!important}
body [style*="font-size:27px"],body [style*="font-size: 27px"]{font-size:calc(27px * var(--appearance-font-scale,1))!important}
body [style*="font-size:28px"],body [style*="font-size: 28px"]{font-size:calc(28px * var(--appearance-font-scale,1))!important}
body [style*="font-size:29px"],body [style*="font-size: 29px"]{font-size:calc(29px * var(--appearance-font-scale,1))!important}
body [style*="font-size:30px"],body [style*="font-size: 30px"]{font-size:calc(30px * var(--appearance-font-scale,1))!important}
body [style*="font-size:31px"],body [style*="font-size: 31px"]{font-size:calc(31px * var(--appearance-font-scale,1))!important}
body [style*="font-size:32px"],body [style*="font-size: 32px"]{font-size:calc(32px * var(--appearance-font-scale,1))!important}
body [style*="font-size:33px"],body [style*="font-size: 33px"]{font-size:calc(33px * var(--appearance-font-scale,1))!important}
body [style*="font-size:34px"],body [style*="font-size: 34px"]{font-size:calc(34px * var(--appearance-font-scale,1))!important}
body [style*="font-size:35px"],body [style*="font-size: 35px"]{font-size:calc(35px * var(--appearance-font-scale,1))!important}
body [style*="font-size:36px"],body [style*="font-size: 36px"]{font-size:calc(36px * var(--appearance-font-scale,1))!important}
body [style*="font-size:37px"],body [style*="font-size: 37px"]{font-size:calc(37px * var(--appearance-font-scale,1))!important}
body [style*="font-size:38px"],body [style*="font-size: 38px"]{font-size:calc(38px * var(--appearance-font-scale,1))!important}
body [style*="font-size:39px"],body [style*="font-size: 39px"]{font-size:calc(39px * var(--appearance-font-scale,1))!important}
body [style*="font-size:40px"],body [style*="font-size: 40px"]{font-size:calc(40px * var(--appearance-font-scale,1))!important}
body [style*="font-size:41px"],body [style*="font-size: 41px"]{font-size:calc(41px * var(--appearance-font-scale,1))!important}
body [style*="font-size:42px"],body [style*="font-size: 42px"]{font-size:calc(42px * var(--appearance-font-scale,1))!important}
body [style*="font-size:43px"],body [style*="font-size: 43px"]{font-size:calc(43px * var(--appearance-font-scale,1))!important}
body [style*="font-size:44px"],body [style*="font-size: 44px"]{font-size:calc(44px * var(--appearance-font-scale,1))!important}
body [style*="font-size:45px"],body [style*="font-size: 45px"]{font-size:calc(45px * var(--appearance-font-scale,1))!important}
body [style*="font-size:46px"],body [style*="font-size: 46px"]{font-size:calc(46px * var(--appearance-font-scale,1))!important}
body [style*="font-size:47px"],body [style*="font-size: 47px"]{font-size:calc(47px * var(--appearance-font-scale,1))!important}
body [style*="font-size:48px"],body [style*="font-size: 48px"]{font-size:calc(48px * var(--appearance-font-scale,1))!important}
body [style*="font-size:49px"],body [style*="font-size: 49px"]{font-size:calc(49px * var(--appearance-font-scale,1))!important}
body [style*="font-size:50px"],body [style*="font-size: 50px"]{font-size:calc(50px * var(--appearance-font-scale,1))!important}
body [style*="font-size:51px"],body [style*="font-size: 51px"]{font-size:calc(51px * var(--appearance-font-scale,1))!important}
body [style*="font-size:52px"],body [style*="font-size: 52px"]{font-size:calc(52px * var(--appearance-font-scale,1))!important}
body [style*="font-size:53px"],body [style*="font-size: 53px"]{font-size:calc(53px * var(--appearance-font-scale,1))!important}
body [style*="font-size:54px"],body [style*="font-size: 54px"]{font-size:calc(54px * var(--appearance-font-scale,1))!important}
body [style*="font-size:55px"],body [style*="font-size: 55px"]{font-size:calc(55px * var(--appearance-font-scale,1))!important}
body [style*="font-size:56px"],body [style*="font-size: 56px"]{font-size:calc(56px * var(--appearance-font-scale,1))!important}
body [style*="font-size:57px"],body [style*="font-size: 57px"]{font-size:calc(57px * var(--appearance-font-scale,1))!important}
body [style*="font-size:58px"],body [style*="font-size: 58px"]{font-size:calc(58px * var(--appearance-font-scale,1))!important}
body [style*="font-size:59px"],body [style*="font-size: 59px"]{font-size:calc(59px * var(--appearance-font-scale,1))!important}
body [style*="font-size:60px"],body [style*="font-size: 60px"]{font-size:calc(60px * var(--appearance-font-scale,1))!important}
body [style*="font-size:61px"],body [style*="font-size: 61px"]{font-size:calc(61px * var(--appearance-font-scale,1))!important}
body [style*="font-size:62px"],body [style*="font-size: 62px"]{font-size:calc(62px * var(--appearance-font-scale,1))!important}
body [style*="font-size:63px"],body [style*="font-size: 63px"]{font-size:calc(63px * var(--appearance-font-scale,1))!important}
body [style*="font-size:64px"],body [style*="font-size: 64px"]{font-size:calc(64px * var(--appearance-font-scale,1))!important}
`;
  (document.head || document.documentElement).appendChild(style);

  const interactive = 'button, a, .card, .settings-page-card, .settings-plugin-card, .timetable-v2-plan, .timetable-v2-card';
  document.addEventListener('pointerdown', event => {
    const target = event.target.closest(interactive);
    if (!target) return;
    target.classList.add('soft-press');
    const release = () => target.classList.remove('soft-press');
    window.addEventListener('pointerup', release, { once: true });
    window.addEventListener('pointercancel', release, { once: true });
  }, { passive: true });
}());
