var MindStellarAcademicPageReader = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/academic-page-reader.mjs
  var academic_page_reader_exports = {};
  __export(academic_page_reader_exports, {
    read: () => read
  });

  // ../web/academic-bridge/schools.mjs
  var ACADEMIC_SCHOOLS = [{
    id: "ahnu",
    name: "\u5B89\u5FBD\u5E08\u8303\u5927\u5B66",
    origin: "https://jw.ahnu.edu.cn",
    route: "/student/for-std/course-table",
    dataPath: "/student/for-std/course-table/get-data",
    bizTypeId: 2,
    adapterId: "eams-course-table",
    adapterVersion: "1.0.0",
    scope: "\u672C\u79D1\u751F\u8BFE\u8868 / \u82B1\u6D25\u6821\u533A / 2026-2027-1",
    verification: { status: "real-workflow-verified", date: "2026-11-03", fullWorkflow: true, platform: "Chrome / Windows / \u672C\u673A HTTP" }
  }];
  function schoolForUrl(value) {
    try {
      const u = new URL(value);
      return ACADEMIC_SCHOOLS.find((s) => u.origin === s.origin && (u.pathname === s.route || u.pathname === s.route + "/")) || null;
    } catch {
      return null;
    }
  }

  // ../web/academic-bridge/systems.mjs
  var ACADEMIC_SYSTEMS = [{ id: "eams-course-table", version: "1.0.0", route: "/student/for-std/course-table", status: "schema-verified", fixture: "academic-ahnu-sanitized.json" }];
  function systemForUrl(value) {
    const school = schoolForUrl(value);
    if (school) return school;
    try {
      const u = new URL(value);
      if (u.protocol !== "https:" || u.username || u.password) return null;
      const system = ACADEMIC_SYSTEMS.find((s) => [s.route, s.route + "/"].includes(u.pathname));
      if (!system) return null;
      return { id: "generic-eams", name: "EAMS \u8BFE\u8868", origin: u.origin, route: system.route, dataPath: system.route + "/get-data", bizTypeId: 2, adapterId: system.id, adapterVersion: system.version, verification: { status: "candidate-unverified", fullWorkflow: false } };
    } catch {
      return null;
    }
  }

  // ../web/academic-bridge/collect-eams.mjs
  async function collectEams(config) {
    const fail = (error) => ({ error });
    if (location.origin !== config.origin || ![config.route, config.route + "/"].includes(location.pathname)) return fail("\u8BF7\u5148\u767B\u5F55\u5E76\u6253\u5F00\u4E2A\u4EBA\u8BFE\u8868\u9875\u9762");
    const semesterId = document.querySelector("#allSemesters")?.value;
    if (!/^\d+$/.test(semesterId || "")) return fail("\u672A\u8BFB\u5230\u5F53\u524D\u5B66\u671F\uFF0C\u8BF7\u6253\u5F00\u4E2A\u4EBA\u8BFE\u8868\u5E76\u9009\u62E9\u5B66\u671F");
    const url = new URL(config.dataPath, location.origin);
    if (url.origin !== location.origin || url.pathname !== config.route + "/get-data") return fail("\u6559\u52A1\u5730\u5740\u914D\u7F6E\u65E0\u6548");
    url.searchParams.set("bizTypeId", String(config.bizTypeId));
    url.searchParams.set("semesterId", semesterId);
    const signal = AbortSignal.timeout(45e3);
    let text;
    try {
      const response = await fetch(url.href, { credentials: "same-origin", redirect: "error", cache: "no-store", signal });
      if (response.status === 401 || response.status === 403 || response.redirected) return fail("\u6559\u52A1\u7CFB\u7EDF\u62D2\u7EDD\u8BFB\u53D6\uFF0C\u8BF7\u5728\u5B66\u6821\u9875\u9762\u91CD\u65B0\u767B\u5F55\u540E\u91CD\u8BD5");
      if (!response.ok) return fail("\u5B66\u6821\u6682\u65F6\u65E0\u6CD5\u8FD4\u56DE\u8BFE\u8868\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      if (!response.headers.get("content-type")?.includes("json")) return fail("\u6559\u52A1\u7CFB\u7EDF\u8FD4\u56DE\u4E86\u7F51\u9875\uFF0C\u8BF7\u786E\u8BA4\u767B\u5F55\u72B6\u6001\u540E\u91CD\u8BD5");
      text = await response.text();
    } catch {
      if (signal.aborted) return fail("\u6559\u52A1\u7CFB\u7EDF\u54CD\u5E94\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      return fail("\u65E0\u6CD5\u8FDE\u63A5\u6559\u52A1\u7CFB\u7EDF\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u548C\u6559\u52A1\u9875\u9762\u540E\u91CD\u8BD5");
    }
    if (text.length > 5e6) return fail("\u8BFE\u8868\u6570\u636E\u8FC7\u5927\uFF0C\u8BF7\u53EA\u663E\u793A\u4E00\u4E2A\u5B66\u671F");
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return fail("\u5B66\u6821\u8FD4\u56DE\u7684\u8BFE\u8868\u683C\u5F0F\u5F02\u5E38\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    }
    const vm = data?.studentTableVm;
    if (!vm || !Array.isArray(vm.activities) || !Array.isArray(data.lessonIds) || !Array.isArray(data.lessons)) return fail("\u5B66\u6821\u63A5\u53E3\u5DF2\u53D8\u5316\uFF0C\u8BF7\u4F7F\u7528\u6587\u4EF6\u5BFC\u5165\u5E76\u63D0\u4F9B\u8131\u654F\u6837\u672C");
    if (String(document.querySelector("#allSemesters")?.value) !== semesterId) return fail("\u8BFB\u53D6\u671F\u95F4\u5B66\u671F\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6");
    const semester = data.lessons.find((l) => String(l?.semester?.id) === semesterId)?.semester;
    if (!semester || data.lessons.some((l) => String(l?.semester?.id) !== semesterId)) return fail("\u672A\u80FD\u786E\u8BA4\u8BFE\u8868\u6240\u5C5E\u5B66\u671F\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6");
    if (!vm.id) return fail("\u672A\u80FD\u786E\u8BA4\u8BFE\u8868\u6765\u6E90\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u540E\u8BFB\u53D6");
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(config.origin + "|" + vm.id));
    const accountKey = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return {
      schema: "mindstellar.academic.capture.v2",
      adapterId: config.adapterId,
      adapterVersion: config.adapterVersion,
      schoolId: config.id,
      source: { origin: location.origin, accountKey, semesterId, capturedAt: (/* @__PURE__ */ new Date()).toISOString() },
      semester: { id: semesterId, name: semester.nameZh || semester.code || "", startDate: semester.startDate || "", endDate: semester.endDate || "" },
      activities: vm.activities.map((a) => ({ lessonId: a.lessonId, courseName: a.courseName, weekIndexes: a.weekIndexes, room: a.room, campus: a.campus, weekday: a.weekday, startUnit: a.startUnit, endUnit: a.endUnit, ...Array.isArray(a.units) ? { units: a.units } : {}, startTime: a.startTime, endTime: a.endTime, teachers: a.teachers, lessonName: a.lessonName, lessonRemark: a.lessonRemark })),
      periods: (vm.timeTableLayout?.courseUnitList || []).map((p) => ({ index: p.indexNo, startTime: p.startTime, endTime: p.endTime })),
      lessonIds: data.lessonIds,
      attendance: data.notAttendLessonIds || []
    };
  }

  // ../web/academic-bridge/capture.mjs
  function captureTables() {
    const tables = [], blockedFrames = [];
    function walk(doc) {
      for (const table of doc.querySelectorAll("table")) {
        if (table.querySelector("table")) continue;
        const visible = table.getBoundingClientRect();
        if (!visible.width || !visible.height) continue;
        const text = table.innerText;
        if (!/(?:课程|星期|周[一二三四五六日])/.test(text)) continue;
        const clone = table.cloneNode(true);
        clone.querySelectorAll("script,style,input,textarea,select,button,iframe,object,embed").forEach((n) => n.remove());
        for (const node of [clone, ...clone.querySelectorAll("*")]) for (const attr of [...node.attributes]) if (!["rowspan", "colspan"].includes(attr.name)) node.removeAttribute(attr.name);
        const html = clone.outerHTML;
        if (html.length > 2e6) throw new Error("\u8BFE\u8868\u8FC7\u5927\uFF0C\u8BF7\u53EA\u663E\u793A\u5F53\u524D\u5B66\u671F");
        tables.push({ html, preview: text.slice(0, 180) });
      }
      for (const frame of doc.querySelectorAll("iframe,frame")) {
        try {
          if (frame.contentDocument) walk(frame.contentDocument);
          else blockedFrames.push(true);
        } catch {
          blockedFrames.push(true);
        }
      }
    }
    walk(document);
    return { schema: "mindstellar.academic.capture.v1", tables, blockedFrames: blockedFrames.length };
  }

  // src/academic-page-reader.mjs
  async function read(expected) {
    if (location.href !== expected) throw Error("\u9875\u9762\u5DF2\u8DF3\u8F6C\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8BFB\u53D6\u5F53\u524D\u9875\u3002");
    const config = systemForUrl(expected);
    if (config) return collectEams(config);
    const capture = captureTables();
    if (!capture.tables.length) throw Error(capture.blockedFrames ? "\u8BF7\u4ECE\u6559\u52A1\u7F51\u7AD9\u6253\u5F00\u8BFE\u8868\u6240\u5728\u9875\u9762\u540E\u91CD\u8BD5\u3002" : "\u672A\u8BC6\u522B\u5230\u8BFE\u8868\uFF0C\u8BF7\u8FDB\u5165\u4E2A\u4EBA\u8BFE\u8868\u6216\u9009\u62E9\u8BFE\u8868\u6587\u4EF6\u3002");
    return { schema: capture.schema, tables: capture.tables.map((table) => table.html) };
  }
  return __toCommonJS(academic_page_reader_exports);
})();
