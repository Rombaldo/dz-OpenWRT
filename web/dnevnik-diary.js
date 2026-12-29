// ---------- Оценки ----------
let marksView = "now", yearIdx = 0;
const termSel = {}, archiveTermSel = {};
const seg = (items, cur, attr, cls2 = "") => `<div class="seg ${cls2}">${items.map(([k, label]) => `<button class="${String(k) === String(cur) ? "on" : ""}" ${attr}="${esc(k)}">${esc(label)}</button>`).join("")}</div>`;

function markChip(v, small = true) {
  const t = String(v ?? "").trim();
  if (!t) return `<span class="dash">–</span>`;
  const first = t.split("/")[0];
  return `<span class="mark ${small ? "sm" : ""} ${cls(first)}">${esc(t)}</span>`;
}

// ---------- Посещаемость ----------
const plural = (n, f) => { const m = Math.abs(n) % 100, d = m % 10; return m > 10 && m < 20 ? f[2] : d > 1 && d < 5 ? f[1] : d === 1 ? f[0] : f[2]; };
const lessonsWord = (n) => `${n} ${plural(n, ["урок", "урока", "уроков"])}`;
const daysWord = (n) => `${n} ${plural(n, ["день", "дня", "дней"])}`;
// Сколько разных дней с пропусками (опоздания не считаем: на урок ученик всё же пришёл)
function missedDays(days) { return new Set((days || []).filter((d) => d.kind !== "late").map((d) => d.date)).size; }
const lessonsAndDays = (lessons, days) => (days ? `${lessonsWord(lessons)} <span style="white-space:nowrap">(${daysWord(days)})</span>` : lessonsWord(lessons));
const WDAY = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const ATT_ICON = { ill: "warning", absent: "warning", late: "clock" };
function lessonRanges(list) {
  const a = [...list].sort((x, y) => x - y), out = [];
  for (let i = 0; i < a.length; ) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j > i ? `${a[i]}–${a[j]}` : `${a[i]}`); i = j + 1; }
  return out.join(", ");
}
const daysGen = (n) => (n % 10 === 1 && n % 100 !== 11 ? "дня" : "дней");     // «из 41 дня», «из 42 дней»
// Сколько учебных дней было в периоде и в скольких из них ученик был в школе. Учебные дни берём из расписания (только для идущего года:
// за прошлые годы сайт расписание не отдаёт). День считается пропущенным целиком, если пропущены все его уроки; неполные дни считаем отдельно.
function schoolDayStats(t, y) {
  if (!y?.current || !t?.attendance) return null;
  const range = termRange(t);
  if (!range) return null;
  const today = todayIso(), last = range[1] < today ? range[1] : today, gone = {};
  for (const e of t.attendance.days || []) {
    if (e.kind === "late") continue;
    const set = (gone[e.date] ??= new Set());
    const nums = (e.lessons || []).length ? e.lessons : (e.items || []).map((i) => i.n);
    if (nums.length) nums.forEach((n) => set.add(Number(n))); else set.add("all");
  }
  let total = 0, full = 0, partial = 0;
  for (const [date, lessons] of schoolDayMap()) {
    if (date < range[0] || date > last) continue;
    total++;
    const set = gone[date];
    if (!set) continue;
    if (set.has("all") || lessons.every((l) => set.has(Number(l.n)))) full++; else partial++;
  }
  return total ? { total, attended: total - full, partial } : null;
}
const schoolDaysLine = (s) => (s ? `<br>Дней в школе: ${s.attended} из ${s.total}&nbsp;${daysGen(s.total)}${s.partial ? ` <span class="att-sub">(из них неполных: ${s.partial})</span>` : ""}` : "");
function attendanceCard(a, title = "Посещаемость", withDays = true, stats = null) {
  if (!a) return "";
  const absent = Number(a.absent) || 0, ill = Number(a.ill) || 0, late = Number(a.late) || 0, other = absent - ill;
  const parts = [];
  if (ill) parts.push(`${lessonsWord(ill)} по болезни`);
  if (other > 0) parts.push(`${lessonsWord(other)} по другим причинам`);
  const text = !absent && !late
    ? `<b>🎉 Пропусков и опозданий нет</b><br>Всего уроков: ${Number(a.total) || 0}${schoolDaysLine(stats)}`
    : `<b>Пропущено ${lessonsAndDays(absent, missedDays(a.days))}</b>${parts.length ? `<br>${parts.join(", ")}` : ""}${late ? `<br>Опозданий: ${late}` : ""}<br>Всего уроков: ${Number(a.total) || 0}${schoolDaysLine(stats)}`;
  const days = withDays && (a.days || []).length ? `<details><summary>Показать дни (${a.days.length})</summary>${a.days.map((d) => {
    const dt = parse(d.date);
    return `<div class="att-day"><span>${nativeIcon(ATT_ICON[d.kind] || "warning")}</span><b>${dt.getDate()} ${MONTHS[dt.getMonth()]}, ${WDAY[dt.getDay()]}</b>
      <span>${esc(d.name)}${(d.lessons || []).length ? `, ${(d.lessons || []).length > 1 ? "уроки" : "урок"} ${esc(lessonRanges(d.lessons))}` : ""}</span></div>`; }).join("")}</details>` : "";
  return `<div class="card att ${absent || late ? "warn" : ""}"><div class="att-title">${esc(title)}</div>
    <div class="att-head"><div class="att-pct"><strong>${Number(a.percent) || 0}%</strong><span>на уроках</span></div><div class="att-text">${text}</div></div>${days}</div>`;
}
function attendanceYear(y) {
  const rows = (y.terms || []).filter((t) => t.attendance);
  if (!rows.length) return "";
  const total = rows.reduce((s, t) => s + (Number(t.attendance.total) || 0), 0), absent = rows.reduce((s, t) => s + (Number(t.attendance.absent) || 0), 0);
  const pct = total ? Math.round((100 * (total - absent)) / total) : 100;
  const lab = y.periodLabel === "тр" ? "тр" : "пер.";
  const all = rows.map((t) => schoolDayStats(t, y)).filter(Boolean);
  const yearStats = all.length ? { total: all.reduce((s, x) => s + x.total, 0), attended: all.reduce((s, x) => s + x.attended, 0), partial: all.reduce((s, x) => s + x.partial, 0) } : null;
  return `<div class="card att ${absent ? "warn" : ""}" style="margin-top:12px"><div class="att-title">Посещаемость за год</div>
    <div class="att-head"><div class="att-pct"><strong>${pct}%</strong><span>на уроках</span></div>
    <div class="att-text"><b>${absent ? `Пропущено ${lessonsAndDays(absent, missedDays(rows.flatMap((t) => t.attendance.days || [])))}` : "🎉 Пропусков нет"}</b><br>Всего уроков: ${total}${schoolDaysLine(yearStats)}</div></div>
    <div class="att-terms">${rows.map((t) => `<div><span>${esc(t.number)} ${lab}</span><span>${t.attendance.absent ? `пропущено ${lessonsAndDays(Number(t.attendance.absent) || 0, missedDays(t.attendance.days))}` : "без пропусков"} · ${Number(t.attendance.percent) || 0}%</span></div>`).join("")}</div></div>`;
}
function gradeAttendanceCard(y, t) {
  return t ? attendanceCard(t.attendance, `Посещаемость (${t.number} ${y.periodLabel === "тр" ? "тр" : "пер."})`, true, schoolDayStats(t, y)) : "";
}

// ---------- Экран «Посещаемость»: календарь по дням ----------
const MONTHS_FULL = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const MONTHS_GEN = MONTHS;
const WD_FULL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
let attDay = null, attTerm = {};

function schoolDayMap() { const m = new Map(); for (const d of data.days || []) { const ls = d.lessons.filter((l) => !l.canceled); if (ls.length) m.set(d.date, ls); } return m; }
function termRange(t) {
  const ds = (t.attendance?.days || []).map((d) => d.date).sort();
  const start = t.start || ds[0], finish = t.finish || ds[ds.length - 1];
  return start && finish ? [start, finish] : null;
}

function calendarHtml(t, y) {
  const range = termRange(t);
  if (!range) return "";
  const [start, finish] = range, today = todayIso();
  const byDay = {};
  for (const d of t.attendance.days) (byDay[d.date] ??= []).push(d);
  const school = y.current ? schoolDayMap() : null;
  let cur = parse(start); cur = new Date(cur.getFullYear(), cur.getMonth(), 1);
  const end = parse(finish);
  let out = "";
  while (cur <= end) {
    const yr = cur.getFullYear(), mo = cur.getMonth(), n = new Date(yr, mo + 1, 0).getDate();
    const lead = (new Date(yr, mo, 1).getDay() + 6) % 7;                   // неделя начинается с понедельника
    let cells = "";
    for (let i = 0; i < lead; i++) cells += `<span class="cal-cell blank"></span>`;
    for (let d = 1; d <= n; d++) {
      const dt = new Date(yr, mo, d), date = iso(dt), wd = dt.getDay(), ents = byDay[date];
      if (date < start || date > finish) { cells += `<span class="cal-cell blank"></span>`; continue; }
      let kind;
      if (ents) kind = ents.some((e) => e.kind === "absent") ? "absent" : ents.some((e) => e.kind === "ill") ? "ill" : "late";
      else if (school) kind = school.has(date) ? (date <= today ? "ok" : "future") : "none";
      else kind = wd === 0 || wd === 6 ? "none" : "ok";   // за прошлые годы расписания нет: будни без пропусков считаем днями на уроках
      const cl = `cal-cell ${kind} ${date === today ? "today" : ""} ${date === attDay ? "sel" : ""}`;
      cells += kind === "none" ? `<span class="${cl}">${d}</span>` : `<button class="${cl}" data-aday="${date}" aria-label="${d} ${MONTHS_GEN[mo]}">${d}</button>`;
    }
    out += `<div class="cal-month"><div class="cal-title">${MONTHS_FULL[mo]} ${yr}</div><div class="cal-grid">
      ${["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map((w) => `<span class="cal-wd">${w}</span>`).join("")}${cells}</div></div>`;
    cur = new Date(yr, mo + 1, 1);
  }
  return out;
}

function dayInfoHtml(t, y) {
  if (!attDay) return `<div class="att-hint">Нажмите на день в календаре, чтобы увидеть подробности.</div>`;
  const dt = parse(attDay), title = `${dt.getDate()} ${MONTHS_GEN[dt.getMonth()]}, ${WD_FULL[dt.getDay()]}`;
  const ents = (t.attendance?.days || []).filter((d) => d.date === attDay);
  let body;
  if (ents.length) {
    body = ents.map((e) => {
      const items = e.items?.length ? e.items.map((i) => `<div>${esc(i.n)} урок: ${esc(i.subject)}</div>`).join("")
        : e.lessons?.length ? `<div>${e.lessons.length > 1 ? "уроки" : "урок"} ${esc(lessonRanges(e.lessons))}</div>` : "";
      return `<div class="dp-row"><span>${nativeIcon(ATT_ICON[e.kind] || "warning")}</span><div><b>${esc(e.name)}</b><div class="dp-items">${items}</div></div></div>`;
    }).join("");
  } else if (y.current) {
    const ls = schoolDayMap().get(attDay);
    body = ls ? `<div class="dp-row"><span>${nativeIcon(attDay <= todayIso() ? "check" : "calendar")}</span><div><b>${attDay <= todayIso() ? "Был на всех уроках" : "Уроки ещё впереди"}</b>
      <div class="dp-items">${ls.map((l) => `<div>${esc(l.n)} урок: ${esc(l.subject)}</div>`).join("")}</div></div></div>`
      : `<div class="dp-row"><span>${nativeIcon("home")}</span><div><b>Выходной день или уроков не было</b></div></div>`;
  } else {
    body = `<div class="dp-row"><span>${nativeIcon("check")}</span><div><b>Был на уроках</b></div></div>`;
  }
  return `<div class="card dayinfo"><h3>${esc(title)}</h3>${body}</div>`;
}

function attDaysList(t) {
  const days = t.attendance?.days || [];
  if (!days.length) return "";
  return `<h2>Дни с пропусками</h2><div class="card att-list">${days.map((d) => {
    const dt = parse(d.date), subjects = [...new Set((d.items || []).map((i) => i.subject))];
    return `<div class="att-day"><span>${nativeIcon(ATT_ICON[d.kind] || "warning")}</span><b>${dt.getDate()} ${MONTHS[dt.getMonth()]}, ${WDAY[dt.getDay()]}</b>
      <span><b>${esc(d.name)}${d.lessons?.length ? `, ${d.lessons.length > 1 ? "уроки" : "урок"} ${esc(lessonRanges(d.lessons))}` : ""}</b>${subjects.length ? esc(subjects.join(", ")) : ""}</span></div>`;
  }).join("")}</div>`;
}

function yearNavHtml(years, y) {
  return `<div class="nav yearnav"><button data-year="1" ${yearIdx >= years.length - 1 ? "disabled" : ""} aria-label="Прошлый год">‹</button>
    <div class="ttl">${esc(y.label)} (${esc(y.className)})<small>${y.current ? "этот учебный год" : "прошлый учебный год"}</small></div>
    <button data-year="-1" ${yearIdx <= 0 ? "disabled" : ""} aria-label="Следующий год">›</button></div>`;
}

function viewAttendance() {
  const years = data.years || [];
  if (!years.length) return `<div class="empty">${emptyArt("calendar")}Данные о посещаемости появятся после следующего обновления.</div>`;
  yearIdx = Math.max(0, Math.min(years.length - 1, yearIdx));
  const y = years[yearIdx], terms = y.terms.filter((t) => t.attendance);
  let out = yearNavHtml(years, y);
  if (!terms.length) return out + `<div class="empty">${emptyArt("sprout")}За этот год данных о посещаемости нет.</div>`;
  let sel = attTerm[y.label];
  if (!sel || !terms.some((t) => String(t.number) === sel)) sel = String(terms[terms.length - 1].number);
  attTerm[y.label] = sel;
  const t = terms.find((x) => String(x.number) === sel), lab = y.periodLabel === "тр" ? "тр" : "пер.";
  out += seg(terms.map((x) => [String(x.number), `${x.number} ${lab}`]), sel, "data-aterm", "small");
  out += `<div style="margin-top:12px">${attendanceCard(t.attendance, "Посещаемость", false, schoolDayStats(t, y))}</div>`;
  out += `<div class="legend"><span><i class="l-ok"></i>был на уроках</span><span><i class="l-ill"></i>болезнь</span>
    <span><i class="l-absent"></i>пропуск</span><span><i class="l-late"></i>опоздание</span><span><i class="l-none"></i>нет уроков</span></div>`;
  out += calendarHtml(t, y) + dayInfoHtml(t, y) + attDaysList(t);
  if (!y.current) out += `<div class="term-sub" style="margin-top:12px">За прошлые годы сайт не сообщает, какие дни были учебными, поэтому зелёным отмечены все будни без пропусков (в праздники и каникулы это могло быть не так), а выходные бледными цифрами.</div>`;
  return out;
}

function viewYears(finalOnly = false) {
  const years = data.years || [];
  if (!years.length) return `<div class="empty">${emptyArt("book")}Итоговые оценки появятся после следующего обновления.</div>`;
  yearIdx = Math.max(0, Math.min(years.length - 1, yearIdx));
  const y = years[yearIdx];
  const lab = y.periodLabel === "тр" ? "тр" : "пер.";
  const sel = finalOnly ? "final" : archiveGradeChoice(y);
  let out = yearNavHtml(years, y);
  if (!finalOnly) out += seg([...y.terms.map((t) => [String(t.number), `${t.number} ${lab}`]), ["final", "Итог"]], sel, "data-term", "small");

  if (sel === "final") {
    const cols = y.columns || 3;
    out += `<div class="fin" style="--cols:${cols + 1}"><div class="h">Предмет</div>${Array.from({ length: cols }, (_, i) => `<div class="h">${i + 1} ${lab}</div>`).join("")}<div class="h">Год</div>`;
    for (const r of y.final) {
      out += `<div class="rowline"></div><div class="sn">${esc(r.name)}</div>${Array.from({ length: cols }, (_, i) => `<div class="c">${markChip(r.periods[i])}</div>`).join("")}<div class="c">${markChip(r.year)}</div>`;
    }
    out += `</div>`;
    if (!y.final.length) out = out.replace(/<div class="fin".*$/s, `<div class="empty">Итоговых оценок за этот год пока нет.</div>`);
    return out + `<div class="term-sub" style="margin-top:10px">«–» — оценка за период ещё не выставлена.</div>` + attendanceYear(y);
  }
  const t = y.terms.find((x) => String(x.number) === sel);
  return out + gradePeriodCards(y, t);
}

const gradePeriodLabel = (year, term) => term.name || `${term.number} ${year.periodLabel === "тр" ? "триместр" : "период"}`;

function defaultGradeTerm(year) {
  const terms = [...(year?.terms || [])].sort((a, b) => a.number - b.number);
  const today = todayIso();
  return terms.find((term) => term.start && term.finish && term.start <= today && today <= term.finish) ||
    terms.filter((term) => term.start && term.start <= today).at(-1) || terms.at(-1);
}

function selectedGradeTerm(year) {
  return year?.terms.find((term) => String(term.number) === termSel[year.label]) || defaultGradeTerm(year);
}

function archiveGradeChoice(year) {
  const saved = archiveTermSel[year.label];
  if (saved === "final" || year.terms.some((term) => String(term.number) === saved)) return saved;
  return year.current ? String(selectedGradeTerm(year)?.number ?? "final") : "final";
}

function gradeRatingApplies(year, term) {
  if (!year) return true;
  if (!year.current || term !== defaultGradeTerm(year)) return false;
  const period = ratingData()?.period?.trim();
  if (!period || !term) return true;
  // Сайт может прислать рейтинг предыдущего периода даже после смены триместра.
  const number = /^(\d+)(?:-й|-я|-е)?(?:\s|$)/i.exec(period)?.[1];
  if (number && Number(number) !== term.number) return false;
  const kind = (label) => /триместр|четверт|полугоди|семестр/i.exec(label)?.[0].toLowerCase();
  const ratingKind = kind(period), termKind = kind(term.name);
  return !ratingKind || !termKind || ratingKind === termKind;
}

function gradeSubjects(year, term) {
  const detailed = !year || (year.current && !term) ? allMarks() :
    year.current && term.start && term.finish ? allMarks().filter((mark) => mark.date >= term.start && mark.date <= term.finish) : [];
  const bySubject = new Map();
  for (const mark of detailed) {
    if (!bySubject.has(mark.subject)) bySubject.set(mark.subject, []);
    bySubject.get(mark.subject).push(mark);
  }
  const subjects = term?.subjects;
  if (!subjects) return [...bySubject].map(([name, marks]) => ({ name, marks }));

  return subjects.map(({ name, marks, average }) => {
    const fromLessons = bySubject.get(name) || [];
    // У архива нет идентификаторов работ. Связываем оценки только при совпадении полного набора.
    const values = marks.map((value) => String(value).trim());
    const sortedValues = [...values].sort();
    const sameMarks = fromLessons.length === values.length &&
      fromLessons.map((mark) => mark.value).sort().every((value, i) => value === sortedValues[i]);
    return { name, average, marks: sameMarks ? fromLessons : values.reverse().map((value) => ({ subject: name, value })) };
  });
}

function gradePeriodCards(year, term, showRating = false) {
  const subjects = gradeSubjects(year, term);
  const scope = term ? { year: year.label, term: term.number } : null;
  const live = gradeRatingApplies(year, term);
  subjects.sort((a, b) => (b.marks[0]?.created || "").localeCompare(a.marks[0]?.created || "") || a.name.localeCompare(b.name, "ru"));
  const cards = subjects.length ? `<div class="cards2">${subjects.map(({ name, marks, average }) => subjectCard(name, marks, { average, live, scope })).join("")}</div>` :
    `<div class="empty">${emptyArt("star")}${term ? "В этом периоде оценок пока нет." : "Оценок пока нет."}</div>`;
  const attendance = gradeAttendanceCard(year, term);
  return (showRating && live ? ratingPlaques() : "") + cards +
    (attendance ? `<div style="margin-top:12px">${attendance}</div>` : "");
}

function gradePickerScreen(sc) {
  const years = data.years || [], year = years[yearIdx] || years[0];
  const { kind } = sc;
  const byYear = kind === "year";
  const title = byYear ? "Учебный год" : "Периоды";
  const current = byYear ? year?.label : String(selectedGradeTerm(year)?.number ?? "");
  const options = byYear ? years.map((item) => [item.label, item.label]) :
    (year?.terms || []).map((item) => [String(item.number), gradePeriodLabel(year, item)]);
  if (!options.some(([value]) => value === sc.value)) sc.value = options.some(([value]) => value === current) ? current : options[0]?.[0];
  return { html: `<button class="grade-sheet-backdrop" data-scr-back type="button" tabindex="-1" aria-hidden="true"></button>
    <section class="grade-sheet" role="dialog" aria-modal="true" aria-labelledby="grade-sheet-title">
      <h2 id="grade-sheet-title">${title}</h2>
      ${options.map(([value, name]) => `<button type="button" data-grade-select="${kind}" data-value="${esc(value)}"
        aria-pressed="${sc.value === value}">${esc(name)}${nativeIcon("check")}</button>`).join("")}
      <button class="grade-sheet-confirm" type="button" data-grade-confirm${options.length ? "" : " disabled"}>Выбрать</button>
    </section>` };
}

function viewMarks() {
  const years = data.years || [];
  const hasYears = years.length > 0;
  const year = years[yearIdx] || years[0];
  const term = selectedGradeTerm(year);
  const archiveChoice = marksView === "years" && year ? archiveGradeChoice(year) : null;
  const finalView = marksView === "final" || archiveChoice === "final";
  const shownTerm = marksView === "att" ? year?.terms.find((item) => String(item.number) === attTerm[year.label] && item.attendance) ||
    year?.terms.filter((item) => item.attendance).at(-1) :
    archiveChoice ? year.terms.find((item) => String(item.number) === archiveChoice) : term;
  const controls = hasYears ? `<div class="grade-controls">
    <button type="button" data-grade-picker="year" aria-haspopup="dialog" aria-label="Учебный год, ${esc(year.label)}">${nativeIcon("calendar")}<span>${esc(year.label)}</span></button>
    <button type="button" data-grade-picker="period" aria-haspopup="dialog"${year.terms.length ? "" : " disabled"}><span>${!finalView && shownTerm ? esc(gradePeriodLabel(year, shownTerm)) : "Период"}</span></button>
    <button type="button" data-grade-final aria-pressed="${finalView}">Итоговые</button></div>` : "";
  const tabs = hasYears ? seg([["now", "Оценки"], ["years", "Годы и итоги"], ["att", "Посещаемость"]], finalView ? "years" : marksView, "data-mview", "three") : "";
  const surface = (content) => `${studentContext()}${controls}<section class="grades-body">${content}${tabs}</section>`;
  if (hasYears && marksView === "years") return [surface(viewYears()), ""];
  if (hasYears && marksView === "final") return [surface(viewYears(true)), ""];
  if (hasYears && marksView === "att") return [surface(viewAttendance()), ""];
  return [surface(gradePeriodCards(year, term, true)), ""];
}

// ---------- Расписание ----------
// ---------- Учителя ----------
let planView = "days", planHomeworkOnly = false, savedDiaryPosition = null;
const teachersOf = (subject) => data?.teachers?.[subject] || [];
const teacherShort = (subject) => (settings.teachers ? teachersOf(subject).map((t) => t.short || t.name).join(", ") : "");
function viewTeachers() {
  const names = Object.keys(data.teachers || {}).filter((n) => (data.teachers[n] || []).length).sort((a, b) => a.localeCompare(b, "ru"));
  if (!names.length) return `<div class="empty">${emptyArt("teacher")}Учителя появятся после следующего обновления.</div>`;
  return `<div class="card">${names.map((n) => {
    const s = subj(n);
    return `<div class="teacher-row" style="${s.style}"><div class="ic">${s.icon}</div><div><b>${esc(n)}</b>${teachersOf(n).map((t) =>
      `<div class="tn">${esc(t.name)}${t.role ? ` <span class="tr">· ${esc(t.role)}</span>` : ""}</div>`).join("")}</div></div>`;
  }).join("")}</div>`;
}

function viewPlan() {
  const hasTeachers = Object.values(data?.teachers || {}).some((t) => t.length);
  if (hasTeachers && planView === "teachers") return [`<div class="settings"><button class="back" type="button" data-pview="days">‹ Дневник</button><h1>Учителя</h1>${viewTeachers()}</div>`, ""];
  const days = [...(data?.days || [])].sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date(), today = scheduleToday(now);
  // Сайт иногда пропускает выходные целиком. В ленте APK у них есть отдельные карточки.
  if (days.length > 1) {
    const byDate = new Set(days.map((day) => day.date));
    const first = parse(days[0].date), last = parse(days.at(-1).date);
    for (const date = new Date(first); date <= last; date.setDate(date.getDate() + 1)) {
      const weekday = date.getDay(), key = iso(date);
      if ((weekday === 0 || weekday === 6) && !byDate.has(key)) {
        days.push({ date: key, lessons: [] });
      }
    }
    days.sort((a, b) => a.date.localeCompare(b.date));
  }
  const focus = days.find((day) => day.date >= today) ?? days[days.length - 1];
  const done = homeworkMarks();
  const weekDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
  const sections = days.map((day) => {
    const date = esc(day.date), heading = `schedule-date-${date}`, first = parse(day.date);
    const last = new Date(first);
    last.setDate(first.getDate() + 6);
    const week = first.getDay() === 1 ? ` data-week="Неделя ${esc(weekDate.format(first))}-${esc(weekDate.format(last))}"` : "";
    return `<section class="schedule-day" data-art="${dayIllustration(day, done)}" data-date="${date}" aria-labelledby="${heading}"${week}${day === focus ? ' id="schedule-focus"' : ""}>
      <h2 class="schedule-date" id="${heading}"><time datetime="${date}">${esc(compactDate.format(first))}</time>${day.date === today ? ' <span class="rel">Сегодня</span>' : ""}</h2>
      ${dayScheduleCard(day, now, today, done, true)}
    </section>`;
  }).join("");
  const placeholder = data?.status?.error ? `<div class="daybook-state" role="status"><strong>Ошибка загрузки</strong><p>Данные о расписании не загрузились</p>
    <button type="button" data-daybook-retry>${nativeIcon("retry")} Повторить попытку</button></div>` :
    `<p class="daybook-state" role="status">${!data || data.status?.syncing ? "Загружаем расписание…" : "Расписания пока нет"}</p>`;
  return [`<div class="daybook-context">${studentContext()}</div>
    <div class="daybook-content"><button type="button" class="schedule-today" data-today hidden>К сегодняшнему дню</button>
      <div class="schedule-feed" role="region" aria-label="Расписание по дням" tabindex="0">${sections || placeholder}</div>
      ${sections ? `<div class="daybook-filter" role="group" aria-label="Фильтр уроков">
        <button type="button" data-plan-filter="all" aria-pressed="${!planHomeworkOnly}">Все</button>
        <button type="button" data-plan-filter="homework" aria-pressed="${planHomeworkOnly}">Только ДЗ</button></div>` : ""}</div>`, ""];
}

function diaryPosition(feed) {
  if (!feed) return null;
  const scroll = feed.scrollTop;
  const days = [...feed.querySelectorAll(".schedule-day")];
  const day = [...days].reverse().find((entry) => entry.offsetTop <= scroll + 1) || days[0];
  return day ? { date: day.dataset.date, offset: scroll - day.offsetTop, atFocus: day.id === "schedule-focus" && scroll - day.offsetTop < 24 } : null;
}

function updateScheduleToday(feed) {
  const day = $("#schedule-focus"), button = $(".schedule-today");
  if (!day) return;
  const y = day.offsetTop - feed.scrollTop;
  button.hidden = y > -24 && y < feed.clientHeight - 36;
}

function scrollScheduleToToday(animate = false) {
  const day = $("#schedule-focus");
  if (!day) return;
  const behavior = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto";
  day.parentElement.scrollTo({ top: day.offsetTop, behavior });
}

// Переключение дня в «Домашке» по одному дню: стрелками или свайпом
let pageAnim = "";
const pagedNow = () => !showSettings && !showSetup && !confirmStep && !markKey && !screens.length && !!data?.days?.length &&
  tab === "homework" && settings.hwMode === "pages";
function shiftPage(delta) {
  const dates = schoolDays().map((d) => d.date);
  const next = Math.max(0, Math.min(dates.length - 1, dates.indexOf(hwDate) + delta));
  if (dates[next] === hwDate) return;
  hwDate = dates[next];
  pageAnim = delta > 0 ? "from-right" : "from-left";
  render();
}
let touch = null;
document.addEventListener("touchstart", (e) => {
  touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), el: e.target } : null;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (touch && markKey && markList.length > 1 && e.target.closest?.(".markmodal")) {                  // листание оценок свайпом внутри карточки
    const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) markStep(dx < 0 ? 1 : -1);
    return;
  }
  if (!touch || !settings.swipe || !pagedNow()) return;
  if (touch.el?.closest?.(".rstrip, .chips, .nav, nav.tabs, header, .seg")) { touch = null; return; }      // лента оценок и кнопки листаются сами, дни не трогаем
  const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y, fast = Date.now() - touch.t < 900;
  touch = null;
  if (fast && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) shiftPage(dx < 0 ? 1 : -1);
}, { passive: true });
