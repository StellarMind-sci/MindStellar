import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {startChrome} from './helpers/chrome-browser.mjs';

test('demo file supports card editing, plan isolation, recurrence and timeline controls', { timeout: 45000 }, async () => {
  const browser=await startChrome();
  const {call,run,exceptions}=browser;
  try {
    const capture = async name => {
      if (!process.env.DEMO_SCREENSHOTS) return;
      await new Promise(r => setTimeout(r, 260));
      const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(new URL('../demos/timetable-revision-' + name + '.png', import.meta.url), Buffer.from(shot.data, 'base64'));
    };
    await call('Runtime.enable');
    await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await call('Page.navigate', { url: new URL('../demos/timetable-layout-demo.html', import.meta.url).href });
    for (let n = 0; n < 50; n++) { if (await run('document.readyState === "complete"')) break; await new Promise(r => setTimeout(r, 100)); }
    assert.ok(await run('!!document.querySelector(".course")'), 'File URL must render cards without server flags');
    assert.ok(await run('!!document.querySelector("#plan-manager")'), 'Title must open timetable management');
    await capture('desktop');
    await run('document.querySelector("#plan-manager").click()');
    assert.equal(await run('document.querySelector("#drawer").open'), true);
    await run('document.querySelector("[data-section=cards]").click()');
    assert.ok(await run('document.querySelectorAll(".card-tile").length > 0'), 'Settings lists existing cards');
    await capture('cards');
    await run('document.querySelector(".card-tile").click()');
    assert.ok(await run('document.querySelector("#panel").textContent.includes("授课教师")'), 'Details contain full information');
    await run('document.querySelector("[data-edit-card]").click()');
    await run('document.querySelector("#card-form [name=name]").value = "验收编辑课程"; document.querySelector("#card-form [name=teacher]").value = "测试教师"; document.querySelector("#card-form [name=showTeacher]").checked = true; document.querySelector("#card-form").requestSubmit()');
    assert.ok(await run('document.querySelector("#table-body").textContent.includes("验收编辑课程")'));
    assert.ok(await run('document.querySelector("#table-body").textContent.includes("测试教师")'));
    await run('document.querySelector("[data-course=architecture]").click(); document.querySelector("[data-edit-card]").click(); document.querySelector("#card-form [name=showTeacher]").checked=false; document.querySelector("#card-form [name=weeks]").value="3,5"; document.querySelector("#card-form").requestSubmit()');
    assert.equal(await run('document.querySelector("[data-course=architecture]").classList.contains("ghost")'), true, 'Editing recurrence must change visible state');
    await run('document.querySelector("#week-range").value=3; document.querySelector("#week-range").dispatchEvent(new Event("input",{bubbles:true}))');
    assert.equal(await run('document.querySelector("[data-course=architecture]").textContent.includes("测试教师")'), false, 'Card display switches apply');
    await run('document.querySelector("#week-range").value=2; document.querySelector("#week-range").dispatchEvent(new Event("input",{bubbles:true}))');
    assert.ok(await run('document.querySelector(".course.ghost").textContent.includes("下次")'));
    const heights = await run('Array.from(document.querySelectorAll(".course:not(.ghost)")).map(e=>e.getBoundingClientRect().height)');
    assert.ok(Math.max(...heights) > Math.min(...heights) * 1.5, 'Longer cards must be visibly taller');
    await run('document.querySelector("[data-menu=create]").click()');
    assert.equal(await run('document.querySelector("#create-menu").hidden'), false);
    assert.notEqual(await run('getComputedStyle(document.querySelector("#create-menu")).animationName'), 'none', 'Menu entrance animates');
    await run('document.querySelector("[data-action=card]").click(); document.querySelector("#card-form [name=name]").value="冲突检查"; document.querySelector("#card-form [name=day]").value="1"; document.querySelector("#card-form [name=start]").value="900"; document.querySelector("#card-form [name=end]").value="930"; document.querySelector("#card-form").requestSubmit()');
    assert.ok(await run('document.querySelector("#form-error").textContent.includes("冲突")'), 'Overlapping current cards cannot be saved');
    await run('document.querySelector("#card-form [name=day]").value="6"; document.querySelector("#card-form [name=name]").value="新增安排"; document.querySelector("#card-form").requestSubmit()');
    assert.ok(await run('document.querySelector("#table-body").textContent.includes("新增安排")'), 'New card persists in the demo');
    await run('document.querySelector("#week-range").value=20; document.querySelector("#week-range").dispatchEvent(new Event("input",{bubbles:true}))');
    assert.equal(await run('document.querySelectorAll(".course").length'), 0, 'Ended cards disappear');
    await run('document.querySelector("#week-range").value=2; document.querySelector("#week-range").dispatchEvent(new Event("input",{bubbles:true})); document.querySelector("#plan-manager").click(); document.querySelector("[data-select=exam]").click(); document.querySelector("#close").click()');
    assert.equal(await run('document.querySelector("#table-body").textContent.includes("验收编辑课程")'), false, 'Plans must not share cards');
    await run('document.querySelector("#plan-manager").click(); document.querySelector("[data-select=autumn]").click(); document.querySelector("#close").click(); document.querySelector("#timeline").click()');
    const before = await run('document.querySelectorAll(".slot").length');
    await capture('timeline');
    await run('document.querySelector("[data-insert-slot]").click()');
    assert.equal(await run('document.querySelectorAll(".slot").length'), before + 1);
    await run('document.querySelectorAll("[data-delete-slot]")[1].click()');
    assert.equal(await run('document.querySelectorAll(".slot").length'), before);
    await run('document.querySelector(".slot [data-start]").value="810"; document.querySelector("#timeline-form").requestSubmit()');
    assert.equal(await run('document.querySelector("#drawer").open'), false);
    assert.ok(await run('document.querySelector("#table-body").textContent.includes("08:10")'));
    await run('document.querySelector("#timeline").click(); document.querySelector(".slot [data-start]").value="2500"; document.querySelector("#timeline-form").requestSubmit()');
    assert.equal(await run('document.querySelector("#drawer").open'), true, 'Invalid time must prevent save');
    await run('document.querySelector(".slot [data-start]").value="08:10"; document.querySelectorAll(".slot")[1].querySelector("[data-start]").value="815"; document.querySelector("#timeline-form").requestSubmit()');
    assert.ok(await run('document.querySelector("#form-error").textContent.includes("重叠")'), 'Overlapping time slots cannot be saved');
    await run('document.querySelectorAll(".slot")[1].querySelector("[data-start]").value="900"; document.querySelector(".slot .native-time").value="08:05"; document.querySelector(".slot .native-time").dispatchEvent(new Event("change",{bubbles:true}))');
    assert.equal(await run('document.querySelector(".slot [data-start]").value'), '08:05', 'Time picker writes to keyboard-editable field');
    await run('document.querySelector("#close").click()');
    await new Promise(r => setTimeout(r, 220));
    await run('document.querySelector("[data-action=plan]").click(); document.querySelector("#plan-form [name=name]").value="空白验收表"; document.querySelector("#plan-form").requestSubmit()');
    assert.equal(await run('document.querySelector("#plan-title").textContent'), '空白验收表');
    assert.equal(await run('document.querySelectorAll(".course").length'), 0, 'New plans start empty');
    await run('document.querySelector("#plan-manager").click(); document.querySelector("[data-select=autumn]").click(); document.querySelector("#close").click()');
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.equal(await run('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Mobile page must not overflow');
    await new Promise(r => setTimeout(r, 200));
    await capture('mobile');
    await run('document.querySelector("#timeline").click()');
    assert.equal(await run('document.querySelector("#drawer").scrollWidth <= document.querySelector("#drawer").clientWidth'), true, 'Mobile drawer must not overflow');
    assert.deepEqual(exceptions, [], 'No browser runtime exceptions');
    await run('document.querySelector("#close").click()');
    await new Promise(r => setTimeout(r, 200));
    for (const [name, start, end] of [['短卡一', '1200', '1201'], ['短卡二', '1201', '1203']]) {
      await run('document.querySelector("[data-action=card]").click()');
      await run('document.querySelector("#card-form [name=name]").value=' + JSON.stringify(name) + '; document.querySelector("#card-form [name=day]").value="6"; document.querySelector("#card-form [name=start]").value=' + JSON.stringify(start) + '; document.querySelector("#card-form [name=end]").value=' + JSON.stringify(end) + '; document.querySelector("#card-form").requestSubmit()');
    }
    const shortBounds = await run('Array.from(document.querySelectorAll(".course")).filter(e=>e.textContent.startsWith("短卡")).map(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}})');
    assert.equal(shortBounds.length, 2);
    assert.ok(Math.abs(shortBounds[0].height - 1.7) < .05, 'One-minute card must be 1.7px, not padding height');
    assert.ok(Math.abs(shortBounds[1].height - 3.4) < .05, 'Two-minute card must be twice as tall');
    assert.ok(shortBounds[0].bottom <= shortBounds[1].top + .02, 'Adjacent short cards must not cover each other');
  } finally {
    await browser.close();
  }
});
