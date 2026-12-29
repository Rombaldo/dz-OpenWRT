// ---------- Рейтинг и подробности оценок: данные, которые Дневник.ру сам показывает ученику (роутер их не угадывает и закрытое подпиской не берёт) ----------
const shortDate = (s) => { const d = parse(String(s).slice(0, 10)); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };       // месяцы пишем полностью, как везде
const ratingLock = () => `<span role="img" aria-label="Место или балл недоступны">${nativeIcon("lock")}</span>`;
function ratingAvatar(row) {
  if (row[R_ME]) return studentAvatar("rating-own-photo");
  const id = row[R_A];
  const index = Number.isInteger(id) && id >= 1 && id <= 60 ? id - 1 : null;
  const sprite = index === null ? "" : ` data-animal="${id}" style="--animal-x:${(index % 8) * 100 / 7}%;--animal-y:${Math.floor(index / 8) * 100 / 7}%"`;
  return `<i class="original-anonymous" aria-hidden="true"${sprite}></i>`;
}
function ratingData() {
  const rating = settings.showRating ? data?.rating : null;
  return rating?.stale ? { period: rating.period, history: rating.history, stale: true } : rating || null;
}
const ratingCheckLabels = {
  unavailable: "Свежих мест нет",
  error: "Рейтинг не обновился",
};
const ratingCheckTime = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function ratingCheckNote(className = "rating-check") {
  const check = data?.ratingCheck;
  if (check?.result === "available") return "";
  const message = ratingCheckLabels[check?.result] || (ratingData()?.stale ? ratingCheckLabels.error : "");
  if (!message) return "";
  const date = new Date(check?.checkedAt ?? NaN);
  const time = Number.isNaN(date.getTime()) ? "" : ` · <time datetime="${esc(check.checkedAt)}">${esc(ratingCheckTime.format(date))}</time>`;
  return `<span class="${className}">${message}${time}</span>`;
}
const ratingFor = (name) => (ratingData()?.subjects || []).find((x) => x.name === name) || null;
const fmtChange = (c) => String(c || "").replace(/^([+-])/, "$1 ");
const downChange = (c) => String(c || "").startsWith("-");
const MOOD = { Good: "good", Average: "mid", Bad: "bad" };     // «mid», а не «avg»: класс .avg уже занят подписью среднего балла
const mood = (m) => MOOD[m] || "good";
const R_P = 0, R_C = 1, R_M = 2, R_D = 3, R_K = 4, R_ME = 5, R_A = 6;     // столбцы строки списка параллели
const myRow = (rows) => rows.find((r) => r[R_ME]) || null;
function listFor(board, mode) {                                           // «class»: только свой класс по месту в классе; иначе вся параллель
  const me = myRow(board);
  if (mode === "class") return me ? board.filter((r) => r[R_C] === me[R_C] && r[R_K]).sort((a, b) => a[R_K] - b[R_K]) : [];
  return board;
}
function around(rows) {                                                    // три строки: ученик и соседи
  const i = rows.findIndex((r) => r[R_ME]);
  if (i < 0) return rows.slice(0, 3);
  const st = Math.max(0, Math.min(i - 1, rows.length - 3));
  return rows.slice(st, st + 3);
}
const markNum = (m) => { const v = parseFloat(String(m || "").replace(",", ".")); return Number.isFinite(v) ? v : null; };
const barFrac = (m, sc) => {                                               // доля длины полоски: чем выше балл, тем длиннее (в списках «ёлочкой», внутри списка)
  const v = markNum(m);
  if (v == null) return 0.6;
  const lo = sc ? sc.lo : 2, hi = sc ? sc.hi : 5;
  return Math.max(0.3, Math.min(1, 0.5 + 0.5 * (v - lo) / (hi - lo)));
};
function barScale(rows) {                                                  // шкала списка: от самого низкого балла до самого высокого (не уже 0,25, иначе мелкая разница раздувается)
  const v = rows.map((r) => markNum(r[R_M])).filter((x) => x != null);
  if (!v.length) return null;
  const hi = Math.max(...v);
  return { hi, lo: Math.min(Math.min(...v), hi - 0.25) };
}
function classTone(idx, mine) {                                           // свой класс синий, остальные — розовый, зелёный, оранжевый
  if (idx === mine) return "";
  return ["alt", "c2", "c3"][(idx > mine ? idx - 1 : idx) % 3];
}

function boardRow(r, mode, myCls, classes, opt = {}) {
  const place = mode === "class" ? r[R_K] : r[R_P], mine = r[R_C] === myCls, name = classes[r[R_C]] || "", tone = classTone(r[R_C], myCls);
  const position = place ? esc(place) : ratingLock();
  const badge = mode === "class" ? `<span class="dia sm">${position}</span>` : `<span class="dw"><span class="cir ${tone}">${position}</span>${place === 1 ? `<i class="crown" aria-hidden="true"></i>` : ""}</span>`;
  const who = ratingAvatar(r);
  const chg = r[R_D] ? `<span class="dl ${downChange(r[R_D]) ? "neg" : "pos"} ${r[R_ME] ? "solid" : ""}">${esc(fmtChange(r[R_D]))}</span>` : "";
  const has = mode === "all" && r[R_K] && mine;
  const right = has ? `<span class="rk"><span class="dia sm">${r[R_K]}</span><small>место<br>в ${esc(name)}</small></span>` : (opt.reserve ? `<span class="rk ph"></span>` : "");
  return `<div class="brow ${r[R_ME] ? "me" : ""}">${badge}<span class="bline" style="--f:${barFrac(r[R_M], opt.scale).toFixed(3)}"><span class="bar2 ${tone}"><span>${esc(name)}</span><i class="av ${r[R_ME] ? "own" : ""}">${who}</i></span>
    <span class="bm">${r[R_M] ? esc(r[R_M]) : ratingLock()}</span>${chg}</span>${right}</div>`;
}
function boardRows(rows, mode, myCls, classes, scaleRows = rows) {          // список строк: полоски одной шкалы, место справа занимает одно и то же место у всех
  const opt = { scale: barScale(scaleRows), reserve: mode === "all" && rows.some((r) => r[R_K] && r[R_C] === myCls) };
  const note = opt.reserve ? `<div class="rk-note"><i class="dia sm"></i> — место в своём классе</div>` : "";   // подпись у ромба: на телефоне вместо «место в 5А» (там не хватает ширины)
  return note + rows.map((x) => boardRow(x, mode, myCls, classes, opt)).join("");
}

// ---------- история мест: сайт показывает только сегодняшние места, прежние копит роутер (раз в день) ----------
const ratingHistory = () => ratingData()?.history || [];
function displayedPlace(current, get) {
  if (Number.isInteger(current) && current > 0) return { place: current };
  if (!settings.showSavedRating) return null;
  const entry = [...ratingHistory()].reverse().find((item) => {
    const place = get(item);
    return Number.isInteger(place) && place > 0 && /^\d{4}-\d{2}-\d{2}$/.test(item.d);
  });
  return entry ? { place: get(entry), date: entry.d } : null;
}
const classPlaceShown = (r) => displayedPlace(r?.class?.place, (entry) => entry.c);
const parallelPlaceShown = (r) => displayedPlace(r?.parallel?.place, (entry) => entry.p);
const subjectPlaceShown = (name, value, index) => displayedPlace(value, (entry) => entry.s?.[name]?.[index]);
const savedPlaceDate = (entry) => entry?.date ? `<small class="rating-saved-date">на ${esc(shortDate(entry.date))}</small>` : "";

function histAgo(days) {
  const lim = iso(new Date(Date.now() - days * 864e5)), h = ratingHistory();
  for (let i = h.length - 1; i >= 0; i--) if (h[i].d <= lim) return h[i];
  return null;
}
function pastPoints(get) {                                                  // до двух прошлых значений: неделю и две недели назад (или раньше, если истории меньше)
  const out = [];
  for (const days of [7, 14]) { const e = histAgo(days); if (e && get(e) && !out.some((o) => o.d === e.d)) out.push({ d: e.d, v: get(e) }); }
  if (!out.length) { const e = histAgo(1); if (e && get(e)) out.push({ d: e.d, v: get(e) }); }
  return out;
}
function pastLine(now, get) {                                              // коротко для плитки: «неделю назад: 19 ▲» (стрелка вверх — место стало выше)
  const p = pastPoints(get)[0];
  if (!p || !now) return "";
  const days = Math.round((parse(todayIso()) - parse(p.d)) / 864e5);
  const when = days >= 7 && days < 14 ? "неделю назад" : days === 1 ? "вчера" : shortDate(p.d);
  const dir = now < p.v ? "up" : now > p.v ? "down" : "";
  return `<span class="ph">${when}: <i>${p.v}</i>${dir ? ` <i class="${dir}">${dir === "up" ? "▲" : "▼"}</i>` : ""}</span>`;
}
function sparkChart() {                                                     // как менялось место: в классе и в параллели (выше — лучше)
  const r = ratingData(), h = [...ratingHistory()];
  const today = todayIso();
  if (!h.length || h[h.length - 1].d !== today) h.push({ d: today, c: r?.class?.place, p: r?.parallel?.place });
  const pts = h.filter((x) => x.c || x.p);
  if (pts.length < 2) return "";
  const W = 320, H = 120, pad = 16, n = pts.length;
  const series = (key) => {                                                // у каждой линии свой масштаб: видно, как место двигалось
    const vals = pts.map((x) => x[key]).filter(Boolean);
    if (!vals.length) return { line: "", end: "" };
    const lo = Math.min(...vals) - 1, hi = Math.max(...vals) + 1;
    const xy = pts.map((x, i) => x[key] ? [pad + (i * (W - 2 * pad - 22)) / (n - 1), pad + ((x[key] - lo) / (hi - lo)) * (H - 2 * pad)] : null).filter(Boolean);
    const [lx, ly] = xy[xy.length - 1];
    return { line: xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), end: `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4.5" class="dot ${key}"/><text x="${(lx + 8).toFixed(1)}" y="${(ly + 4).toFixed(1)}">${vals[vals.length - 1]}</text>` };
  };
  const c = series("c"), pp = series("p");
  return `<div class="scr-card"><div class="scr-card-h"><b>Как менялось место</b></div><div class="scr-note" style="margin:-6px 6px 8px">${shortDate(pts[0].d)} — ${pts.at(-1).d === today ? "сегодня" : shortDate(pts.at(-1).d)}</div>
    <div class="legend2"><span><i style="background:#ffd166"></i>в классе</span><span><i style="background:#7fb6ff"></i>в параллели</span></div>
    <svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="График мест"><polyline class="ln p" points="${pp.line}"/><polyline class="ln c" points="${c.line}"/>${pp.end}${c.end}</svg>
    <div class="note-calc">Чем выше линия, тем выше место. История копится с первого дня работы рейтинга в программе.</div></div>`;
}

// ---------- места классов: считаем сами по средним баллам учеников (в веб-версии сайта этого экрана нет) ----------
function classStats(board) {
  const by = {};
  for (const r of board || []) { const v = markNum(r[R_M]); if (v != null) (by[r[R_C]] ??= []).push(v); }
  const avgs = Object.entries(by).map(([c, v]) => ({ c: Number(c), avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100, n: v.length }));
  avgs.sort((a, b) => b.avg - a.avg || a.c - b.c);
  let place = 0, last = null;
  avgs.forEach((x, i) => { if (x.avg !== last) { place = i + 1; last = x.avg; } x.place = place; });
  return avgs;
}
const fmtAvg = (v) => v.toFixed(2).replace(".", ",");
const MEDAL = { 1: "g", 2: "s", 3: "b" };
function classBadges(stats, classes, myCls, pastK) {
  return stats.map((x) => {
    const mine = x.c === myCls, moved = mine && pastK ? pastK - x.place : 0;
    return `<span class="cb ${mine ? "mine" : ""}" title="${esc(classes[x.c] || "")}: ${fmtAvg(x.avg)}">${esc(classes[x.c] || "?")}${mine ? "<small>Вы</small>" : ""}
      ${MEDAL[x.place] ? `<span class="md ${MEDAL[x.place]}">${x.place}</span>` : ""}${moved ? `<span class="mv ${moved > 0 ? "up" : "down"}">${moved > 0 ? "+" : ""}${moved}</span>` : ""}</span>`;
  }).join("");
}
function classesView() {
  const r = ratingData(), classes = r?.classes || [], me = myRow(r?.board || []);
  if (!me) return `<div class="scr-card">Чтобы сравнить классы, нужен список параллели. Он появится после следующего обновления.</div>`;
  const myCls = me[R_C], week = histAgo(7);
  const all = classStats(r.board), mineAll = all.find((x) => x.c === myCls);
  let h = `<div class="scr-card"><div class="scr-card-h"><b>Ваш класс ${esc(classes[myCls] || "")}</b><span class="r">${mineAll ? `${mineAll.place}-е место из ${all.length}` : ""}</span></div>
    <button class="crow" data-open-cls=""><span class="cn">Общий</span><span class="cls">${classBadges(all, classes, myCls, week?.k)}</span><span class="chv">›</span></button>
    <div class="note-calc">Средний балл класса: ${mineAll ? fmtAvg(mineAll.avg) : "—"}. Места классов посчитаны по средним баллам учеников из рейтинга Дневник.ру.</div></div>
    <h2 class="scr-h">По предметам</h2><div class="scr-card">`;
  const subs = (r.subjects || []).filter((x) => (x.board || []).length);
  h += subs.map((x) => {
    const st = classStats(x.board), b = myRow(x.board);
    const past = week?.s?.[x.name]?.[2];
    return `<button class="crow" data-open-cls="${esc(x.name)}"><span class="cn">${esc(x.name)}</span><span class="cls">${classBadges(st, classes, b ? b[R_C] : myCls, past)}</span><span class="chv">›</span></button>`;
  }).join("") || `<div class="scr-note">Списков по предметам пока нет.</div>`;
  return h + `</div>`;
}
function clsScreen(sc) {
  const r = ratingData(), classes = r?.classes || [], sub = sc.name ? ratingFor(sc.name) : null;
  const board = (sub ? sub.board : r?.board) || [], me = myRow(board), myCls = me ? me[R_C] : -1;
  const st = classStats(board), mine = st.find((x) => x.c === myCls);
  const podium = (items, av) => {
    const order = [items[1], items[0], items[2]];
    return `<div class="podium">${order.map((x, i) => x ? `<div class="p${[2, 1, 3][i]}">${av(x)}<small>${esc(x.label)}</small><div class="step">${[2, 1, 3][i]}</div></div>` : "<div></div>").join("")}</div>`;
  };
  let h = scrTop(sub ? sub.name : "Общий рейтинг классов", mine ? `Сегодня ваш класс на ${mine.place}-м месте` : "");
  h += `<div class="scr-card"><div class="scr-card-h"><b>Места классов</b><span class="r">по среднему баллу</span></div>
    ${podium(st.slice(0, 3).map((x) => ({ ...x, label: `${classes[x.c] || "?"} · ${fmtAvg(x.avg)}` })), (x) => `<div class="pav ${x.c === myCls ? "own" : ""}" style="font-size:16px;font-weight:800;color:#1b2a7a">${esc(classes[x.c] || "?")}</div>`)}
    ${st.length > 3 ? `<div class="note-calc">${st.slice(3).map((x) => `${x.place}. ${esc(classes[x.c] || "?")} · ${fmtAvg(x.avg)}`).join(" · ")}</div>` : ""}</div>`;
  if (me) {
    const mates = board.filter((x) => x[R_C] === myCls).sort((a, b) => (a[R_K] || 999) - (b[R_K] || 999));
    const ava = (x) => `<div class="pav ${x[R_ME] ? "own" : ""}">${ratingAvatar(x)}</div>`;
    h += `<div class="scr-card"><div class="scr-card-h"><b>Топ учеников ${esc(classes[myCls] || "")}</b></div>${podium(mates.slice(0, 3).map((x) => Object.assign([...x], { label: x[R_M] })), ava)}</div>`;
    const ups = mates.filter((x) => x[R_D] && !downChange(x[R_D])).sort((a, b) => markNum(b[R_D]) - markNum(a[R_D])).slice(0, 3);
    if (ups.length) h += `<div class="scr-card"><div class="scr-card-h"><b>Топ изменений ср. балла</b></div>${ups.map((x) => boardRow(x, "class", myCls, classes)).join("")}</div>`;
    h += `<div class="scr-card"><div class="scr-card-h"><b>Ваш средний балл</b><span class="r">${me[R_D] ? `<span class="dl ${downChange(me[R_D]) ? "neg" : "pos"} solid">${esc(fmtChange(me[R_D]))}</span>` : "без изменений"}</span></div>
      ${boardRow(me, "class", myCls, classes)}</div>`;
  }
  h += `<div class="note-calc" style="text-align:center">Места классов посчитаны программой по средним баллам учеников. В приложении Дневник.ру цифры могут немного отличаться.</div>`;
  return { html: h, theme: "blue" };
}

// ---------- экраны поверх страницы: «Ваш рейтинг», списки, предмет, урок. Кнопка «назад» браузера и телефона закрывает верхний ----------
let screens = [];
const screenScroll = new WeakMap();
function openScreen(sc) {
  const prior = screens.at(-1);
  if (prior) screenScroll.set(prior, $("#screen").scrollTop);
  const fromMark = !!markKey;
  markKey = null; showMarkModal();
  screens.push(sc);
  try { (fromMark && history.state?.m ? history.replaceState : history.pushState).call(history, { scr: screens.length }, ""); } catch {}
  renderScreen("push");
}
function backScreen() {
  if (!screens.length) return;
  try { history.back(); } catch { popScreens(screens.length - 1); }
}
function popScreens(depth) {
  if (screens.length <= depth) return;
  const el = $("#screen");
  const picker = screens.at(-1)?.t === "gradePicker" ? screens.at(-1) : null;
  if (el.innerHTML && !["file", "gradePicker"].includes(screens.at(-1)?.t)) {
    const g = el.cloneNode(true); g.removeAttribute("id"); g.classList.remove("push"); g.classList.add("scr-ghost"); g.inert = true; g.setAttribute("aria-hidden", "true");
    document.body.appendChild(g); g.scrollTop = el.scrollTop;
    setTimeout(() => g.remove(), 300);
  }
  while (screens.length > depth) releaseDocument(screens.pop());
  renderScreen();
  if (picker) $(`[data-grade-picker="${picker.kind}"]`)?.focus({ preventScroll: true });
}
function clearScreens() {
  screens.forEach(releaseDocument);
  screens = [];
}
try { if (history.state?.scr || history.state?.m || history.state?.profileSettings) history.replaceState({}, ""); } catch {}
let profileSettingsInHistory = false, profileScroll = 0, afterSettings = null;
function closeSettings(destination) {
  if (profileSettingsInHistory && history.state?.profileSettings) {
    afterSettings = destination || null;
    history.back();
  } else {
    showSettings = false;
    if (destination) destination();
    render();
    window.scrollTo(0, tab === "profile" ? profileScroll : 0);
  }
}
window.addEventListener("popstate", () => {
  const st = history.state || {};
  if (!locked && tab === "profile" && (profileSettingsInHistory || st.profileSettings)) {
    profileSettingsInHistory = !!st.profileSettings;
    showSettings = profileSettingsInHistory;
    const destination = afterSettings;
    afterSettings = null;
    if (!showSettings && destination) destination();
    render();
    window.scrollTo(0, !showSettings && tab === "profile" ? profileScroll : 0);
  }
  if (markKey && !st.m) { markKey = null; showMarkModal(); }               // «назад» на телефоне закрывает карточку оценки
  popScreens(st.scr || 0);
});
const scrTop = (title, sub = "") => `<div class="scr-top"><button class="scr-back" data-scr-back aria-label="Назад">${nativeIcon("back")}</button><div class="scr-title"><h1>${esc(title)}</h1>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>`;
function renderScreen(anim = "", refresh = false) {
  const el = $("#screen"), sc = screens[screens.length - 1];
  document.body.classList.toggle("has-screen", !!sc);
  const pickerOpen = sc?.t === "gradePicker";
  $("#main").inert = pickerOpen;
  $("nav.tabs").inert = pickerOpen;
  if (!sc || !data) { el.innerHTML = ""; el.className = ""; delete el.dataset.sig; return; }
  const top = el.scrollTop, same = el.dataset.sig === JSON.stringify(sc);
  if (same && sc.t === "file" && !refresh) return;
  if (pickerOpen && el.querySelector(".grade-sheet") && !refresh) return;
  const parts = { rating: ratingScreen, board: boardScreen, subject: subjectScreen, lesson: lessonScreen, photo: photoScreen,
    file: documentScreen, cls: clsScreen, profile: profileScreen, gradePicker: gradePickerScreen }[sc.t](sc);
  el.className = `scr scr-${sc.t} ${parts.theme || ""} ${anim}`;
  el.innerHTML = parts.html;
  el.dataset.sig = JSON.stringify(sc);
  el.scrollTop = same ? top : screenScroll.get(sc) || 0;
  if (anim === "push" && !same) countUp(el);
}

function ratingScreen(sc) {
  const r = ratingData(), classes = r?.classes || [], board = r?.board || [], me = myRow(board);
  const view = sc.view === "cls" ? "cls" : "me";
  let h = scrTop("Ваш рейтинг", r?.period || "") + seg([["me", "Личный"], ["cls", "Классы"]], view, "data-rview");
  if (view === "cls") return { html: h + classesView(), theme: "blue" };
  h += ratingPlaques(true);
  h += sparkChart();
  h += ratingCheckNote("scr-note rating-check rating-detail-check");
  const mini = (mode) => {
    const rows = r?.[mode === "class" ? "classPreview" : "parallelPreview"] || around(listFor(board, mode));
    return boardRows(rows, mode, (myRow(rows) || me)?.[R_C], classes);
  };
  if ((board.length && me) || r?.classPreview || r?.parallelPreview) {
    h += `<h2 class="scr-h">Рейтинг общий</h2><div class="scr-card"><div class="scr-card-h"><b>Место в классе</b><button class="lnk" data-open-board="" data-bmode="class">Открыть все</button></div>${mini("class")}</div>
      <div class="scr-card"><div class="scr-card-h"><b>Место в параллели</b><button class="lnk" data-open-board="" data-bmode="all">Открыть все</button></div>${mini("all")}</div>`;
  }
  const subs = [...(r?.subjects || [])].filter((x) => x.place).sort((a, b) => a.place - b.place);
  if (subs.length) {
    h += `<h2 class="scr-h">Рейтинг по предметам</h2><p class="scr-note">На основе данных о среднем балле учащихся в параллели${r.period ? ` (${esc(r.period)})` : ""}</p>
      <div class="scr-card"><div class="scr-card-h"><b>Ваши места по предметам</b></div>${subs.map(subjectRow).join("")}</div>`;
  }
  const savedNames = new Set(ratingHistory().flatMap((entry) => Object.keys(entry.s || {})));
  const liveNames = new Set(subs.map((sub) => sub.name));
  const savedSubjects = [...savedNames].filter((name) => !liveNames.has(name)).map((name) => {
    const entry = subjectPlaceShown(name, null, 1);
    return entry ? `<div class="srow"><span class="dia sm s">${entry.place}</span><span class="sn">${esc(name)}</span>${savedPlaceDate(entry)}</div>` : "";
  }).join("");
  if (savedSubjects) h += `<div class="scr-card"><div class="scr-card-h"><b>Последние сохранённые места по предметам</b></div>${savedSubjects}</div>`;
  return { html: h, theme: "blue" };
}
function subjectRow(x) {
  return `<button class="srow" data-open-board="${esc(x.name)}" data-bmode="all"><span class="dw"><span class="dia sm s">${x.place}</span>${x.place === 1 ? `<i class="crown" aria-hidden="true"></i>` : ""}</span>
    <span class="sn">${esc(x.name)}</span><span class="sv">${esc(x.mark || "")}</span>
    ${x.change ? `<span class="dl ${downChange(x.change) ? "neg" : "pos"} solid">${esc(fmtChange(x.change))}</span>` : ""}<span class="chv">›</span></button>`;
}
function boardScreen(sc) {
  const r = ratingData(), sub = sc.name ? ratingFor(sc.name) : null, classes = r?.classes || [];
  const board = (sub ? sub.board : r?.board) || [];
  const full = listFor(board, sc.mode);
  const rows = full.length && myRow(full) ? full
    : (!sub && r?.[sc.mode === "class" ? "classPreview" : "parallelPreview"]) || full;
  const me = myRow(rows) || myRow(board);
  const k = sub ? sub.classPlace : r?.class?.place, pl = sub ? sub.place : r?.parallel?.place;
  const nm = data?.student?.name || "Ученик";
  const toggle = sc.mode === "class" ? "Показать все" : (me ? classes[me[R_C]] || "Класс" : "Класс");
  const line = k && pl ? `<b>${esc(nm)}</b>сейчас на ${k}-м месте <span class="medal">🥇</span> в классе и на ${pl}-м месте в параллели` : `<b>${esc(nm)}</b>`;
  return { theme: "blue", html: scrTop(sub ? `Рейтинг по предмету ${sub.name}` : "Персональный рейтинг") + `<div class="b-line">${line}</div>
    <div class="b-cols"><span>Место в ${sc.mode === "class" ? "классе" : "параллели"}</span><span>Ср. балл</span><button class="tgl" data-bmode-toggle>${esc(toggle)}</button></div>
    <div class="b-list">${boardRows(rows, sc.mode, me?.[R_C], classes) || `<div class="scr-note">Списка пока нет.</div>`}</div>` };
}

// Подсказка сайта, как в приложении: «Получите 6×5 или 20×4, чтобы повысить балл до четверки», «покорим новые вершины», «мало оценок»
function adviceOf(rs) {
  const h = rs?.hint || [];
  if (!h.length) return null;
  const text = h.map((x) => (typeof x === "string" ? x : `${x[1]}×${x[0]}`)).join("");
  const marksIn = h.filter(Array.isArray);
  const goal = ({ пятерки: 5, четверки: 4, тройки: 3 })[(/до (пятерки|четверки|тройки)/.exec(text) || [])[1]] || "";
  if (marksIn.length) return { kind: "up", text, goal, short: marksIn.map(([v, n]) => `${n} <span class="mark xs ${cls(v)}">${v}</span>`).join(" или ") + (goal ? ` до ${goal}` : "") };
  if (/мало оценок/.test(text)) return { kind: "few", text, short: "По предмету мало оценок!" };
  return { kind: "ok", text };
}
function adviceHtml(rs) {
  return (rs?.hint || []).map((x) => (typeof x === "string" ? esc(x) : `${x[1]} x <span class="mark sm ${cls(x[0])}">${x[0]}</span>`)).join("");
}
const subjectMarks = (name) => allMarks().filter((m) => m.subject === name);
const gradeScopeAttrs = (scope) => scope ? ` data-grade-year="${esc(scope.year)}" data-grade-term="${esc(scope.term)}"` : "";
const chipOf = (m) => m.key ? `<span class="mark sm tap ${cls(m.value.split("/")[0])}" role="button" tabindex="0" data-mark="${esc(m.key)}" aria-label="Оценка ${esc(m.value)}, ${esc(m.subject)}: подробности">${esc(m.value)}</span>` : markChip(m.value);
function chipsRow(list, limit = 10) {
  let lead = 0;
  while (lead < list.length && list[lead].value === "5") lead++;
  const chips = list.slice(0, limit).map(chipOf);
  if (lead >= 3) { const n = Math.min(lead, chips.length); chips.splice(0, n, `<span class="streak">${chips.slice(0, n).join("")}<em>подряд!</em></span>`); }
  if (list.length > limit) chips.push(`<span class="mark sm dots" aria-hidden="true">…</span>`);
  return `<div class="chips" data-mctx="subject:${esc(list[0]?.subject || "")}">${chips.join("")}</div>`;
}
const localAvg = (list) => { const n = numMarks(list); return n.length ? mean(n).toFixed(2).replace(".", ",") : ""; };
const SUBJECT_AREAS = [
  [/рус|лит|чтен/i, "literature"], [/матем|алгебр|геометр/i, "mathematics"],
  [/англ|немец|франц|испан|иностр/i, "language"], [/род(ной|ная|\.)/i, "phylology"],
  [/истор|обществ|географ/i, "social"], [/биолог|окр/i, "biology"], [/физика|хими|астрон/i, "natural"],
  [/труд|технолог|информ|черч/i, "technology"], [/спорт|физкульт|физ-?ра/i, "physical-culture"], [/изо|музык|рисов/i, "art"],
];
function originalSubjectIcon(name) {
  const area = SUBJECT_AREAS.find(([pattern]) => pattern.test(name))?.[1] || "general";
  return `<span class="original-subject area-${area}" aria-hidden="true"></span>`;
}

function subjectCard(name, list, { average, live, scope }) {
  const rs = live ? ratingFor(name) : null, avg = average || rs?.mark || localAvg(list), adv = adviceOf(rs);
  const tile = adv && adv.kind !== "ok";
  const chg = rs?.change ? `<span class="achg ${downChange(rs.change) ? "neg" : "pos"}">${downChange(rs.change) ? "↓" : "↑"} ${esc(rs.change.replace(/^[+-]/, ""))}</span>` : "";
  const right = tile
    ? `<div class="atile ${mood(rs.mood)}">${chg}<strong>${esc(avg)}</strong><small>Ср. балл</small><div class="aadv">${adv.short}</div><div class="alab">можно повысить</div></div>`
    : `<div class="avg2"><strong>${esc(avg || "—")}</strong><small>Ср. балл</small></div>`;
  const classPlace = live ? subjectPlaceShown(name, rs?.classPlace, 0) : null;
  const parallelPlace = live ? subjectPlaceShown(name, rs?.place, 1) : null;
  const bar = classPlace || parallelPlace ? `<div class="sbar">
    ${classPlace ? `<span class="dia sm">${classPlace.place}</span><span class="sl">рейтинг<br>в классе${savedPlaceDate(classPlace)}</span>` : ""}
    ${parallelPlace ? `<span class="dia sm s">${parallelPlace.place}</span><span class="sl">рейтинг<br>в параллели${savedPlaceDate(parallelPlace)}</span>` : ""}
  </div>` : "";
  return `<div class="scard ${mood(rs?.mood)} tap" role="button" tabindex="0" data-open-subject="${esc(name)}"${gradeScopeAttrs(scope)} aria-label="${esc(name)}: подробности"><i class="wm" aria-hidden="true">${originalSubjectIcon(name)}</i>
    <div class="sc-main"><div class="sc-left"><div class="sc-name">${esc(name)}</div>${chipsRow(list)}</div>${right}</div>${bar}</div>`;
}
function ratingPlaques(withPast = true) {
  const r = ratingData();
  if (!r) return "";
  const classPlace = classPlaceShown(r), parallelPlace = parallelPlaceShown(r);
  if (!(classPlace || parallelPlace || r.classPreview?.length || r.parallelPreview?.length)) return "";
  const one = (entry, preview, kind, label, key) => (entry || preview?.length)
    ? `<button class="plq" data-open-rating><span class="${kind}">${entry ? entry.place : ratingLock()}</span><b>Рейтинг<br>${label}${entry?.date ? savedPlaceDate(entry) : withPast && entry ? pastLine(entry.place, (e) => e[key]) : ""}</b></button>`
    : "";
  return `<div class="plaques">${one(classPlace, r.classPreview, "dia", "в классе", "c")}${one(parallelPlace, r.parallelPreview, "dia s", "в параллели", "p")}</div>`;
}

// Окно предмета: соседи в рейтинге, средний балл с подсказкой сайта и все оценки по предмету
function subjectGradeData({ name, scope }) {
  if (!scope) return { rs: ratingFor(name), list: subjectMarks(name), label: ratingData()?.period || "" };
  const year = (data.years || []).find((item) => item.label === scope.year);
  const term = year?.terms.find((item) => item.number === scope.term);
  const subject = term && gradeSubjects(year, term).find((item) => item.name === name);
  const rs = term && gradeRatingApplies(year, term) ? ratingFor(name) : null;
  return { rs, list: subject?.marks || [], average: subject?.average, label: term ? gradePeriodLabel(year, term) : "" };
}

function subjectScreen(sc) {
  const { name } = sc, { rs, list, average, label } = subjectGradeData(sc), classes = ratingData()?.classes || [];
  const board = rs?.board || [], me = myRow(board);
  const avg = average || rs?.mark || localAvg(list), chg = rs?.change;
  let h = scrTop(name, label);
  if (me && board.length) {
    const past = pastPoints((e) => e.s?.[name]?.[1]);
    h += `<div class="scr-card light"><div class="scr-card-h"><b>В параллели</b><b class="r">В классе</b></div>${boardRows(around(board), "all", me[R_C], classes, board)}
      ${past.length ? `<div class="note-calc">Раньше в параллели: ${past.map((p) => `${shortDate(p.d)} — ${p.v}`).join(", ")}</div>` : ""}
      <button class="lnk center" data-open-board="${esc(name)}" data-bmode="all">Открыть все ›</button></div>`;
  }
  const adv = rs?.hint ? adviceHtml(rs) : "";
  h += `<div class="scr-card light"><div class="sj-avg"><div class="atile ${mood(rs?.mood)}">${chg ? `<span class="achg ${downChange(chg) ? "neg" : "pos"}">${downChange(chg) ? "↓" : "↑"} ${esc(chg.replace(/^[+-]/, ""))}</span>` : ""}<strong>${esc(avg || "—")}</strong><small>ср. балл</small></div>
    <div class="sj-adv">${adv || (list.length ? "" : "Оценок по предмету пока нет.")}</div></div>
    <div class="chips" data-mctx="subject:${esc(name)}"${gradeScopeAttrs(sc.scope)}>${list.map(chipOf).join("")}</div></div>
    ${rs?.board?.length ? `<button class="share" data-open-cls="${esc(name)}" style="margin-top:12px">Места классов по предмету</button>` : ""}
    <button class="share" data-share>Поделиться</button>`;
  return { html: h, theme: `subj ${mood(rs?.mood)}` };
}
function shareText(sc) {
  const { rs, list, average, label } = subjectGradeData(sc);
  const bits = [`${sc.name}${sc.scope && label ? ` (${label})` : ""}: средний балл ${average || rs?.mark || localAvg(list) || "—"}`];
  if (rs?.classPlace) bits.push(`место в классе ${rs.classPlace}`);
  if (rs?.place) bits.push(`в параллели ${rs.place}`);
  return bits.join(", ") + `. Оценки: ${list.map((m) => m.value).join(" ")}`;
}
let toastTimer = null;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2200);
}
async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { toast("Не получилось скопировать"); }
}
async function shareScreen() {
  const sc = screens[screens.length - 1]; if (!sc || sc.t !== "subject") return;
  const text = shareText(sc);
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  copyText(text, "Скопировано, можно вставить в сообщение");
}

// Страница урока («Описание урока»): дата и время, тема, отметки, домашнее задание, учитель
function photoScreen(sc) {
  const file = sc.files[sc.index];
  const title = `${file.name}.${file.ext}`;
  return { html: scrTop(title) + `<img src="${esc(file.url)}" alt="${esc(title)}" referrerpolicy="no-referrer">
    ${sc.files.length > 1 ? `<div class="photo-controls">
      <button type="button" data-photo-step="-1" aria-label="Предыдущее фото"${sc.index === 0 ? " disabled" : ""}>‹</button>
      <span>${sc.index + 1} / ${sc.files.length}</span>
      <button type="button" data-photo-step="1" aria-label="Следующее фото"${sc.index === sc.files.length - 1 ? " disabled" : ""}>›</button>
    </div>` : ""}` };
}

function lessonScreen(sc) {
  const [date, li] = String(sc.key).split("|"), day = data.days.find((d) => d.date === date), l = day?.lessons[Number(li)];
  if (!l) return { html: scrTop("Урок") + `<div class="scr-note">Урок не найден.</div>`, theme: "light" };
  const dt = parse(date), done = homeworkMarks(), dk = `${date}|${l.subject}|${l.n}`, isDone = !!done[dk];
  const teachers = teachersOf(l.subject).map((t) => t.name).filter(Boolean);
  const hw = !noHw(l.homework) ? l.homework : "";
  return { theme: "light", html: scrTop("Описание урока") + `<div class="ls-head"><small>${dt.getDate()} ${MONTHS[dt.getMonth()].toUpperCase()}, ${(WD[day.weekday] || "").toUpperCase()}<br>${esc(l.start)}–${esc(l.end)}</small>
      <div class="ls-n">${esc(l.n)} УРОК</div><h2>${esc(l.subject)}</h2><div class="ls-theme">${esc(l.theme || "Тема урока пока не указана")}</div></div>
    ${l.marks.length ? `<h3 class="ls-h">Отметки</h3><div class="ls-box">${l.marks.map((m, mi) => `<div class="ls-mark">${tapMark(date, Number(li), mi, m, l.subject)}<span>${esc(m.work || "")}</span></div>`).join("")}</div>` : ""}
    ${hw || (l.files || []).length ? `<h3 class="ls-h">Домашнее задание к уроку</h3><div class="ls-box"><div class="ls-hw ${isDone ? "done" : ""}"><span>${esc(hw)}</span>
      <button type="button" class="check ${isDone ? "on" : ""}" data-lesson-done="${esc(dk)}" aria-label="Сделано" aria-pressed="${isDone}">${isDone ? "✓" : ""}</button></div>${fileChips(l, sc.key)}
      ${hw ? `<button class="lnk center" data-copy-hw="${esc(`${date}|${li}`)}">Скопировать текст задания</button>` : ""}</div>` : ""}
    ${teachers.length ? `<h3 class="ls-h">Урок проводит</h3><div class="ls-box">${teachers.map((t) => `<div class="ls-t"><i>${esc(t.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase())}</i>${esc(t)}</div>`).join("")}</div>` : ""}` };
}

// ---------- Главная («Домашка»): лента последних оценок ----------
const WORK_ABBR = [[/^ответ/i, "ОТВ"], [/диктант/i, "ДИ"], [/практическ/i, "П/Р"], [/самостоятельн/i, "С/Р"], [/контрольн/i, "К/Р"], [/тест/i, "ТЕСТ"], [/зач[её]т/i, "ЗАЧ"], [/проект/i, "ПРОЕКТ"], [/домашн/i, "Д/Р"]];
function workAbbr(w) {
  const hit = WORK_ABBR.find(([re]) => re.test(w || ""));
  if (hit) return hit[1];
  const t = String(w || "").trim();
  return t ? t.split(/\s+/).map((x) => x[0]).join("").toUpperCase().slice(0, 3) : "ОЦЕНКА";
}
function recentPeriodAverage(mark) {
  const term = (data.years || []).flatMap((year) => year.terms || [])
    .find(({ start, finish }) => start && finish && start <= mark.date && mark.date <= finish);
  const average = String(term?.subjects?.find(({ name }) => name === mark.subject)?.average ?? "").trim();
  return /^[1-5](?:[.,]\d+)?$/.test(average) ? average.replace(".", ",") : "";
}

function recentStrip() {
  const marks = allMarks().slice(0, 12);
  if (!marks.length) return "";
  return `<div class="recent-heading"><h2 class="strip-h">Последние оценки</h2><div class="recent-controls" hidden>
    <button type="button" data-recent-step="-1" aria-label="Предыдущие оценки">${nativeIcon("prev")}</button>
    <button type="button" data-recent-step="1" aria-label="Следующие оценки">${nativeIcon("next")}</button></div></div>
    <div class="rstrip" data-mctx="recent">${marks.map((m) => {
    const average = settings.showRecentAverage ? recentPeriodAverage(m) : "";
    const label = `Оценка ${m.value}, ${m.subject}${average ? `, средний балл ${average}` : ""}: подробности`;
    return `<div class="rtile2 tap" role="button" tabindex="0" data-mark="${esc(m.key)}" aria-label="${esc(label)}">
      <span class="mark ${cls(m.value.split("/")[0])}">${esc(m.value)}
        <i class="recent-subject-icon" aria-hidden="true">${originalSubjectIcon(m.subject)}</i></span>
      <b>${esc(m.subject)}</b><small>${esc(workAbbr(m.work))}, за ${esc(shortDate(m.date))}</small>
      ${average ? `<span class="recent-average">Ср. балл ${esc(average)}</span>` : ""}</div>`;
  }).join("")}</div>`;
}

let recentResize;
function bindRecentMarks(position) {
  recentResize?.disconnect();
  const section = $(".important-marks");
  if (!section) return;
  const list = section.querySelector(".rstrip"), controls = section.querySelector(".recent-controls");
  const update = () => {
    controls.hidden = list.scrollWidth <= list.clientWidth + 1;
    controls.firstElementChild.disabled = list.scrollLeft <= 1;
    controls.lastElementChild.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  };
  list.scrollLeft = position;
  update();
  list.addEventListener("scroll", update, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    recentResize = new ResizeObserver(update);
    recentResize.observe(list);
  }
}

// ---------- Карточка оценки ----------
let markKey = null, markList = [];
const numMarks = (list) => list.map((m) => Number(String(m.value).trim().split("/")[0])).filter((x) => x >= 1 && x <= 5);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
function setMarkContext(el) {
  const c = el?.closest?.("[data-mctx]")?.dataset.mctx || "";
  const { gradeYear, gradeTerm } = el?.closest?.("[data-grade-year]")?.dataset || {};
  const marks = c === "recent" ? allMarks().slice(0, 12) : c.startsWith("subject:") ?
    subjectGradeData({ name: c.slice(8), scope: gradeYear ? { year: gradeYear, term: Number(gradeTerm) } : null }).list : [];
  markList = marks.filter((m) => m.key).map((m) => m.key);
}
function markDetails(key) {
  const [date, li, mi] = String(key).split("|");
  const lesson = data?.days.find((d) => d.date === date)?.lessons[Number(li)], mark = lesson?.marks[Number(mi)];
  if (!mark) return null;
  const subject = lesson.subject, mine = String(mark.value ?? "").trim(), when = mark.created || date;
  const info = (mark.id && data.markInfo?.[mark.id]) || null;
  const y = (data.years || []).find((x) => x.current);                       // средний балл за период берём тот же, что показывает сайт, если он есть
  const term = y && (y.terms || []).find((t) => t.start && t.finish && date >= t.start && date <= t.finish);
  const live = !term || gradeRatingApplies(y, term);
  const rs = live ? ratingFor(subject) : null;
  const same = subjectMarks(subject).filter((m) => !term || (m.date >= term.start && m.date <= term.finish));
  const avg = mean(numMarks(same)), before = mean(numMarks(same.filter((m) => m.created < when)));
  const official = String((term?.subjects || []).find((x) => x.name === subject)?.average || "");
  const informedAverage = live ? info?.avg : null;
  const value = official || informedAverage || (avg != null ? avg.toFixed(2).replace(".", ",") : "");
  const mine1 = Number(mine.split("/")[0]);
  let trend = before != null && mine1 >= 1 && mine1 <= 5 ? (mine1 > before ? "↑" : mine1 < before ? "↓" : "") : "";   // стрелка: оценка подняла или опустила средний балл
  if (info?.tr) trend = info.tr === "up" ? "↑" : info.tr === "down" ? "↓" : "";
  return { key, date, subject, scope: term ? { year: y.label, term: term.number } : null, mine, work: mark.work || "Оценка", value, num: Number(value.replace(",", ".")), trend, official: !!(informedAverage || official), mood: info?.mood || rs?.mood || "",
    posted: `Выставлено ${shortDate(when)} за урок ${shortDate(date)}`, classmates: info?.cm || [],
    pc: live ? info?.pc ?? rs?.classPlace ?? 0 : 0, pp: live ? info?.pp ?? rs?.place ?? 0 : 0,
    theme: (lesson.theme || "").replace(/\s+/g, " ").trim(), teachers: teachersOf(subject).map((t) => t.name).filter(Boolean), icon: originalSubjectIcon(subject) };
}
let markAnim = "";
function openMark(key, el) {                        // открыть карточку оценки; «назад» на телефоне её закроет
  if (el) setMarkContext(el);
  const was = !!markKey;
  markKey = key; markAnim = "";
  if (!was) { try { history.pushState({ ...(history.state || {}), m: 1 }, ""); } catch {} }
  showMarkModal();
}
function closeMark() {
  if (!markKey) return;
  if (history.state?.m) { try { history.back(); return; } catch {} }
  markKey = null; showMarkModal();
}
function showMarkModal() {                         // только окно: страница под ним не перерисовывается (раскрытые уроки и прокрутка остаются)
  $("#modal").innerHTML = confirmModal() || markModal();
  if (markKey) { const x = document.querySelector("#modal .mm-x"); if (x) x.focus({ preventScroll: true }); }
}
function markStep(delta) {
  const i = markList.indexOf(markKey), next = markList[i + delta];
  if (i < 0 || !next) return;
  markKey = next; markAnim = delta > 0 ? "slide-l" : "slide-r"; showMarkModal(); markAnim = "";
}
const MARK_VAR = { 5: "--m5", 4: "--m4", 3: "--m3", 2: "--m2", 1: "--m1", "ЗЧ": "--m5", "ЗАЧ": "--m5" };
function donut(mine, cm) {                          // кольцо: доли оценок класса за эту работу, в середине — своя оценка
  const total = cm.reduce((s, x) => s + x[1], 0), C = 2 * Math.PI * 50;
  let off = 0;
  const segs = total ? cm.map(([v, n]) => {
    const len = (n / total) * C, gap = cm.length > 1 ? 3 : 0;
    const s = `<circle r="50" cx="60" cy="60" style="stroke:var(${MARK_VAR[String(v).toUpperCase()] || "--mx"})" stroke-dasharray="${Math.max(0, len - gap).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`;
    off += len; return s;
  }).join("") : "";
  const first = mine.split("/")[0];
  return `<div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" r="50" cx="60" cy="60"/>${segs}</svg><span class="mid ${cls(first)}">${esc(mine)}</span></div>`;
}
function markModal() {
  const d = markKey && data ? markDetails(markKey) : null;
  if (!d) return "";
  const avgCls = d.mood ? ({ Good: "m5", Average: "m3", Bad: "m1" })[d.mood] : (d.value && d.num ? cls(Math.round(d.num)) : "");
  const i = markList.indexOf(d.key), nav = markList.length > 1 && i >= 0;
  const total = d.classmates.reduce((s, x) => s + x[1], 0);
  const cm = d.classmates.map(([v, n, md]) => `<div class="cmrow"><span class="mark xs ${cls(v) || ({ Good: "m5", Average: "m3", Bad: "m1" })[md] || ""}">${esc(v)}</span><span>${n} ${plural(n, ["ученик", "ученика", "учеников"])}</span>${total ? `<span class="pc">${Math.round((n / total) * 100)}%</span>` : ""}</div>`).join("");
  const plaques = d.pc || d.pp ? `<div class="plaques in-modal">${d.pc ? `<button class="plq" data-open-board="${esc(d.subject)}" data-bmode="class"><span class="dia">${d.pc}</span><b>Рейтинг<br>в классе ›</b></button>` : ""}${d.pp ? `<button class="plq" data-open-board="${esc(d.subject)}" data-bmode="all"><span class="dia s">${d.pp}</span><b>Рейтинг<br>в параллели ›</b></button>` : ""}</div>` : "";
  const first = d.mine.split("/")[0];
  const mine = cm ? donut(d.mine, d.classmates) : `<span class="mm-big ${cls(first)}">${esc(d.mine)}</span>`;
  return `<div class="modal-back sheet ${markAnim ? "nofade" : ""}" data-modal-back><div class="modal markmodal ${markAnim}" role="dialog" aria-modal="true" aria-labelledby="mtitle">
    <div class="mm-hero ${cls(first) || "m0"}"><div class="mm-when">${nativeIcon("calendar")}${esc(d.posted)}</div><div class="mm-hrow"><div><h3 id="mtitle">${esc(d.subject)}</h3><div class="mm-sub">${esc(d.work)}</div></div>
      <span class="mm-ic" aria-hidden="true">${d.icon}</span></div>
      <button class="mm-x" data-mark-close aria-label="Закрыть">${nativeIcon("close")}</button></div>
    ${d.teachers.length ? `<div class="mm-line"><span class="k">Учитель:</span> ${esc(d.teachers.join(", "))}</div>` : ""}
    ${d.theme ? `<div class="mm-line"><span class="k">Тема урока:</span> <span class="mm-theme">${esc(d.theme)}</span></div>` : ""}
    <div class="mm-box ${cm ? "" : "one"}"><div><b>Ваша оценка</b>${mine}
        <div class="mm-note">ср. балл</div>${d.value ? `<span class="mm-avg ${avgCls}">${esc(d.value)}${d.trend ? `<span aria-label="${d.trend === "↑" ? "оценка подняла средний балл" : "оценка опустила средний балл"}">${d.trend}</span>` : ""}</span>` : `<div class="mm-note">пока нет</div>`}</div>
      ${cm ? `<div><b>Одноклассники</b>${cm}</div>` : ""}</div>
    ${plaques}
    <div class="mbtns"><button class="safe" data-open-lesson="${esc(d.key)}">Описание урока</button><button class="alt" data-open-subject="${esc(d.subject)}"${gradeScopeAttrs(d.scope)}>Все оценки по предмету</button></div>
    ${nav ? `<div class="mm-nav"><button data-mark-nav="-1" ${i === 0 ? "disabled" : ""} aria-label="Новее">‹</button><span>${i + 1} из ${markList.length}</span><button data-mark-nav="1" ${i === markList.length - 1 ? "disabled" : ""} aria-label="Старше">›</button></div>` : ""}
  </div></div>`;
}
