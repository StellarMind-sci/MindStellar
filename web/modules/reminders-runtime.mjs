import {pruneHistory,HISTORY_RETENTION_OPTIONS} from "./reminders-history.mjs";
import {normalizePresentation} from "./reminders-selection.mjs";
import { normalizeReminders, processReminders, actOnOccurrence, validateRule, quietAt } from "./reminders-domain.mjs";
import { createReminderUI } from "./reminders-ui.mjs";
function initializeReminders(api) {
  const activeOccurrences = new Map();
  let disposed = false, interval, queue = Promise.resolve(), audioContext, checkedMinute = null, polling = false;
  async function unlockAudio(event) {
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      audioContext ||= new Audio();
      if (audioContext.state === "suspended" && event) await audioContext.resume();
      return audioContext.state !== "suspended" && audioContext.state !== "closed";
    } catch { return false; }
  }
  function audioWarning() { const message = "提醒声音未播放：请先点击页面以启用声音，并检查浏览器站点声音权限及设备音量。"; ui.setError(message); api.toast?.(message); }
  const clock = api.clock || Date.now, locks = api.locks || globalThis.navigator?.locks;
  const ui = createReminderUI(api, { saveRule, action, saveSettings, requestPermission, tick, mutate });
  const enqueue = (work) => {
    const result = queue.then(work, work);
    queue = result.catch(() => {
    });
    return result;
  };
  async function transact(fn) {
    return api.commit((draft) => {
      draft.reminders = normalizeReminders(draft.reminders);
      fn(draft);
      pruneHistory(draft.reminders,clock());
    });
  }
  async function locked(work, skipIfBusy = false) {
    if (locks) return locks.request("mindstellar-reminders-v1", skipIfBusy ? { ifAvailable: true } : {}, async (lock) => {
      if (!lock) return [];
      await api.syncFromStorage?.();
      return work();
    });
    if (skipIfBusy && !api.allowUnlockedScheduler) {
      ui.setSchedulerUnavailable();
      return [];
    }
    await api.syncFromStorage?.();
    return work();
  }
  async function mutate(fn) {
    await enqueue(() => locked(() => transact(fn)));
    ui.refresh();
  }
  async function saveRule(rule) {
    if(rule.presentation) rule={...rule,presentation:normalizePresentation(rule.presentation)};
    validateRule(rule);
    await mutate((s) => {
      const i = s.reminders.rules.findIndex((r) => r.id === rule.id);
      if (i < 0) s.reminders.rules.push(rule);
      else s.reminders.rules[i] = rule;
    });
    await tick();
  }
  async function saveSettings(settings) {
    if(settings.historyRetention !== undefined && !HISTORY_RETENTION_OPTIONS.some(x=>x.value===settings.historyRetention))throw Error("请选择有效的历史保留时间");
    await mutate((s) => {
      s.reminders.settings = { ...s.reminders.settings, ...settings };
    });
  }
  async function action(id, type, minutes) {
    const item = api.getState().reminders?.history?.find((x) => x.id === id) || activeOccurrences.get(id);
    if (type === "view") {
      api.openSource?.(item?.source);
      return;
    }
    await enqueue(() => locked(async () => {
      const latest = api.getState().reminders?.history?.find((x) => x.id === id) || activeOccurrences.get(id);
      const completesSource = type === "complete" && ["task", "event"].includes(latest?.source?.type);
      if (completesSource && !api.completeSourceDraft && api.completeSource) await api.completeSource(latest.source);
      await transact((s) => {
        const current = s.reminders.history.find((x) => x.id === id) || activeOccurrences.get(id);
        if (type === "complete" && ["task", "event"].includes(current?.source?.type) && api.completeSourceDraft) api.completeSourceDraft(s, current.source);
        actOnOccurrence(s, id, type, clock(), minutes, current ? {...current} : undefined);
      });
    }));
    if (type === "complete") api.refresh?.();
    ui.refresh();
  }
  async function requestPermission() {
    if(globalThis.__mindstellarPermissions?.platform==="android")return (await globalThis.__mindstellarPermissions.request()).granted?"granted":"denied";
    if (!globalThis.Notification) return "unsupported";
    try {
      return await Notification.requestPermission();
    } catch {
      return "denied";
    }
  }
  async function deliver(items) {
    if (!items.length) return;
    for(const item of items)activeOccurrences.set(item.id,item);
    if (api.deliver) {
      await api.deliver(items);
      return;
    }
    const data = normalizeReminders(api.getState().reminders);
    const visible = items.map((item) => ({ item, prefs: { ...data.settings, ...data.rules.find((r) => r.id === item.ruleId)?.presentation } })).filter((x) => !x.prefs.silent);
    if (!visible.length) return;
    const summary = visible.length > 1 || visible.some((x) => x.item.missed), first = visible.at(-1).item;
    const title = summary ? "你有 " + visible.length + " 条待处理提醒" : first.title;
    const showBanner = () => {
      if (data.settings.historyRetention === "none") {
        for (const {item} of visible) ui.banner(item.title, item, false, true);
      } else ui.banner(title, first, summary);
    };
    if (visible.some((x) => x.prefs.banner)) showBanner();
    const audible = visible.filter((x) => !quietAt(x.prefs, clock()));
    let notificationShown = false;
    if(visible.some(x=>x.prefs.system)&&globalThis.__mindstellarPermissions?.platform==='android'){
      try{notificationShown=(await globalThis.__mindstellarPermissions.show({title})).shown;}catch{}
    }else if (visible.some((x) => x.prefs.system) && globalThis.Notification?.permission === "granted") {
      try {
        const n = new Notification(title, { tag: summary ? "mindstellar-summary" : first.id, body: "打开知星提醒中心查看和处理", silent: true });
        notificationShown = true;
        n.onerror = () => { if (!disposed && !visible.some(x => x.prefs.banner)) showBanner(); };
        n.onclick = () => {
          globalThis.focus?.();
          api.openReminderCenter?.();
          if (data.settings.historyRetention === "none" && !visible.some(x => x.prefs.banner)) showBanner();
          n.close();
        };
      } catch {
      }
    }
    if (!notificationShown && visible.some(x => x.prefs.system) && !visible.some(x => x.prefs.banner)) showBanner();
    if (audible.some((x) => x.prefs.sound)) {
      try {
        if (await unlockAudio()) {
          const c = audioContext, o = c.createOscillator(), g = c.createGain();
          o.connect(g); g.connect(c.destination);
          g.gain.value = 0.06; o.frequency.value = 660;
          o.start(); o.stop(c.currentTime + 0.15);
          o.onended = () => { o.disconnect?.(); g.disconnect?.(); };
        } else audioWarning();
      } catch { audioWarning(); }
    }
    if (audible.some((x) => x.prefs.vibration)) globalThis.navigator?.vibrate?.([120, 50, 120]);
    if (audible.some((x) => x.prefs.speech) && globalThis.speechSynthesis) {
      speechSynthesis.speak(new SpeechSynthesisUtterance(title));
    }
  }
  function tick(now = clock(), event) {
    return enqueue(async () => {
      if (disposed) return [];
      if (!locks && !api.allowUnlockedScheduler) { ui.setSchedulerUnavailable(); return []; }
      try {
        return await locked(async () => {
          let items = [];
          await transact((s) => {
            items = processReminders(s, Number(now), event);
          });
          checkedMinute = Math.floor(Number(now) / 60000);
          await deliver(items);
          ui.refresh();
          return items;
        }, !event);
      } catch (error) {
        api.toast?.("提醒保存失败：" + error.message);
        ui.setError("提醒保存失败：" + error.message);
        return [];
      }
    });
  }
  function resumed() {
    if (globalThis.document?.visibilityState !== "hidden") void tick();
  }
  if (api.autoStart !== false && typeof window !== "undefined") {
    interval = setInterval(() => {
      const now = clock();
      const snoozeDue = api.getState().reminders?.pendingSnoozes?.some(x => x.until <= now) || api.getState().reminders?.history?.some(x => x.status === "snoozed" && x.snoozeUntil <= now);
      if (!polling && (Math.floor(now / 60000) !== checkedMinute || snoozeDue)) {
        polling = true;
        void tick(now).finally(() => { polling = false; });
      }
    }, 1000);
    window.addEventListener("focus", resumed);
    document.addEventListener("pointerdown", unlockAudio);
    document.addEventListener("keydown", unlockAudio);
    document.addEventListener("visibilitychange", resumed);
    queueMicrotask(() => void tick());
  }
  return { refresh: ui.refresh, saveSettings, render: ui.render, openEditor: ui.openEditor, tick, notifyEvent: (name, detail) => tick(clock(), { name, detail }), saveRule, action, dispose() {
    disposed = true;
    activeOccurrences.clear();
    clearInterval(interval);
    globalThis.window?.removeEventListener("focus", resumed);
    globalThis.document?.removeEventListener("visibilitychange", resumed);
    globalThis.document?.removeEventListener("pointerdown", unlockAudio);
    globalThis.document?.removeEventListener("keydown", unlockAudio);
    if (audioContext) void audioContext.close()?.catch?.(() => {});
    ui.dispose();
  } };
}
export {
  initializeReminders
};
