// ---------- События ----------
document.addEventListener("input", (e) => { if (e.target.matches?.("input[data-pname]")) pushState.name = e.target.value.slice(0, 30); });
document.addEventListener("change", (e) => {
  if (e.target.matches?.("input[data-pname]") && pushState.subscribed) {          // имя устройства сохраняем, когда закончили печатать
    pushState.name = e.target.value.slice(0, 30);
    (async () => { const sub = await (await pushReg())?.pushManager.getSubscription(); if (sub) await api("cgi-bin/push", { action: "update", endpoint: sub.endpoint, name: pushState.name }); })();
    return;
  }
  const t = e.target.closest?.("input[data-pq]");                                 // время тихих часов
  if (t && /^\d\d:\d\d$/.test(t.value)) { pushState.prefs = pushState.prefs || defaultPrefs(); pushState.prefs.quiet[t.dataset.pq] = t.value; savePushPrefs(); }
});

document.addEventListener("submit", (e) => {
  if (e.target.id === "setup-form") { e.preventDefault(); submitSetup(e.target); }
  if (e.target.id === "lock-form") { e.preventDefault(); submitLock(e.target); }
  if (e.target.id === "pass-form") { e.preventDefault(); submitPass(e.target); }
});

document.addEventListener("click", (e) => {
  const pu = e.target.closest("[data-push]");
  if (pu) { const v = pu.dataset.push; if (v === "enable") enablePush(); else if (v === "test") testPush(); else if (v === "disable") disablePush(); return; }
  const pf = e.target.closest("[data-pf]");
  if (pf) { pushState.prefs = pushState.prefs || defaultPrefs(); pushState.prefs.types[pf.dataset.pf] = !pushState.prefs.types[pf.dataset.pf]; render(); savePushPrefs(); return; }
  const pq = e.target.closest("button[data-pq]");
  if (pq) { pushState.prefs = pushState.prefs || defaultPrefs(); pushState.prefs.quiet.on = !pushState.prefs.quiet.on; render(); savePushPrefs(); return; }
  if (e.target.closest("[data-mark-close]")) { closeMark(); return; }
  const mn = e.target.closest("[data-mark-nav]");
  if (mn) { markStep(Number(mn.dataset.markNav)); return; }
  const mk = e.target.closest("[data-mark]");
  if (mk) { openMark(mk.dataset.mark, mk); return; }
  if (e.target.closest("[data-scr-back]")) { backScreen(); return; }
  if (e.target.closest("[data-open-rating]")) { openScreen({ t: "rating" }); return; }
  const oc = e.target.closest("[data-open-cls]");
  if (oc) { openScreen({ t: "cls", name: oc.dataset.openCls }); return; }
  const rv = e.target.closest("[data-rview]");
  if (rv) { const sc = screens[screens.length - 1]; if (sc?.t === "rating") { sc.view = rv.dataset.rview; renderScreen(); } return; }
  if (e.target.closest("[data-today]")) { goToday(); return; }
  const ob = e.target.closest("[data-open-board]");
  if (ob) { openScreen({ t: "board", name: ob.dataset.openBoard, mode: ob.dataset.bmode === "class" ? "class" : "all" }); return; }
  const documentLink = e.target.closest("[data-document]");
  if (documentLink && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    const key = documentLink.dataset.document;
    const [date, li, fi] = key.split("|");
    const file = data.days.find((day) => day.date === date)?.lessons[Number(li)]?.files?.[Number(fi)];
    if (file) {
      e.preventDefault();
      openDocument(file, key);
    }
    return;
  }
  const photo = e.target.closest("[data-photo]");
  if (photo && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
    const [date, lessonIndex, fileIndex] = photo.dataset.photo.split("|");
    const files = data.days.find((day) => day.date === date)?.lessons[Number(lessonIndex)]?.files || [];
    const images = files.filter(isImageFile);
    const index = images.indexOf(files[Number(fileIndex)]);
    if (index >= 0) {
      e.preventDefault();
      openScreen({ t: "photo", files: images, index });
    }
    return;
  }
  const photoStep = e.target.closest("[data-photo-step]");
  if (photoStep) {
    const sc = screens.at(-1), next = sc.index + Number(photoStep.dataset.photoStep);
    if (next >= 0 && next < sc.files.length) { sc.index = next; renderScreen(); }
    return;
  }
  const os = e.target.closest("[data-open-subject]");
  if (os) {
    const { openSubject: name, gradeYear, gradeTerm } = os.dataset;
    openScreen({ t: "subject", name, scope: gradeYear ? { year: gradeYear, term: Number(gradeTerm) } : null });
    return;
  }
  const ol = e.target.closest("[data-open-lesson]");
  if (ol) { openScreen({ t: "lesson", key: ol.dataset.openLesson }); return; }
  const card = e.target.closest("[data-lesson-card]");
  if (card && !e.target.closest("a, button, [role=button]")) {
    openScreen({ t: "lesson", key: card.dataset.lessonCard });
    return;
  }
  if (e.target.closest("[data-bmode-toggle]")) { const sc = screens[screens.length - 1]; if (sc?.t === "board") { sc.mode = sc.mode === "class" ? "all" : "class"; renderScreen(); } return; }
  if (e.target.closest("[data-share]")) { shareScreen(); return; }
  const shareHomework = e.target.closest("[data-share-homework]");
  if (shareHomework) {
    const day = data.days.find((entry) => entry.date === shareHomework.dataset.shareHomework);
    if (!day) return;
    const assignments = day.lessons.filter(hasHw).map((lesson) => {
      const files = (lesson.files || []).map((file) => file.url || `${file.name}.${file.ext}`);
      return [lesson.subject, noHw(lesson.homework) ? "" : lesson.homework, ...files].filter(Boolean).join("\n");
    });
    const text = [`Домашнее задание · ${dayName(day.date)}`, ...assignments].join("\n\n");
    if (navigator.share) navigator.share({ text }).catch((error) => { if (error.name !== "AbortError") copyText(text, "Задания скопированы"); });
    else copyText(text, "Задания скопированы");
    return;
  }
  const ld = e.target.closest("[data-lesson-done]");
  if (ld) { toggleHomework(ld.dataset.lessonDone); return; }
  const ch = e.target.closest("[data-copy-hw]");
  if (ch) { const [d, li] = ch.dataset.copyHw.split("|"); const l = data.days.find((x) => x.date === d)?.lessons[Number(li)]; if (l) copyText(l.homework, "Задание скопировано"); return; }
  const pa = e.target.closest("[data-pass]");
  if (pa) {
    const v = pa.dataset.pass;
    if (v === "logout") { passLogout(); return; }
    passForm = v === "cancel" ? null : v; passMsg = null; render();
    const first = document.querySelector("#pass-form input"); if (first) first.focus();
    return;
  }
  if (e.target.closest("[data-settings-close]")) {
    closeSettings();
    return;
  }
  const supportMail = e.target.closest("[data-profile-support-mail]");
  if (supportMail) {
    const topic = $("#support-topic")?.value;
    supportMail.href = "mailto:team@company.dnevnik.ru" + (topic ? `?subject=${encodeURIComponent(topic)}` : "");
    return;
  }
  const profileSection = e.target.closest("[data-profile-section]");
  if (profileSection) {
    const kind = profileSection.dataset.profileSection;
    const screen = { t: "profile", kind };
    openScreen(screen);
    if (kind === "class" && !window.__DATA__) void loadClassRoster(screen);
    if (kind === "notifications" && !pushState.loaded && !pushState.loading) loadPush();
    return;
  }
  if (e.target.closest("[data-profile-settings]")) { $("#gear").click(); return; }
  if (e.target.closest("[data-daybook-retry]")) { $("#refresh").click(); return; }
  if (e.target.closest("[data-open-homework]")) { closeSettings(() => { tab = "homework"; }); return; }
  const importantStep = e.target.closest("[data-important-step]");
  if (importantStep) {
    const list = $(".important-days"), days = [...list.children];
    const index = days.findIndex((day) => day.dataset.importantDate === importantDate);
    const day = days[index + Number(importantStep.dataset.importantStep)];
    scrollImportantDay(day);
    return;
  }
  const marksStep = e.target.closest("[data-recent-step]");
  if (marksStep) {
    const list = marksStep.closest(".important-marks").querySelector(".rstrip");
    list.scrollBy({ left: Number(marksStep.dataset.recentStep) * list.clientWidth * .8,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return;
  }
  const st = e.target.closest("[data-set]");
  if (st) {
    const key = st.dataset.set, raw = st.dataset.val, val = key === "scale" ? Number(raw) : raw;
    if (CHOICES[key]?.includes(val)) { setSetting(key, val); const y = window.scrollY; render(); window.scrollTo(0, y); }
    return;
  }
  const fl = e.target.closest("[data-flip]");
  if (fl) { setSetting(fl.dataset.flip, !settings[fl.dataset.flip]); const y = window.scrollY; render(); window.scrollTo(0, y); return; }
  if (e.target.closest("[data-clear-done]")) {
    if (!askClearDone) askClearDone = true; else { changeHomework({ action: "clear" }); askClearDone = false; }
    const y = window.scrollY; render(); window.scrollTo(0, y); return;
  }
  if (e.target.closest("[data-reset-settings]")) {
    settings = { ...DEFAULTS }; store.set("settings", settings); applySettings(); showPast = settings.showPast; askClearDone = false;
    const y = window.scrollY; render(); window.scrollTo(0, y); return;
  }
  if (e.target.closest("[data-change-login]")) { confirmStep = 1; confirmError = ""; render(); return; }
  const cf = e.target.closest("[data-confirm]");
  if (cf) {
    if (cf.dataset.confirm === "no") { closeConfirm(); return; }
    if (cf.disabled || confirmBusy) return;
    if (confirmStep === 1) startLogout(); else finishLogout();
    return;
  }
  if (e.target.matches("[data-modal-back]")) { if (markKey) { closeMark(); return; } if (!confirmBusy) closeConfirm(); return; }
  if (e.target.closest("[data-setup-cancel]")) { showSetup = false; setupMsg = null; render(); return; }
  if (e.target.closest("[data-restore]")) { restoreLogin(); return; }
  if (e.target.closest("[data-setup]")) { showSetup = !showSetup; setupMsg = null; render(); window.scrollTo(0, 0); return; }
  const gradePicker = e.target.closest("[data-grade-picker]");
  if (gradePicker) {
    openScreen({ t: "gradePicker", kind: gradePicker.dataset.gradePicker });
    ($('#screen .grade-sheet [aria-pressed="true"]') || $("#screen .grade-sheet-confirm"))?.focus({ preventScroll: true });
    return;
  }
  const gradeOption = e.target.closest("[data-grade-select]");
  if (gradeOption) {
    screens.at(-1).value = gradeOption.dataset.value;
    $('#screen [data-grade-select][aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    gradeOption.setAttribute("aria-pressed", "true");
    return;
  }
  if (e.target.closest("[data-grade-confirm]")) {
    const { kind, value } = screens.at(-1);
    if (kind === "year") yearIdx = Math.max(0, data.years.findIndex((year) => year.label === value));
    else {
      const year = data.years[yearIdx];
      termSel[year.label] = archiveTermSel[year.label] = value;
    }
    marksView = "now";
    attDay = null;
    render();
    backScreen();
    return;
  }
  if (e.target.closest("[data-grade-final]")) {
    marksView = "final";
    render();
    return;
  }
  const mv = e.target.closest("[data-mview]");
  if (mv) { enterAnim = marksView !== mv.dataset.mview; marksView = mv.dataset.mview; attDay = null; render(); return; }
  const ad = e.target.closest("[data-aday]");
  if (ad) { attDay = attDay === ad.dataset.aday ? null : ad.dataset.aday; const y0 = window.scrollY; render(); window.scrollTo(0, y0); return; }
  const at = e.target.closest("[data-aterm]");
  if (at) { const y = (data.years || [])[yearIdx]; if (y) attTerm[y.label] = at.dataset.aterm; attDay = null; render(); return; }
  const pv = e.target.closest("[data-pview]");
  if (pv) { closeSettings(() => { tab = "plan"; planView = pv.dataset.pview; }); return; }
  const filter = e.target.closest("[data-plan-filter]");
  if (filter) { planHomeworkOnly = filter.dataset.planFilter === "homework"; render(); return; }
  const yb = e.target.closest("[data-year]");
  if (yb) { yearIdx += Number(yb.dataset.year); attDay = null; render(); return; }
  const tb = e.target.closest("[data-term]");
  if (tb) {
    const year = (data.years || [])[yearIdx];
    if (year) {
      const choice = tb.dataset.term;
      archiveTermSel[year.label] = choice;
      if (choice !== "final") termSel[year.label] = choice;
    }
    render();
    return;
  }
  const tabBtn = e.target.closest("nav.tabs button");
  if (tabBtn) {
    if (profileSettingsInHistory && history.state?.profileSettings) {
      history.replaceState({}, "");
      profileSettingsInHistory = false;
    }
    if (tab === "plan" && $(".schedule-feed")) savedDiaryPosition = diaryPosition($(".schedule-feed"));
    const order = ["hw", "plan", "marks", "profile"], from = order.indexOf(tab);
    const entering = tab !== tabBtn.dataset.tab || showSettings;
    if (tabBtn.dataset.tab === "plan") planView = "days";
    enterAnim = entering; tab = tabBtn.dataset.tab; showSettings = false; askClearDone = false; render(); window.scrollTo(0, 0);
    if (entering) { const m = $("#main"); m.classList.remove("slide-l", "slide-r"); void m.offsetWidth; m.classList.add(order.indexOf(tab) >= from ? "slide-r" : "slide-l"); }
    return;
  }
  const check = e.target.closest(".strip .check");
  if (check) {
    toggleHomework(check.closest(".strip").dataset.key);
    return;
  }
  if (e.target.closest("[data-past]")) { showPast = !showPast; render(); return; }
  const head = e.target.closest("[data-toggle]");
  if (head) { head.parentElement.classList.toggle("open"); return; }
  const nav = e.target.closest("[data-nav]");
  if (nav) shiftPage(Number(nav.dataset.nav));
});

$("#gear").addEventListener("click", () => {
  if (!showSettings && tab === "profile") {
    profileScroll = window.scrollY;
    try {
      history.pushState({ profileSettings: true }, "");
      profileSettingsInHistory = true;
    } catch {}
  }
  showSettings = !showSettings; askClearDone = false; passForm = null; passMsg = null;
  render(); window.scrollTo(0, 0);
});

$("#refresh").addEventListener("click", async () => {
  const b = $("#refresh"); b.disabled = true; $("#ricon").className = "spin";
  try { await fetch("cgi-bin/refresh", { method: "POST" }); } catch {}
  setTimeout(async () => { await load(); b.disabled = false; $("#ricon").className = ""; }, 15000);
});

document.addEventListener("visibilitychange", () => { if (!document.hidden && !window.__DATA__ && !locked) load(); });
window.addEventListener("online", syncHomework);
if (!window.__DATA__) setInterval(() => { if (!document.hidden) void syncHomework(); }, 10000);
load();
