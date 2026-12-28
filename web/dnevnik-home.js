// ---------- помощники ----------
function schoolDays() { return data.days.filter((d) => d.lessons.some((l) => !l.canceled)); }
function focusDate() {
  const today = todayIso(), days = schoolDays();
  if (days.some((d) => d.date === today)) return today;   // сегодняшний день всегда виден, если сегодня есть уроки
  return days.find((d) => d.date > today)?.date ?? null;
}
const cls = (v) => ({ 5: "m5", 4: "m4", 3: "m3", 2: "m2", 1: "m1", "ЗЧ": "m5", "ЗАЧ": "m5" }[String(v).trim().toUpperCase()] ?? "");
const markKeyOf = (date, li, mi) => `${date}|${li}|${mi}`;     // где искать оценку: день, номер урока в дне, номер оценки в уроке
// Оценка в строке урока (Домашка, Расписание): нажатие открывает карточку оценки
const tapMark = (date, li, mi, m, subject) => `<span class="mark sm tap ${cls(m.value)}" role="button" tabindex="0" data-mark="${esc(markKeyOf(date, li, mi))}" aria-label="Оценка ${esc(m.value)}, ${esc(subject)}: подробности">${esc(m.value)}</span>`;
function allMarks() {
  const out = [];
  for (const d of data.days || []) d.lessons.forEach((l, li) => l.marks.forEach((m, mi) =>
    out.push({ key: markKeyOf(d.date, li, mi), date: d.date, subject: l.subject, value: String(m.value ?? "").trim(), work: m.work, created: m.created || d.date })));
  return out.sort((a, b) => (b.created > a.created ? 1 : -1));
}
function dayIllustration(day, done) {
  if (!day.lessons.length) return "empty";
  const assigned = day.lessons.filter(hasHw);
  if (assigned.length && assigned.every((lesson) => done[`${day.date}|${lesson.subject}|${lesson.n}`])) return "done";
  const [year, month, date] = day.date.split("-").map(Number);
  const dayOfYear = 1 + (Date.UTC(year, month - 1, date) - Date.UTC(year, 0, 1)) / 86400000;
  return ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"][dayOfYear % 7];
}
const compactDate = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "short" });

function studentAvatar(kind) {
  const avatar = data?.student?.avatarUrl;
  let photo = "";
  if (typeof avatar === "string" && avatar) {
    try {
      const url = new URL(avatar);
      if (url.protocol === "https:" && !url.username && !url.password &&
          (url.hostname === "dnevnik.ru" || url.hostname.endsWith(".dnevnik.ru") || url.hostname.endsWith(".csdnevnik.ru"))) {
        photo = `<img src="${esc(url.href)}" alt="" referrerpolicy="no-referrer" data-student-photo>`;
      }
    } catch {}
  }
  return `<span class="${kind}" aria-hidden="true">${photo}</span>`;
}

document.addEventListener("error", (event) => {
  if (event.target.matches?.("[data-student-photo]")) event.target.remove();
}, true);

function studentContext(withClass = false) {
  const name = data?.student?.name || config.name || "Дневник";
  const school = data?.student?.school;
  const group = data?.student?.classGroupId;
  const classButton = withClass && /^\d{1,20}$/.test(group || "") ?
    '<button type="button" class="important-class" data-profile-section="class">Мой класс</button>' : "";
  return `<div class="student-context"><div class="important-person">
    ${studentAvatar("important-initial")}
    <div><b>${esc(name)}</b>${school ? `<small>${esc(school)}</small>` : ""}</div>
  </div>${classButton}</div>`;
}

const rosterByScreen = new WeakMap();
const ageWord = new Intl.PluralRules("ru");
const ageUnits = { one: "год", few: "года", many: "лет", other: "лет" };

async function loadClassRoster(screen) {
  let roster = { members: [], birthdays: [] };
  try {
    const response = await fetch("cgi-bin/data?class=1", { cache: "no-store" });
    if (response.ok) {
      const body = await response.json();
      if (Array.isArray(body.members)) roster = {
        members: body.members, birthdays: Array.isArray(body.birthdays) ? body.birthdays : [],
      };
    }
  } catch {}
  rosterByScreen.set(screen, roster);
  if (screens.at(-1) === screen) renderScreen();
}

function classRosterScreen(screen) {
  const { members, birthdays } = rosterByScreen.get(screen) || {};
  const notice = window.__DATA__ ? "Список доступен в онлайн-версии дневника." :
    members ? "Список класса пока недоступен." : "Загружаем список класса…";
  const rows = members?.map(({ name, age }) => {
    const initial = name.trim().slice(0, 1);
    return `<li><span class="class-initial" aria-hidden="true">${esc(initial)}</span><div><b>${esc(name)}</b>
      ${Number.isInteger(age) ? `<small>${age} ${ageUnits[ageWord.select(age)]}</small>` : ""}</div></li>`;
  }).join("");
  const greetings = birthdays?.map(name => `<article class="set-card class-birthday">
    <span aria-hidden="true">🎉</span><div><h2>День рождения!</h2><p>${esc(name)} празднует сегодня день рождения</p></div>
  </article>`).join("") || "";
  return { html: scrTop("Мой класс", data?.student?.class || "") + greetings +
    (rows ? `<ul class="set-card class-roster">${rows}</ul>` :
      `<div class="set-card" role="status">${notice}</div>`), theme: "profile-sub" };
}

function dayScheduleCard(day, today, mins, done, daybook = false) {
  const { date } = day, isToday = date === today;
  const keyOf = (lesson) => `${date}|${lesson.subject}|${lesson.n}`;
  const homework = day.lessons.filter(hasHw), total = homework.length;
  const completed = homework.filter((lesson) => done[keyOf(lesson)]).length;
  const summary = `<div class="daybook-progress"><div class="daybook-progress-line">${total ? `
      <i class="daybook-icon ${completed === total ? "daybook-checked" : "daybook-homework"}" aria-hidden="true"></i><strong>${completed}/${total}</strong><span>${isToday ? "ДЗ на сегодня" : "ДЗ на день"}</span>
      <button type="button" class="daybook-share" data-share-homework="${esc(date)}" aria-label="Поделиться домашним заданием"><i class="daybook-icon" aria-hidden="true"></i></button>` : `<span>${day.lessons.length ? "Нет заданий" : "Нет уроков"}</span>`}</div>
      ${total ? `<progress value="${completed}" max="${total}" aria-label="Выполнено домашних заданий"></progress>` : ""}</div>`;
  return `<div class="schedule-lessons">${summary}${day.lessons.map((l, li) => {
    if (daybook && planHomeworkOnly && !hasHw(l)) return "";
    const on = isToday && !l.canceled && mins >= hhmm(l.start) && mins < hhmm(l.end);
    const key = keyOf(l), isDone = !!done[key], teacher = teacherShort(l.subject);
    const marks = l.marks.map((m, mi) => tapMark(date, li, mi, m, l.subject)).join("");
    return `<article class="lesson ${l.canceled ? "off" : ""} ${on ? "now" : ""}" data-lesson-card="${esc(`${date}|${li}`)}">
      <div class="lesson-head">
        <i class="lesson-watermark" aria-hidden="true">${originalSubjectIcon(l.subject)}</i>
        <button type="button" class="t" data-open-lesson="${esc(`${date}|${li}`)}"><b>${esc(l.n)}. ${esc(l.subject)}</b>${on ? '<span class="now-tag">идёт сейчас</span>' : ""}
          <span>${esc(l.start)}–${esc(l.end)}${teacher ? ` · ${esc(teacher)}` : ""}${l.canceled ? " · отменён" : ""}</span>${l.theme ? `<span class="theme">${esc(l.theme)}</span>` : ""}</button>
        ${marks ? `<div class="lesson-marks">${marks}</div>` : ""}
      </div>
      ${hasHw(l) ? `<div class="strip ${isDone ? "done" : ""}" data-key="${esc(key)}">
        <div class="stext">${!noHw(l.homework) ? `<div class="text">${esc(l.homework)}</div>` : ""}${fileChips(l, `${date}|${li}`)}</div>
        <button type="button" class="check" aria-label="Домашнее задание выполнено" aria-pressed="${isDone}">${isDone ? "✓" : ""}</button>
      </div>` : ""}
    </article>`;
  }).join("")}</div>`;
}

// ---------- Домашка: лента дней, как в приложении Дневник.ру ----------
const hasHw = (l) => !l.canceled && (!noHw(l.homework) || (l.files || []).length > 0);
const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);
let showPast = settings.showPast;

const isImageFile = (file) => /^(jpe?g|png|gif|webp)$/i.test(file.ext) && /^https?:\/\//i.test(file.url || "");
const isDocumentFile = (file) => /^(pdf|docx?|pptx|dox)$/i.test(file.ext);
function fileChips(l, lessonKey = "") {
  return (l.files || []).map((f, index) => {
    const title = `${f.name}.${f.ext}`;
    if (/^https?:\/\//i.test(f.url || "")) {
      const key = `${esc(lessonKey)}|${index}`;
      const preview = !lessonKey ? "" : isImageFile(f) ? ` data-photo="${key}"`
        : isDocumentFile(f) ? ` data-document="${key}"` : "";
      return `<a class="file" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"${preview}>
        ${nativeIcon("attachment", "fic")}
        <span class="fn">${esc(title)}</span><span class="fs">${fmtSize(f.size)} · открыть</span></a>`;
    }
    return `<div class="file off">${nativeIcon("attachment", "fic")}<span class="fn">${esc(title)}</span>
      <span class="fs">ссылка недоступна, смотри на сайте</span></div>`;
  }).join("");
}

function dayCard(d, done, focusId, paged = false) {
  const keyOf = (l) => `${d.date}|${l.subject}|${l.n}`;
  const list = d.lessons.filter((l) => hasHw(l));
  const dn = list.filter((l) => done[keyOf(l)]).length, total = list.length, rr = rel(d.date);
  const label = rr === "Сегодня" ? "ДЗ на сегодня" : "ДЗ на день";
  const allDone = total > 0 && dn === total;
  const lessons = d.lessons.map((l, li) => {
    const s = subj(l.subject), key = keyOf(l), isDone = !!done[key];
    const strip = hasHw(l) ? `<div class="strip ${isDone ? "done" : ""}" data-key="${esc(key)}">
        <div class="stext">${!noHw(l.homework) ? `<div class="text">${esc(l.homework)}</div>` : ""}${fileChips(l, `${d.date}|${li}`)}</div>
        <button type="button" class="check" aria-label="Сделано" aria-pressed="${isDone}">${isDone ? "✓" : ""}</button></div>` : "";
    return `<div class="lesson2 ${l.canceled ? "off" : ""}" style="${s.style}">
      <div class="lhead" data-toggle><span class="lic">${s.icon}</span>
        <div class="lt"><b>${esc(l.n)}. ${esc(l.subject)}</b><span>${esc(l.start)}–${esc(l.end)}${l.canceled ? " · урок отменён" : ""}</span></div>
        ${l.marks.map((m, mi) => tapMark(d.date, li, mi, m, l.subject)).join("")}<span class="chev">›</span></div>
      <div class="ldetails">${teacherShort(l.subject) ? `<div><b>Учитель:</b> ${esc(teacherShort(l.subject))}</div>` : ""}${l.theme ? `<b>Тема урока:</b> ${esc(l.theme)}` : "Тема урока пока не указана"}</div>
      ${strip}</div>`;
  }).join("");
  return `<section class="day ${allDone ? "all-done" : ""}" ${d.date === focusId ? 'id="focus-day"' : ""}>${scene(d.date)}
    ${paged ? "" : `<div class="dtitle ${d.date === focusId ? "" : "tap"}" ${d.date === focusId ? "" : 'data-today role="button" tabindex="0" aria-label="Перейти к сегодняшнему дню"'}>${esc(WD[d.weekday] ?? d.weekday)}, ${dayName(d.date)}${rr ? ` <span class="rel">${rr}</span>` : ""}</div>`}
    <div class="dprog"><span class="dpi">☑</span>${total
      ? `<b>${dn}/${total}</b> <span>${label}</span>` : `<span>Домашки нет 🎉</span>`}</div>
    ${total ? `<div class="bar"><i style="width:${Math.round((dn / total) * 100)}%"></i></div>` : ""}
    ${allDone ? `<div class="cheer">Всё сделано! Можно отдыхать 🎉</div>` : ""}
    <div class="lessons2">${lessons}</div></section>`;
}

// Стрелки и заголовок дня в «Домашке» по одному дню
function pagerHtml(dates, date, target) {
  const i = dates.indexOf(date), day = data.days.find((d) => d.date === date), r = rel(date);
  const away = target && target !== date;
  return `<div class="nav">${scene(date)}<button data-nav="-1" ${i === 0 ? "disabled" : ""} aria-label="Раньше">‹</button>
    <button class="ttl" data-today aria-label="${away ? "Вернуться к сегодняшнему дню" : "Сегодняшний день"}">${r ? `<span class="rel">${r}</span>, ` : ""}${esc(WD[day.weekday] ?? "")}<small>${dayName(day.date)}</small>${away ? `<span class="totoday">↺ к сегодня</span>` : ""}</button>
    <button data-nav="1" ${i === dates.length - 1 ? "disabled" : ""} aria-label="Позже">›</button></div>`;
}
function goToday() {                                   // нажали на дату: возвращаемся к сегодняшнему (или ближайшему учебному) дню
  if (tab === "plan") scrollScheduleToToday(true);
  else if (tab === "hw") scrollImportantDay($(".important-day[data-important-home]"));
  else if (settings.hwMode === "pages") {
    const dates = schoolDays().map((d) => d.date), t = focusDate() ?? dates[dates.length - 1];
    if (t && t !== hwDate) { pageAnim = t > hwDate ? "from-right" : "from-left"; hwDate = t; render(); }
  } else document.getElementById("focus-day")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
const swipeHint = () => (settings.swipe ? `<div class="swipehint">Листай дни пальцем влево и вправо ↔</div>` : "");

function viewHw() {
  const focus = focusDate();
  const all = schoolDays();
  const done = homeworkMarks();
  if (settings.hwMode === "pages" && all.length) {
    const dates = all.map((d) => d.date);
    if (!hwDate || !dates.includes(hwDate)) hwDate = focus ?? dates[dates.length - 1];
    const out = pagerHtml(dates, hwDate, focus ?? dates[dates.length - 1]) + `<div class="plan-body ${pageAnim}" id="plan-body">${dayCard(all.find((d) => d.date === hwDate), done, focus, true)}</div>` + swipeHint();
    pageAnim = "";
    return [recentStrip() + out, ""];
  }
  if (!focus) return [recentStrip() + `<div class="empty">${emptyArt("calendar")}Ближайших уроков нет. Отдыхай!</div>`, ""];
  const past = all.filter((d) => d.date < focus).slice(-5), upcoming = all.filter((d) => d.date >= focus).slice(0, 6);
  let out = "";
  if (past.length) out += `<button class="pastbtn" data-past>${showPast ? "Скрыть прошлые дни ↓" : "↑ Показать прошлые дни"}</button>`;
  if (showPast) out += past.map((d) => dayCard(d, done, focus)).join("");
  out += upcoming.map((d) => dayCard(d, done, focus)).join("");
  return [recentStrip() + out, ""];
}

let importantDate;
function viewImportant() {
  const showRating = settings.showRating && settings.showImportantRating;
  const rating = showRating ? ratingData() : null;
  const board = rating?.board || [];
  const neighbours = rating?.classPreview || (myRow(board) ? around(listFor(board, "class")) : []);
  const classPlace = showRating ? classPlaceShown(rating) : null;
  const parallelPlace = showRating ? parallelPlaceShown(rating) : null;
  const showingSaved = classPlace?.date || parallelPlace?.date;
  const rankingRows = neighbours.map((row) => {
    const rank = row[R_K] || (row[R_ME] ? classPlace?.place : null);
    const unavailable = showingSaved ? "—" : ratingLock();
    return `<span class="important-rank-row ${row[R_ME] ? "current" : ""}"><span class="important-place">${rank ? esc(rank) : unavailable}</span>
      <span class="important-rank-avatar" aria-hidden="true">${ratingAvatar(row)}</span>
      <strong>${row[R_M] ? esc(row[R_M]) : unavailable}</strong>
      ${row[R_D] ? `<span class="important-change ${downChange(row[R_D]) ? "down" : ""}">${esc(fmtChange(row[R_D]))}</span>` : ""}</span>`;
  }).join("");
  const ratingRows = rankingRows || [[rating?.class, "место в классе"], [rating?.parallel, "место в параллели"]]
    .filter(([entry]) => entry?.place)
    .map(([entry, label]) => `<span class="important-rank-row"><span class="important-place">${esc(entry.place)}</span>${label}</span>`).join("");
  const savedSummary = showingSaved ? `<span class="rating-saved-summary">${[
    [classPlace, "В классе"], [parallelPlace, "В параллели"]
  ].filter(([entry]) => entry?.date).map(([entry, label]) =>
    `<span><b>${label} ${entry.place}</b>${savedPlaceDate(entry)}</span>`).join("")}</span>` : "";
  const ratingNote = showRating ? ratingCheckNote() : "";
  const today = todayIso();
  const days = data.days.filter((day) => day.lessons.length).sort((a, b) => a.date.localeCompare(b.date));
  const home = days.find((day) => day.date >= today) ?? days.at(-1);
  if (!days.some((day) => day.date === importantDate)) importantDate = home?.date;
  const done = homeworkMarks(), recent = recentStrip();
  const cards = days.map((day) => `<section class="important-day" data-art="${dayIllustration(day, done)}" data-important-date="${esc(day.date)}"${day === home ? " data-important-home" : ""}>
    <h3 class="schedule-date"><time datetime="${esc(day.date)}">${esc(compactDate.format(parse(day.date)))}</time>${rel(day.date) ? ` <span class="rel">${esc(rel(day.date))}</span>` : ""}</h3>
    </section>`).join("");
  const hero = ratingRows || savedSummary || ratingNote ? `<section class="important-hero" aria-label="Важное">
    <button type="button" class="important-rating" data-open-rating aria-label="Ваш рейтинг">${ratingRows}${savedSummary}${ratingNote}</button></section>` : "";
  return [`${studentContext(true)}${hero}
    ${recent ? `<section class="important-marks">${recent}</section>` : ""}
    <section class="important-schedule" aria-label="Расписание"><div class="important-schedule-head"><h2>Расписание</h2>${cards ? `
      <button type="button" class="important-today" data-today hidden>К сегодняшнему дню</button>
      <button type="button" data-important-step="-1" aria-label="Предыдущий день">${nativeIcon("prev")}</button>
      <button type="button" data-important-step="1" aria-label="Следующий день">${nativeIcon("next")}</button>` : ""}</div>
      ${cards ? `<div class="important-days" tabindex="0" role="region" aria-label="Дни расписания">${cards}</div>` : '<p class="important-empty">Расписания пока нет.</p>'}</section>`, ""];
}

function importantDayPosition(list, day) {
  return day.offsetLeft - (list.clientWidth - day.offsetWidth) / 2;
}

function scrollImportantDay(day) {
  if (!day) return;
  const list = day.parentElement;
  list.scrollTo({ left: importantDayPosition(list, day), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function bindImportantDays() {
  const list = $(".important-days");
  if (!list) return;
  const days = [...list.children];
  const byDate = new Map(data.days.map((day) => [day.date, day]));
  const now = new Date(), today = iso(now), mins = now.getHours() * 60 + now.getMinutes(), done = homeworkMarks();
  const head = list.previousElementSibling;
  const todayButton = head.querySelector(".important-today");
  const previous = head.querySelector('[data-important-step="-1"]');
  const next = head.querySelector('[data-important-step="1"]');
  let selected = -1;
  const select = (index) => {
    if (!list.isConnected || selected === index) return;
    selected = index;
    importantDate = days[index].dataset.importantDate;
    todayButton.hidden = days[index].hasAttribute("data-important-home");
    previous.disabled = index === 0;
    next.disabled = index === days.length - 1;
    for (const card of days.slice(Math.max(0, index - 1), index + 2)) {
      if (!card.querySelector(".schedule-lessons")) card.insertAdjacentHTML("beforeend", dayScheduleCard(byDate.get(card.dataset.importantDate), today, mins, done));
    }
  };
  const index = days.findIndex((day) => day.dataset.importantDate === importantDate);
  list.scrollLeft = importantDayPosition(list, days[index]);
  select(index);
  list.addEventListener("scroll", () => {
    const nearest = days.findIndex((day, i) => i === days.length - 1 ||
      list.scrollLeft < (importantDayPosition(list, day) + importantDayPosition(list, days[i + 1])) / 2);
    select(nearest);
  }, { passive: true });
}

const officialProfile = "dnvdeeplink://parent/user";
const profileRow = (kind, icon, label) => `<button type="button" class="profile-row" data-profile-section="${kind}">
  <i class="profile-icon ${icon}" aria-hidden="true"></i><span>${label}</span></button>`;

function viewProfile() {
  const person = data?.student?.profileName || data?.student?.name || config.name || "Мой дневник";
  const canLogout = !window.__DATA__ && data?.status && !data.status.needLogin;
  return [`<section class="profile-hero" aria-label="Профиль">
    <h1 class="visually-hidden">Профиль</h1>
    <div class="profile-avatar-line">${studentAvatar("profile-avatar")}
      <a class="profile-add" href="${officialProfile}" aria-label="Изменить фото профиля"></a>
    </div>
    <h2>${esc(person)}</h2>
    <p class="profile-plan">Базовая версия</p>
    <button class="profile-pro" type="button" data-profile-section="pro">Получить доступ к ПРО-подписке</button>
    </section>
    <div class="profile-body"><div class="profile-group">
      ${profileRow("notifications", "bell", "Уведомления")}
      ${profileRow("accounts", "person", "Связанные аккаунты")}
      <button type="button" class="profile-row" data-profile-settings><i class="profile-icon theme" aria-hidden="true"></i><span>Настройки и темная тема</span></button>
      ${profileRow("qr", "qr", "QR-код для входа")}
    </div><div class="profile-group">
      ${profileRow("support", "help", "Поддержка")}
      <a class="profile-row" href="https://support.dnevnik.ru/30" target="_blank" rel="noopener noreferrer"><i class="profile-icon policy" aria-hidden="true"></i><span>Политика конфиденциальности</span></a>
    </div><div class="profile-group">
      ${profileRow("restore", "restore", "Восстановить подписку")}
      ${canLogout ? '<button type="button" class="profile-row" data-change-login><i class="profile-icon exit" aria-hidden="true"></i><span>Выйти из аккаунта</span></button>' : ""}
    </div></div>`, ""];
}

function profileScreen(screen) {
  const { kind } = screen;
  const openApp = `<a class="setbtn main" href="${officialProfile}">Открыть Дневник.ру</a>`;
  const person = data?.student?.profileName || data?.student?.name || config.name || "Мой дневник";
  const page = (title, body) => ({ html: scrTop(title) + body, theme: "profile-sub" });
  switch (kind) {
    case "class":
      return classRosterScreen(screen);
    case "notifications":
      return page("Уведомления", `<div class="profile-notifications">${notifyCard()}</div>`);
    case "accounts":
      return page("Связанные аккаунты", `<div class="set-card"><h2>Все аккаунты</h2>
        <div class="setrow">${studentAvatar("important-initial")}<div class="lbl"><small>Основной аккаунт</small>${esc(person)}</div></div>
        <p class="hint">Связанные аккаунты управляются в официальном приложении.</p>${openApp}</div>`);
    case "support":
      return page("Поддержка", `<div class="set-card"><label for="support-topic">ТЕМА ОБРАЩЕНИЯ</label>
        <select id="support-topic" class="pw profile-topics"><option value="">Выберите тему</option>
          ${["Восстановление доступа", "Дети", "Общее", "Подписка", "Проблемы с ДЗ", "Рейтинг", "Уведомления"].map((topic) => `<option>${topic}</option>`).join("")}</select>
        <a class="setbtn main" data-profile-support-mail href="mailto:team@company.dnevnik.ru">Написать в поддержку</a>
        <a class="setbtn" href="https://support.dnevnik.ru/" target="_blank" rel="noopener noreferrer">Открыть поддержку Дневник.ру</a></div>`);
    case "qr":
      return page("QR-код для входа", `<div class="set-card"><p>Получите QR-код для входа в официальном приложении Дневник.ру.</p>${openApp}</div>`);
    case "restore":
      return page("Восстановить подписку", `<div class="set-card"><p>Откройте официальный Дневник.ру и выберите «Восстановить подписку» в профиле.</p>${openApp}</div>`);
    case "pro":
      return page("ПРО-подписка", `<div class="set-card profile-pay-info"><h2>ПРО-подписка</h2>
        <p>Оформить и проверить подписку можно в официальном Дневник.ру.</p>${openApp}</div>`);
  }
}
