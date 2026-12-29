const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];   // месяцы пишем полностью
const nativeIcon = (name, extra = "") => `<i class="native-icon native-${name} ${extra}" aria-hidden="true"></i>`;
const WD = { пн: "понедельник", вт: "вторник", ср: "среда", чт: "четверг", пт: "пятница", сб: "суббота", вс: "воскресенье" };

// ---------- Рисунки: значки предметов и картинки дней (векторные, нарисованы для этой программы) ----------
const SI = (inner, w = 1.7) => `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SOFT = (d) => `<path d="${d}" fill="currentColor" fill-opacity=".18" stroke="none"/>`;      // мягкая подложка под линиями
const ICONS = {
  book: SOFT("M4 5.5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z") + `<path d="M4 20.5v-15a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13"/><path d="M9 8h6M9 11.5h4"/>`,
  calc: SOFT("M6.5 3.5h11a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V6a2.5 2.5 0 0 1 2.5-2.5z") + `<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M9 7v4M7 9h4M13.5 9h3M7.5 14.5l3 3M10.5 14.5l-3 3M13.5 16h3"/><circle cx="15" cy="14.6" r=".7" fill="currentColor"/><circle cx="15" cy="17.4" r=".7" fill="currentColor"/>`,
  geo: SOFT("M10 4l7 12.5H3z") + `<path d="M10 4l7 12.5H3z"/><circle cx="17" cy="17" r="3.5"/>`,
  pen: SOFT("M4 20l1.2-4.2L16.5 4.5a2.1 2.1 0 0 1 3 3L8.2 18.8z") + `<path d="M4 20l1.2-4.2L16.5 4.5a2.1 2.1 0 0 1 3 3L8.2 18.8zM14.5 6.5l3 3"/>`,
  speak: SOFT("M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z") + `<path d="M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><path d="M8.8 13.5L12 7l3.2 6.5M10 11.5h4"/>`,
  temple: SOFT("M3 9l9-5.5L21 9z") + `<path d="M3 9l9-5.5L21 9zM5.5 9v8M9.8 9v8M14.2 9v8M18.5 9v8M3.5 20h17M4.5 17h15"/>`,
  globe: SOFT("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z") + `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.4 3.2 14.6 0 18M12 3c-3.2 3.4-3.2 14.6 0 18"/>`,
  sprout: SOFT("M12 13c0-4.2-3-6.8-7.5-6.8 0 4.6 3 6.8 7.5 6.8zM12 15.5c0-3.6 2.5-6.2 7-6.2 0 4.2-2.5 6.2-7 6.2z") + `<path d="M12 21v-8M12 13c0-4.2-3-6.8-7.5-6.8 0 4.6 3 6.8 7.5 6.8zM12 15.5c0-3.6 2.5-6.2 7-6.2 0 4.2-2.5 6.2-7 6.2z"/>`,
  note: `<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor" fill-opacity=".2"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor" fill-opacity=".2"/>`,
  palette: SOFT("M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.2-.5-1.3.3-2.6 1.8-2.6H18a3 3 0 0 0 3-3C21 7 17 3 12 3z") + `<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2.2-.5-1.3.3-2.6 1.8-2.6H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="9.5" cy="7.5" r="1" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1" fill="currentColor"/>`,
  ball: SOFT("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z") + `<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>`,
  hammer: SOFT("M13 4l7 7-3 3-7-7z") + `<path d="M13 4l7 7-3 3-7-7zM9.5 10.5l-6 6a2 2 0 0 0 3 3l6-6"/>`,
  laptop: SOFT("M6.5 5h11A1.5 1.5 0 0 1 19 6.5V15H5V6.5A1.5 1.5 0 0 1 6.5 5z") + `<rect x="5" y="5" width="14" height="10" rx="1.8"/><path d="M2.5 19h19"/>`,
  chat: SOFT("M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9.5L6 17v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z") + `<path d="M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9.5L6 17v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM18 9.5h1a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2v2.5l-3-2.5h-3.5"/>`,
  talk: SOFT("M4 5h16v11H11.5L7 19.5V16H4z") + `<path d="M4 5h16v11H11.5L7 19.5V16H4z"/><circle cx="9" cy="10.5" r=".9" fill="currentColor"/><circle cx="12" cy="10.5" r=".9" fill="currentColor"/><circle cx="15" cy="10.5" r=".9" fill="currentColor"/>`,
  spark: SOFT("M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z") + `<path d="M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z"/>`,
  calendar: SOFT("M5.5 5h13A2.5 2.5 0 0 1 21 7.5V18a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18V7.5A2.5 2.5 0 0 1 5.5 5z") + `<rect x="3" y="5" width="18" height="15.5" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>`,
  star: SOFT("M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z") + `<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z"/>`,
  hourglass: SOFT("M7 3.5h10v3.5L12 12l-5-5z") + `<path d="M7 3.5h10v3.5L12 12l5 5v3.5H7V17l5-5-5-5zM5.5 3.5h13M5.5 20.5h13"/>`,
  teacher: SOFT("M4 5h16v11H4z") + `<path d="M4 5h16v11H4zM8 20h8M12 16v4"/><circle cx="12" cy="9.5" r="1.8"/><path d="M8.8 14c.4-1.7 1.7-2.5 3.2-2.5s2.8.8 3.2 2.5"/>`,
};
const SUBJ = [
  [/рус/i, "book", "#ef6c57"], [/матем|алгебр/i, "calc", "#4f6bed"], [/геометр|черч/i, "geo", "#3d7be0"],
  [/лит|чтен/i, "pen", "#c0589b"], [/англ|язык.*англ/i, "speak", "#17a2b8"], [/истор/i, "temple", "#b7791f"],
  [/географ/i, "globe", "#2f9e8f"], [/биолог|окр/i, "sprout", "#46a758"], [/музык/i, "note", "#9b5de5"],
  [/изо|рисов/i, "palette", "#f06292"], [/физк|спорт/i, "ball", "#f08c00"], [/труд|технолог/i, "hammer", "#8d6e63"],
  [/информ/i, "laptop", "#5c6bc0"], [/ров|разговор/i, "chat", "#26a69a"], [/род(ной|\.)?\s*яз/i, "talk", "#e07a5f"], [/опд/i, "spark", "#7e8fb5"],
];
function subj(name) {
  const s = SUBJ.find(([re]) => re.test(name || "")) || [null, "book", "#6b7bd6"];
  return { icon: SI(ICONS[s[1]]), color: s[2], style: `--c:${s[2]};--cbg:${s[2]}26` };
}

// Картинки дней: пейзаж на каждый день недели. Градиенты лежат в скрытом блоке <defs> внизу страницы (#sg-…).
// Человечек (виден «в профиль», лицом вправо), ноги стоят в точке (x, y). Позы: stand, wave, up (рука вверх), read, sit.
const person = (x, y, o = {}) => {
  const { shirt = "#4f8fe8", pants = "#3f5fb0", hair = "#4a3228", skin = "#f3c9a0", pose = "stand", flip = 1, pack = false, scale = 1 } = o;
  const seated = pose === "read" || pose === "sit";
  const arm = (x2, y2, hx = x2, hy = y2) => `<path d="M${seated ? 2 : 4.6} -22.5L${x2} ${y2}" stroke="${shirt}" stroke-width="3.6" stroke-linecap="round"/><circle cx="${hx}" cy="${hy}" r="1.9" fill="${skin}"/>`;
  const legs = seated
    ? `<rect x="-3" y="-5.6" width="17" height="5.2" rx="2.6" fill="${pants}"/><ellipse cx="15" cy="-2.6" rx="2.8" ry="2.2" fill="#2a2f45"/>`
    : `<rect x="-5" y="-11" width="4.2" height="10.6" rx="2.1" fill="${pants}"/><rect x=".8" y="-11" width="4.2" height="10.6" rx="2.1" fill="${pants}"/><ellipse cx="-2.2" cy="-.6" rx="3.2" ry="1.8" fill="#2a2f45"/><ellipse cx="3.2" cy="-.6" rx="3.2" ry="1.8" fill="#2a2f45"/>`;
  const arms = pose === "wave" ? arm(10, -35) : pose === "up" ? arm(9.5, -32) : pose === "read" ? arm(10, -12) : pose === "sit" ? arm(7, -9) : arm(5.5, -12.5);
  const book = pose === "read" ? `<path d="M7 -11l8 -3.4v9l-8 3.4z" fill="#fff"/><path d="M7 -11l-2 -1.2v9l2 1.2z" fill="#dbe6ff"/><path d="M9 -9l4-1.4M9 -6.8l4-1.4" stroke="#9fb3e8" stroke-width=".9"/>` : "";
  const bag = pack ? `<rect x="-9.5" y="-23" width="6.5" height="11.5" rx="3" fill="#f2b441"/>` : "";
  return `<g transform="translate(${x} ${y}) scale(${flip * scale} ${scale})"><g class="kid">
    <ellipse cx="${seated ? 6 : 0}" cy=".4" rx="${seated ? 14 : 8}" ry="2.1" fill="#0b2a14" opacity=".16"/>
    ${bag}${legs}
    <rect x="-6.4" y="-24" width="12.8" height="14" rx="5.6" fill="${shirt}"/>
    <path d="M-6.4 -17h12.8v4.2a5.6 5.6 0 0 1-5.6 5.6h-1.6a5.6 5.6 0 0 1-5.6-5.6z" fill="#000" opacity=".06"/>
    ${arms}${book}
    <rect x="-1.6" y="-27.5" width="3.6" height="4" rx="1.6" fill="${skin}"/>
    <circle cx="0" cy="-31" r="6.4" fill="${skin}"/>
    <path d="M-6.6 -31.5c-.4-4.8 3.4-7.6 7-7.2 3.4.2 6 2.8 5.8 6.2-1.6-1.6-3.8-2.4-6.2-2.2-2.6.2-4.6 1.6-6.6 3.2z" fill="${hair}"/>
    <circle cx="2.9" cy="-30.6" r=".85" fill="#2a2f45"/><circle cx="-.9" cy="-30.6" r=".85" fill="#2a2f45"/>
    <circle cx="4.3" cy="-28.8" r="1.3" fill="#ff8f8f" opacity=".45"/><path d="M1.2 -28.2q1.4 1.2 2.6 0" stroke="#a5503f" stroke-width=".8" fill="none" stroke-linecap="round"/></g></g>`;
};
const tree = (x, y, s = 1, c1 = "sg-leaf") => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2.5" y="-30" width="5" height="30" rx="2.5" fill="#8a5a3c"/><rect x="-2.5" y="-30" width="2" height="30" rx="1" fill="#000" opacity=".1"/>
  <circle cx="0" cy="-40" r="17" fill="url(#${c1})"/><circle cx="-11" cy="-30" r="11" fill="url(#${c1})"/><circle cx="11" cy="-30" r="11" fill="url(#${c1})"/><circle cx="-5" cy="-46" r="6" fill="#fff" opacity=".14"/></g>`;
const bird = (x, y) => `<path class="bird" d="M${x} ${y}q3-4 6 0q3-4 6 0" stroke="#5a6bb8" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
const sun = (x, y, r = 14) => `<g class="sun"><circle cx="${x}" cy="${y}" r="${r + 8}" fill="#ffd36b" opacity=".22"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#sg-sun)"/></g>`;
const cloud = (x, y, s = 1) => `<g class="cloud" transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="20" ry="8.5"/><ellipse cx="-13" cy="3" rx="12" ry="6.5"/><ellipse cx="13" cy="3" rx="13" ry="6.5"/><ellipse cx="2" cy="-5" rx="11" ry="7"/></g>`;
const flowers = (pts) => pts.map(([x, y, c]) => `<g><path d="M${x} ${y}v-4" stroke="#2f8a45" stroke-width="1"/><circle cx="${x}" cy="${y - 5}" r="1.7" fill="${c}"/><circle cx="${x}" cy="${y - 5}" r=".6" fill="#fff"/></g>`).join("");
const tufts = (pts) => `<g stroke="#2d8443" stroke-width="1.1" stroke-linecap="round" opacity=".7">${pts.map(([x, y]) => `<path d="M${x} ${y}l-1.8-4.6M${x} ${y}v-5.4M${x} ${y}l1.8-4.6"/>`).join("")}</g>`;
const SCENES = [
  /* пн */ `${sun(204, 24)}${bird(118, 24)}${bird(134, 17)}${tree(100, 96, .8)}${person(152, 96, { shirt: "#4f8fe8", hair: "#3b2a22", pose: "wave", pack: true })}${flowers([[100, 99, "#f2799a"], [160, 99, "#ffd166"], [176, 97, "#f2799a"]])}`,
  /* вт */ `${sun(196, 26, 13)}${cloud(100, 30, .8)}${tree(214, 98, .7, "sg-leaf")}<ellipse cx="124" cy="97" rx="26" ry="3.6" fill="#e86f6f" opacity=".9"/><ellipse cx="124" cy="95.6" rx="24" ry="2.8" fill="#ff8f8f"/>${person(118, 96, { shirt: "#7a6bd8", hair: "#5b3a29", pose: "read", skin: "#f0c09a" })}${flowers([[60, 99, "#ffd166"], [172, 99, "#f2799a"]])}`,
  /* ср */ `${sun(208, 22)}${person(100, 96, { shirt: "#4f8fe8", hair: "#2d2a2a", pose: "up" })}${person(178, 96, { shirt: "#f2b441", hair: "#8a4b2a", pose: "up", flip: -1, pants: "#6b7bd6" })}<path d="M108 52q22-26 62 0" stroke="#fff" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="2 4" fill="none" stroke-linecap="round"/><g class="ball"><circle cx="139" cy="40" r="7.5" fill="#f08c3a"/><path d="M131.5 38c5 1.6 10 1.6 15 -.2M139 32.5v15" stroke="#fff" stroke-width="1.3" fill="none" opacity=".85"/></g>${tufts([[80, 98], [140, 99], [200, 98]])}`,
  /* чт */ `${cloud(150, 24, 1.5)}${cloud(206, 32, .8)}<g stroke="#6fa4f5" stroke-width="2" stroke-linecap="round"><path class="drop" d="M118 46l-2 7"/><path class="drop d2" d="M132 50l-2 7"/><path class="drop d3" d="M146 46l-2 7"/><path class="drop d2" d="M160 50l-2 7"/><path class="drop" d="M174 46l-2 7"/><path class="drop d3" d="M188 50l-2 7"/></g>
    ${person(146, 96, { shirt: "#f2b441", hair: "#2d2a2a", pose: "up", pants: "#3f5fb0" })}<g class="umb"><path d="M120 66a28 28 0 0 1 56 0z" fill="#e86f6f"/><path d="M134 66a14 28 0 0 1 14 -27M162 66a14 28 0 0 0 -14 -27" stroke="#fff" stroke-opacity=".55" stroke-width="1" fill="none"/><path d="M148 66v8" stroke="#7a4f3a" stroke-width="2" stroke-linecap="round"/></g>
    <ellipse cx="86" cy="99" rx="14" ry="2.6" fill="#7fb4f5" opacity=".7"/><circle class="rip" cx="86" cy="99" r="5" fill="none" stroke="#fff" stroke-opacity=".7"/>`,
  /* пт */ `${cloud(190, 24, 1)}${cloud(86, 36, .8)}<path d="M86 72c20 4 36-10 60-22" stroke="#9fb3e8" stroke-width="1.6" stroke-dasharray="2 5" stroke-linecap="round" fill="none"/><g class="plane"><path d="M128 52l54-24-20 36-9-11z" fill="#fff" stroke="#9fb3e8" stroke-width="1.3" stroke-linejoin="round"/><path d="M153 53l9 11 3-12z" fill="#dbe6ff"/></g>${person(112, 96, { shirt: "#e86f6f", hair: "#5b3a29", pose: "up" })}${flowers([[98, 99, "#ffd166"], [190, 98, "#f2799a"]])}${tufts([[110, 98], [150, 99]])}`,
  /* сб */ `${sun(206, 26, 12)}<g class="kite"><path d="M148 18l15 17-15 26-15-26z" fill="#f2b441"/><path d="M148 18l15 17h-30z" fill="#f08c3a"/><path d="M148 18v43M133 35h30" stroke="#fff" stroke-opacity=".7" stroke-width="1"/><path d="M148 61c-5 8 6 12 0 20M148 70l-5 2 5 2zM148 78l5 2-5 2z" stroke="#e86f6f" stroke-width="1.1" fill="#e86f6f"/></g><path d="M148 61C142 68 130 60 121.5 64" stroke="#9aa6c9" stroke-width="1" fill="none"/>${person(112, 96, { shirt: "#3fa58d", hair: "#2d2a2a", pose: "up", pants: "#4f6bed" })}${tufts([[60, 99], [130, 99], [188, 98]])}${flowers([[74, 99, "#f2799a"], [176, 99, "#ffd166"]])}`,
  /* вс */ `<circle cx="168" cy="84" r="34" fill="#ffd36b" opacity=".25"/><circle cx="168" cy="84" r="24" fill="url(#sg-sun)"/>${bird(124, 22)}${bird(142, 30)}${tree(214, 98, .8)}${person(124, 96, { shirt: "#7a6bd8", hair: "#8a4b2a", pose: "sit", skin: "#f0c09a" })}${flowers([[60, 99, "#f2799a"], [140, 99, "#ffd166"]])}`,
];
const sceneFor = (dateIso) => { const wd = (parse(dateIso).getDay() + 6) % 7; return SCENES[wd]; };
const farHills = `<path d="M0 112V70c28-16 54-14 80-4s56 8 84-6 52-10 76-2v54z" fill="url(#sg-far)"/>
  <g fill="#7cc795" opacity=".9"><circle cx="30" cy="62" r="5"/><circle cx="40" cy="64" r="4"/><circle cx="196" cy="60" r="5"/><circle cx="208" cy="62" r="4"/><circle cx="104" cy="64" r="3.6"/></g>`;
const scene = (dateIso) => `<svg class="scene" viewBox="0 0 240 112" preserveAspectRatio="xMaxYMin meet" aria-hidden="true" focusable="false">
  <circle class="sky" cx="160" cy="50" r="64"/><circle class="sky2" cx="160" cy="50" r="42"/>${farHills}
  <path d="M0 112V84c42-14 96-10 140 0s70 8 100-4v32z" fill="url(#sg-hill2)"/>${sceneFor(dateIso)}
  <path d="M0 112V98c50-11 104-6 160 2s56 2 80-4v16z" fill="url(#sg-hill1)"/></svg>`;
// Заставка со школой: экран входа, пароля и настроек
const schoolScene = () => `<svg class="hero-art" viewBox="0 0 360 132" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <circle class="sky" cx="180" cy="62" r="92"/><circle class="sky2" cx="180" cy="62" r="60"/>${sun(300, 30, 16)}${cloud(70, 34, 1.2)}${cloud(250, 22, .8)}${bird(120, 24)}${bird(140, 16)}
  <path d="M0 132V88c40-14 90-12 140-2s90 4 130-6 60-6 90-2v54z" fill="url(#sg-far)"/>
  <path d="M0 132V104c60-12 130-8 190 0s110 2 170-8v36z" fill="url(#sg-hill2)"/>
  ${tree(44, 112, 1)}${tree(318, 112, 1.1)}
  <g><path d="M150 112l-8 20h76l-8-20z" fill="#efe3c8" opacity=".9"/>
    <rect x="140" y="70" width="80" height="42" rx="3" fill="#f4c978"/><rect x="140" y="104" width="80" height="8" fill="#000" opacity=".07"/>
    <path d="M134 72L180 44l46 28z" fill="#e86f6f"/><path d="M134 72L180 44l46 28z" fill="#000" opacity=".06"/>
    <rect x="173" y="88" width="14" height="24" rx="3" fill="#8a5a3c"/><circle cx="184" cy="101" r="1" fill="#ffd36b"/>
    <g fill="#bcd9ff" stroke="#fff" stroke-width="1.2"><rect x="148" y="80" width="13" height="12" rx="2"/><rect x="199" y="80" width="13" height="12" rx="2"/></g>
    <circle cx="180" cy="62" r="7" fill="#fff"/><path d="M180 62v-4M180 62l3 2" stroke="#5a6bb8" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M180 44v-14" stroke="#7a4f3a" stroke-width="1.5"/><path class="flag" d="M180 30l12 4-12 4z" fill="#e86f6f"/></g>
  <path d="M0 132V114c70-10 160-6 240 0s90 0 120-6v24z" fill="url(#sg-hill1)"/>
  ${person(96, 124, { shirt: "#4f8fe8", hair: "#3b2a22", pose: "wave", pack: true, scale: .9 })}${person(262, 124, { shirt: "#f2799a", hair: "#5b3a29", flip: -1, pack: true, scale: .9, pants: "#6b7bd6" })}
  ${flowers([[30, 126, "#f2799a"], [150, 127, "#ffd166"], [210, 126, "#f2799a"], [336, 126, "#ffd166"]])}</svg>`;
const emptyArt = (g) => `<span class="em art" aria-hidden="true"><svg viewBox="0 0 120 100"><ellipse class="shadow" cx="60" cy="92" rx="34" ry="4.5"/><circle class="sky" cx="60" cy="48" r="40"/>
  <g transform="translate(36 24) scale(2)"><g class="glyph" color="var(--brand)" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${ICONS[g] || ICONS.book}</g></g>
  <path class="tw" d="M96 22l1.6 4.4L102 28l-4.4 1.6L96 34l-1.6-4.4L90 28l4.4-1.6z"/><path class="tw t2" d="M20 56l1.2 3.2L24.4 60.4l-3.2 1.2L20 65l-1.2-3.4-3.2-1.2 3.2-1.2z"/></svg></span>`;
const ART_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="sg-sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a6"/><stop offset="1" stop-color="#ffb84a"/></linearGradient>
  <linearGradient id="sg-leaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ae07f"/><stop offset="1" stop-color="#47a458"/></linearGradient>
  <linearGradient id="sg-hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fcf62"/><stop offset="1" stop-color="#3a9448"/></linearGradient>
  <linearGradient id="sg-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b7e3c3"/><stop offset="1" stop-color="#7cc795"/></linearGradient>
  <linearGradient id="sg-hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb355"/><stop offset="1" stop-color="#2c7a40"/></linearGradient></defs></svg>`;
document.body.insertAdjacentHTML("afterbegin", ART_DEFS);

let data = null, tab = "hw", hwDate = null, banner = "", config = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// ---------- Настройки (хранятся на самом устройстве, у каждого телефона свои) ----------
const DEFAULTS = { theme: "auto", scale: 1, swipe: true, hwMode: "feed", showPast: false, teachers: true, showRating: true,
  showImportantRating: false, showSavedRating: true, showRecentAverage: false, schoolShift: "calendar", startTab: "hw" };
const CHOICES = {
  theme: ["auto", "light", "dark"], scale: [0.8, 0.9, 1, 1.1, 1.2], hwMode: ["feed", "pages"], startTab: ["hw", "marks", "plan", "homework"],
  schoolShift: ["calendar", "first", "second"],
};
function loadSettings() {
  let raw = store.get("settings", {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) raw = {};
  const s = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) {          // берём только известные и допустимые значения
    if (!(k in raw)) continue;
    if (CHOICES[k] ? CHOICES[k].includes(raw[k]) : typeof raw[k] === typeof DEFAULTS[k]) s[k] = raw[k];
  }
  return s;
}
let settings = loadSettings(), showSettings = false, askClearDone = false;
function applySettings() {
  const root = document.documentElement;
  if (settings.theme === "auto") delete root.dataset.theme; else root.dataset.theme = settings.theme;
  root.style.zoom = settings.scale === 1 ? "" : String(settings.scale);
  root.style.setProperty("--ui-scale", settings.scale);
}
function setSetting(key, value) {
  settings[key] = value;
  store.set("settings", settings);
  applySettings();
  if (key === "showPast") showPast = value;
  if (key === "schoolShift") resetSchedulePosition();
}
applySettings();
tab = settings.startTab;

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const todayIso = () => iso(new Date());
const dayName = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
function rel(s, today = todayIso()) {
  const diff = Math.round((parse(s) - parse(today)) / 864e5);
  return diff === 0 ? "Сегодня" : diff === 1 ? "Завтра" : diff === -1 ? "Вчера" : null;
}
const noHw = (t) => !t || /^(без\s+(домашнего\s+)?задани[яе]\.?|нет\s+домашнего\s+задания\.?|-|—)$/i.test(t.trim());
const hhmm = (s) => { const [h, m] = (s || "0:0").split(":").map(Number); return h * 60 + m; };

async function load() {
  if (window.__DATA__) {
    data = window.__DATA__;
    config = data.config || {};
    banner = `<div class="banner info">Это сохранённая копия. Чтобы увидеть свежее, открой дневник с домашним интернетом.</div>`;
    return render();
  }
  try {
    const request = window.dnevnikInitialData;
    delete window.dnevnikInitialData;
    const r = await (request || fetch("cgi-bin/data", { cache: "no-store" }));
    if (!r) throw new Error("Начальный запрос не удался");
    let body = null; try { body = await r.json(); } catch {}
    if (r.status === 401 || body?.auth === true) {
      locked = true; data = null; config = {}; showSettings = false;
      render();
      void loadHint();
      return;
    }
    if (!r.ok || !body) throw new Error(r.status);
    locked = false;
    data = body;
    adoptHomework(body.homework);
    store.set("cache", data);
    banner = "";
  } catch {
    data = store.get("cache", null);
    banner = data
      ? `<div class="banner warn">Нет связи с домом. Показываю то, что было видно в прошлый раз.</div>`
      : `<div class="banner bad">Нет связи с домашним компьютером, и сохранённых данных пока нет. Подключись к домашнему Wi-Fi.</div>`;
  }
  config = data?.config || {};
  render();
  void syncHomework();
}


// ---------- Вход в Дневник.ру (логин и пароль вводятся здесь, хранятся только на роутере) ----------
let showSetup = false, setupLogin = "", setupMsg = null, setupWait = false;
function setupCard() {
  const err = data?.status?.error;
  if (setupWait) return `<div class="card setup">${schoolScene()}<h2>Вход в Дневник.ру</h2><div class="msg good">${esc(setupMsg?.text || "Загружаю дневник…")}</div></div>`;
  const msg = setupMsg ? `<div class="msg ${setupMsg.ok ? "good" : "bad"}">${esc(setupMsg.text)}</div>`
    : (err && data?.status?.needLogin ? `<div class="msg bad">${esc(err)}</div>` : "");
  const restore = data?.status?.canRestore ? `<button class="restore" type="button" data-restore>↩ Вернуть прежний вход</button>
    <p class="fine">Вы только что вышли из аккаунта: прежний вход сохранён на сутки, его можно вернуть.</p>` : "";
  const cancel = showSetup && data?.days?.length ? `<button class="linkbtn" type="button" data-setup-cancel>Отмена, оставить как есть</button>` : "";
  return `<div class="card setup">${schoolScene()}<h2>Вход в Дневник.ру</h2>
    ${restore}
    <p>Введите логин и пароль ученика от <b>Дневник.ру</b> (это не логин и пароль от Госуслуг). Вводить нужно один раз: дальше дневник будет обновляться сам.</p>
    <form id="setup-form" autocomplete="on">
      <label for="s-login">Логин</label>
      <input id="s-login" name="login" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(setupLogin)}">
      <label for="s-pass">Пароль</label>
      <input id="s-pass" name="password" type="password" autocomplete="current-password">
      <button class="go" type="submit">Войти</button>
    </form>${msg}${cancel}
    <details><summary>У нас вход только через Госуслуги. Что делать?</summary>
      <p><b>Пароль от Госуслуг сюда вводить нельзя</b>: чужим программам его доверять небезопасно. Нужен отдельный логин и пароль Дневник.ру:
      они у ученика есть, но вы могли их ни разу не видеть.</p>
      <p><b>1.</b> Войдите на dnevnik.ru через Госуслуги, как обычно.<br><b>2.</b> Откройте профиль ученика → «Настройки» → «Логин и пароль»: там написан логин.<br>
      <b>3.</b> Нажмите «Изменить» у пароля и задайте свой новый пароль. Если сайт просит старый пароль, сначала укажите свой телефон в разделе
      «Контактные данные» и восстановите пароль по СМС.<br><b>4.</b> Введите здесь логин и этот новый пароль.</p>
      <p>Если так не получается, вход через Госуслуги делают один раз на компьютере: см. инструкцию «Запасной вариант» в README на GitHub (Rombaldo/dnevnik-OpenWRT).</p></details>
    <p class="fine">Пароль хранится только на вашем роутере, в закрытом файле. Он нужен, чтобы дневник сам входил заново, когда вход на сайте истекает.</p></div>`;
}

async function submitSetup(form) {
  const login = form.login.value.trim(), password = form.password.value;
  setupLogin = login;
  if (!login || !password) { setupMsg = { ok: false, text: "Введите логин и пароль." }; return render(); }
  const btn = form.querySelector("button.go"); btn.disabled = true; btn.textContent = "Проверяю…";
  let res;
  try {
    const r = await fetch("cgi-bin/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login, password }) });
    res = await r.json();
    if (noteLocked(r, res)) return;
  } catch { res = { ok: false, message: "Не получилось связаться с роутером. Проверьте Wi-Fi и попробуйте снова." }; }
  form.password.value = "";
  setupMsg = { ok: !!res.ok, text: res.message || "Не получилось." };
  if (!res.ok) return render();
  setupWait = true; render();
  await waitForDiary();
}

async function waitForDiary() {            // ждём до ~2.5 минут, пока дневник загрузится
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const d = await (await fetch("cgi-bin/data", { cache: "no-store" })).json();
      if (d.days?.length && !d.status?.needLogin) { data = d; store.set("cache", d); break; }
    } catch {}
  }
  setupWait = false; showSetup = false; setupMsg = null; setupLogin = "";
  load();
}

async function restoreLogin() {            // вернуть вход, который был до выхода (в течение суток)
  const r = await api("cgi-bin/logout", { action: "restore" });
  setupMsg = { ok: !!r.ok, text: r.message || "Не получилось." };
  if (!r.ok) return render();
  setupWait = true; render();
  await waitForDiary();
}


// ---------- Смена логина и пароля: два подтверждения подряд, чтобы нельзя было нажать случайно ----------
let confirmStep = 0, confirmReadyAt = 0, confirmBusy = false, confirmError = "", logoutToken = null;
// Семейный пароль: locked = сервер просит пароль; passForm = какая форма открыта в «Настройках» (set / change / disable)
let locked = false, lockMsg = null, lockBusy = false, lockHint = "", passForm = null, passMsg = null, passBusy = false;
async function api(path, body) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    noteLocked(r, j);
    return j;
  } catch { return { ok: false, message: "Не получилось связаться с роутером. Проверьте Wi-Fi и попробуйте снова." }; }
}
function confirmModal() {
  if (!confirmStep) return "";
  const who = data?.student?.name ? `дневник ${esc(data.student.name)}` : "дневник";
  if (confirmError) return `<div class="modal-back" data-modal-back><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mtitle">
    <h3 id="mtitle">Не получилось</h3><p>${esc(confirmError)}</p><div class="mbtns"><button class="safe" data-confirm="no">Закрыть</button></div></div></div>`;
  const first = confirmStep === 1;
  const wait = Math.max(0, Math.ceil((confirmReadyAt - Date.now()) / 1000));
  return `<div class="modal-back" data-modal-back><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mtitle">
    <h3 id="mtitle">${first ? "Выйти из аккаунта?" : "Вы точно хотите выйти из этого аккаунта?"}</h3>
    <p>${first
      ? `Сейчас ${who} работает. Если выйти, он пропадёт с этого экрана, и придётся входить заново. Выйти?`
      : `Показывать ${who} перестанет. Войти заново можно только по логину и паролю Дневник.ру (вход через Госуслуги делается на компьютере). Прежний вход мы сохраним на сутки: его можно будет вернуть. Если нажали случайно, выберите «Нет, оставить как есть».`}</p>
    <div class="mbtns">
      <button class="safe" data-confirm="no">${first ? "Отмена" : "Нет, оставить как есть"}</button>
      <button class="danger" data-confirm="yes" ${(first ? confirmBusy : (wait || confirmBusy)) ? "disabled" : ""}>${first ? (confirmBusy ? "Секунду…" : "Да, выйти") : (confirmBusy ? "Выхожу…" : wait ? `Да, выйти (подождите ${wait})` : "Да, выйти из аккаунта")}</button>
    </div></div></div>`;
}
function closeConfirm() { confirmStep = 0; confirmError = ""; confirmBusy = false; logoutToken = null; render(); }
async function startLogout() {                       // первое подтверждение: роутер выдаёт разовый код
  confirmBusy = true; render();
  const r = await api("cgi-bin/logout", { action: "begin" });
  confirmBusy = false;
  if (r.ok && r.token) { logoutToken = r.token; confirmStep = 2; confirmReadyAt = Date.now() + 2500; } else confirmError = r.message || "Не получилось.";
  render();
}
async function finishLogout() {                      // второе подтверждение: выход возможен только с кодом первого
  confirmBusy = true; render();
  const r = await api("cgi-bin/logout", { action: "confirm", token: logoutToken });
  confirmBusy = false; logoutToken = null;
  if (!r.ok) { confirmError = r.message || "Не получилось."; return render(); }
  confirmStep = 0;
  try { localStorage.removeItem("cache"); } catch {}
  forgetHomework();
  showSetup = false; showSettings = false; marksView = "now"; yearIdx = 0; attDay = null; planView = "days"; planHomeworkOnly = false; resetSchedulePosition(); clearScreens(); markKey = null;
  setupMsg = { ok: true, text: r.message || "Вы вышли из аккаунта." };
  data = null;
  await load();
  window.scrollTo(0, 0);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if (markKey) { closeMark(); } else if (confirmStep && !confirmBusy) closeConfirm(); else if (screens.length) backScreen(); return; }
  if (markKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { markStep(e.key === "ArrowRight" ? 1 : -1); return; }
  const mk = e.target.closest?.("[data-mark]");                                    // оценки — кнопки: открываются и с клавиатуры
  if (mk && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openMark(mk.dataset.mark, mk); return; }
  const rb = e.target.closest?.("[role=button][data-open-subject], [role=button][data-open-rating], [role=button][data-today]");     // плитки предметов и рейтинга: тоже с клавиатуры
  if (rb && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); rb.click(); }
});

function statusBanner() {
  let h = banner;
  const s = data?.status;
  if (s?.needLogin && data?.days?.length) h += `<div class="banner bad"><b>Нужно войти в Дневник.ру заново.</b> ${esc(s.error || "")} Пока показываю старые данные.${window.__DATA__ ? "" : `<br><button data-setup>Ввести логин и пароль</button>`}</div>`;
  else if (s?.error) h += `<div class="banner warn">Не получилось обновить с сайта, показываю прошлые данные.</div>`;
  if (data?.updatedAt && !s?.needLogin && (Date.now() - new Date(data.updatedAt)) / 36e5 > 24)
    h += `<div class="banner warn">Данные не обновлялись больше суток.</div>`;
  return h;
}

function greeting() {
  const h = new Date().getHours();
  const hi = h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
  const name = config.name || data?.student?.name;
  return name ? `${hi}, ${name}!` : `${hi}!`;
}

let enterAnim = true;                               // карточки появляются по очереди только при входе во вкладку, не при каждой перерисовке
function render() {
  const playIn = enterAnim;                         // вход во вкладку: числа «набегают», картинки появляются
  document.body.classList.remove("initializing");
  document.body.classList.toggle("locked", locked);
  const appView = !locked;
  const needSetup = !window.__DATA__ && data?.status?.needLogin && !data.days?.length;
  document.body.classList.toggle("android-screen", appView);
  document.body.classList.toggle("android-grades", appView && !showSettings && tab === "marks");
  document.body.classList.toggle("android-profile", appView && !showSettings && tab === "profile");
  document.body.classList.toggle("android-homework", appView && !showSettings && tab === "homework");
  document.body.classList.toggle("android-settings", appView && showSettings);
  document.body.classList.toggle("important-screen", appView && !showSettings && !showSetup && !needSetup && tab === "hw");
  if (locked) {                                    // сервер просит пароль семьи: ничего из дневника не показываем
    $("#hello").textContent = "Мой дневник"; $("#who").textContent = ""; $("#updated").textContent = ""; $("#modal").innerHTML = "";
    $("#main").innerHTML = lockCard();
    clearScreens(); renderScreen();
    return;
  }
  $("#hello").textContent = greeting();
  const st = data?.student;
  $("#avatar").textContent = (config.name || st?.name || "").slice(0, 1).toUpperCase() || "📘";
  $("#who").textContent = st?.name ? `${st.name}${st.school ? ` (${st.school})` : ""}` : "";
  if (data?.updatedAt) {
    const d = new Date(data.updatedAt);
    const r = rel(iso(d)), when = r === "Сегодня" ? "сегодня" : r === "Вчера" ? "вчера" : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
    $("#updated").textContent = `Обновлено ${when} в ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } else $("#updated").textContent = "Данных пока нет";
  $("#refresh").style.display = window.__DATA__ ? "none" : "";
  $("#gear").classList.toggle("on", showSettings);
  document.querySelectorAll("nav.tabs button").forEach((b) => {
    const active = !showSettings && b.dataset.tab === tab;
    b.classList.toggle("on", active);
    if (active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#modal").innerHTML = confirmModal() || markModal();
  if (markKey && !confirmStep) { const x = document.querySelector("#modal .mm-x"); if (x && !document.activeElement?.closest("#modal")) x.focus(); }
  if (confirmStep) {
    const safe = document.querySelector("#modal .safe");
    if (safe && document.activeElement !== safe) safe.focus();                    // по умолчанию выбрана безопасная кнопка
    if (confirmStep === 2 && confirmReadyAt > Date.now()) setTimeout(() => { if (confirmStep === 2) render(); }, 500);
  }
  if (showSettings) {
    $("#main").innerHTML = settingsView();
    if (!pushState.loaded && !pushState.loading) setTimeout(loadPush, 0);          // состояние уведомлений узнаём один раз, когда открыли настройки
    renderScreen();
    return;
  }
  let body;
  const views = { hw: viewImportant, homework: viewHw, marks: viewMarks, plan: viewPlan, profile: viewProfile };
  if (needSetup || (showSetup && !window.__DATA__)) {
    body = setupCard();
    if (data?.days?.length) {
      const [main, aside] = views[tab]();
      body += `<div class="grid ${aside ? "two" : ""}"><div>${main}</div>${aside ? `<div class="aside">${aside}</div>` : ""}</div>`;
    }
  } else if (tab === "profile") {
    [body] = viewProfile();
  } else if (tab !== "plan" && !data?.days?.length && !(tab === "marks" && data?.years?.length)) {
    body = `<div class="empty">${emptyArt("hourglass")}Данные ещё загружаются.<br>Подожди пару минут и нажми «Обновить».</div>`;
  } else {
    const [main, aside] = views[tab]();
    body = `<div class="grid ${aside ? "two" : ""}"><div class="${enterAnim ? "enter" : ""}">${main}</div>${aside ? `<div class="aside">${aside}</div>` : ""}</div>`;
  }
  enterAnim = false;
  // При обновлении данные могут добавить дни выше видимой области.
  const position = diaryPosition($(".schedule-feed")) || savedDiaryPosition;
  const recentPosition = $(".important-marks .rstrip")?.scrollLeft || 0;
  $("#main").innerHTML = (showSetup && !setupWait ? "" : statusBanner()) + body + (data?.version ? `<div class="ver">Мой дневник · версия ${esc(data.version)}</div>` : "");
  renderedScheduleDay = scheduleDayKey();
  bindImportantDays();
  bindRecentMarks(recentPosition);
  const feed = $(".schedule-feed");
  if (feed) {
    const focus = $("#schedule-focus");
    const day = position && (!position.atFocus || position.date === focus?.dataset.date) &&
      Array.from(feed.children).find((entry) => entry.dataset.date === position.date);
    if (day) feed.scrollTop = day.offsetTop + position.offset;
    else scrollScheduleToToday();
    updateScheduleToday(feed);
    feed.addEventListener("scroll", () => updateScheduleToday(feed), { passive: true });
    savedDiaryPosition = diaryPosition(feed);
  }
  renderScreen();
  if (playIn) countUp($("#main"));
}

// Числа среднего балла и мест плавно «набегают» при входе во вкладку (если у человека не включено «меньше движения»)
function countUp(root) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver) return;      // автоматическим проверкам числа нужны сразу
  root.querySelectorAll(".avg2 strong, .atile strong, .dia, .plq span").forEach((el) => {
    const t = el.textContent.trim(), m = /^(\d+)(?:,(\d+))?$/.exec(t);
    if (!m) return;
    const dec = m[2] ? m[2].length : 0, to = parseFloat(t.replace(",", ".")), t0 = performance.now(), dur = 700;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), v = to * (1 - Math.pow(1 - k, 3));
      el.textContent = (dec ? v.toFixed(dec) : String(Math.round(v))).replace(".", ",");
      if (k < 1) requestAnimationFrame(step); else el.textContent = t;
    };
    el.textContent = dec ? (0).toFixed(dec).replace(".", ",") : "0";
    requestAnimationFrame(step);
  });
}

// ---------- Уведомления (веб-пуш) ----------
const PUSH_TYPES = [["mark", "Новые оценки", "Когда поставили оценку"], ["homework", "Новая домашка", "Когда задали или изменили задание"],
  ["schedule", "Отмена и перенос уроков", "Когда урок отменили или изменили расписание"], ["attendance", "Пропуски и опоздания", "Когда отметили пропуск или опоздание"]];
const PUSH_WHY = {
  insecure: "Уведомления работают, когда дневник открыт по адресу из интернета (начинается с https://). Сейчас вы зашли по домашнему адресу: откройте дневник по адресу из «Приглашения для семьи».",
  "ios-home": "На iPhone уведомления работают, когда страница добавлена на экран «Домой» (Поделиться → «На экран Домой») и открыта оттуда. Нужна iOS 16.4 или новее.",
  unsupported: "Этот браузер не умеет показывать уведомления от сайтов. Попробуйте Chrome на Android или Safari на iPhone (со страницей на экране «Домой»).",
  offline: "В сохранённой копии уведомления недоступны.",
};
let pushState = { name: "", loaded: false, loading: false, supported: false, why: "", ready: true, subscribed: false, perm: "default", prefs: null, busy: false, msg: null, events: null };
const defaultPrefs = () => ({ types: { mark: true, homework: true, schedule: true, attendance: true }, quiet: { on: false, from: "22:00", to: "07:00" } });
function pushSupport() {
  if (window.__DATA__) return { ok: false, why: "offline" };
  if (!window.isSecureContext) return { ok: false, why: "insecure" };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    return { ok: false, why: ios && !standalone ? "ios-home" : "unsupported" };
  }
  return { ok: true };
}
const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
async function pushReg() { try { return await navigator.serviceWorker.getRegistration("./"); } catch { return null; } }
async function loadPush() {
  if (pushState.loading) return;
  pushState.loading = true;
  const sup = pushSupport();
  pushState.supported = sup.ok; pushState.why = sup.why || "";
  if (sup.ok) {
    pushState.perm = Notification.permission;
    try {
      const sub = await (await pushReg())?.pushManager.getSubscription();
      if (sub) {
        const r = await api("cgi-bin/push", { action: "get", endpoint: sub.endpoint });
        pushState.subscribed = !!r.subscribed;
        if (r.subscribed) { pushState.prefs = r.prefs; pushState.name = r.name || ""; }
      }
    } catch {}
  }
  if (!window.__DATA__) {
    const e = await api("cgi-bin/push", { action: "events", limit: 6 });
    pushState.events = e.ok ? e.events || [] : [];
  }
  pushState.loaded = true; pushState.loading = false;
  if (showSettings || screens.at(-1)?.kind === "notifications") render();
}
async function enablePush() {
  pushState.busy = true; pushState.msg = null; render();
  try {
    const perm = await Notification.requestPermission();
    pushState.perm = perm;
    if (perm !== "granted") { pushState.msg = { ok: false, text: "Уведомления запрещены для этого сайта. Разрешите их в настройках браузера и попробуйте снова." }; return; }
    const cfg = await api("cgi-bin/push", { action: "config" });
    if (locked) return;
    if (!cfg.ready) { pushState.ready = false; pushState.msg = { ok: false, text: cfg.message || "На роутере не установлен модуль уведомлений." }; return; }
    const reg = await navigator.serviceWorker.register("sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub) {                                          // старая подписка, которую роутер не знает: делаем заново
      const g = await api("cgi-bin/push", { action: "get", endpoint: sub.endpoint });
      if (!g.subscribed) { await sub.unsubscribe().catch(() => {}); sub = null; }
    }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(cfg.publicKey) });
    const r = await api("cgi-bin/push", { action: "subscribe", subscription: sub.toJSON(), prefs: pushState.prefs || undefined, ua: navigator.userAgent.replace(/\s+/g, " ").slice(0, 300), name: pushState.name || undefined });
    if (locked) return;
    if (!r.ok) { await sub.unsubscribe().catch(() => {}); pushState.msg = { ok: false, text: r.message || "Не получилось включить уведомления." }; return; }
    pushState.subscribed = true; pushState.prefs = r.prefs;
    pushState.msg = { ok: true, text: "Уведомления включены. Нажмите «Проверить уведомление»: оно должно прийти в течение минуты." };
  } catch (e) {
    pushState.msg = { ok: false, text: "Не получилось включить уведомления: " + (e && e.message ? e.message : "ошибка") + ". Если это iPhone, проверьте, что страница открыта с экрана «Домой»." };
  } finally { pushState.busy = false; render(); }
}
async function savePushPrefs() {
  const sub = await (await pushReg())?.pushManager.getSubscription();
  if (!sub) return;
  const r = await api("cgi-bin/push", { action: "update", endpoint: sub.endpoint, prefs: pushState.prefs });
  if (r.ok) pushState.prefs = r.prefs; else pushState.msg = { ok: false, text: r.message || "Не получилось сохранить." };
  render();
}
// Проверка уведомлений по шагам: что именно не работает, видно сразу. Последний шаг ждёт, пока тест дойдёт до телефона.
const DIAG_WAIT_MS = 60000;
let diagWaiter = null;
const DIAG_STEPS = [["env", "Браузер и адрес"], ["perm", "Разрешение на уведомления"], ["sub", "Устройство подключено к дневнику"], ["test", "Тестовое уведомление дошло"]];
const diagSet = (k, state, note = "") => { const s = pushState.diag.find((x) => x[0] === k); if (s) { s[2] = state; s[3] = note; } if (showSettings || screens.at(-1)?.kind === "notifications") render(); };
const diagPause = (ms = 450) => new Promise((r) => setTimeout(r, ms));
if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.dnevnik === "push" && e.data.tag === "test" && diagWaiter) diagWaiter(); });
async function testPush() {
  pushState.busy = true; pushState.msg = null; pushState.diag = DIAG_STEPS.map(([k, label]) => [k, label, "wait", ""]); render();
  try {
    diagSet("env", "run"); await diagPause();
    const sup = pushSupport();
    if (!sup.ok) { diagSet("env", "bad", PUSH_WHY[sup.why] || PUSH_WHY.unsupported); return; }
    diagSet("env", "ok");
    diagSet("perm", "run"); await diagPause();
    if (Notification.permission !== "granted") { diagSet("perm", "bad", "Уведомления запрещены. Откройте настройки браузера для этого сайта и разрешите уведомления. Если у вас Android: Настройки → Приложения → Chrome → Уведомления."); return; }
    diagSet("perm", "ok");
    diagSet("sub", "run"); await diagPause();
    const sub = await (await pushReg())?.pushManager.getSubscription();
    if (!sub) { diagSet("sub", "bad", "Это устройство ещё не подключено. Нажмите «Включить уведомления на этом устройстве»."); return; }
    diagSet("sub", "ok");
    diagSet("test", "run", "Отправляю…");
    const got = new Promise((res) => { diagWaiter = res; });
    const t0 = Date.now();
    const r = await api("cgi-bin/push", { action: "test", endpoint: sub.endpoint });
    pushState.msg = { ok: !!r.ok, text: r.message || (r.ok ? "Отправлено." : "Не получилось.") };
    if (!r.ok) { diagSet("test", "bad", "Роутер не смог отправить уведомление."); return; }
    diagSet("test", "run", "Жду, когда оно дойдёт до телефона (до минуты)…");
    const timeout = new Promise((res) => setTimeout(() => res("late"), DIAG_WAIT_MS));
    if ((await Promise.race([got.then(() => "ok"), timeout])) === "ok") diagSet("test", "ok", `Пришло за ${Math.max(1, Math.round((Date.now() - t0) / 1000))} с.`);
    else diagSet("test", "bad", "За минуту не пришло. Проверьте, что телефон в сети, режим экономии заряда не отключает Chrome и «Не беспокоить» выключен. Если не помогает, уведомление может быть заблокировано провайдером связи с Google.");
  } finally { diagWaiter = null; pushState.busy = false; render(); }
}
const diagIcon = { wait: "○", run: "…", ok: "✓", bad: "✕" };
function diagHtml() {
  const d = pushState.diag;
  if (!d) return "";
  return `<ol class="diag" aria-label="Проверка уведомлений">${d.map(([k, label, st, note]) => `<li class="${st}"><span class="di" aria-hidden="true">${diagIcon[st]}</span><div><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ""}</div></li>`).join("")}</ol>`;
}
async function disablePush() {
  pushState.busy = true; pushState.msg = null; render();
  try {
    const sub = await (await pushReg())?.pushManager.getSubscription();
    if (sub) { await api("cgi-bin/push", { action: "unsubscribe", endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {}); }
    pushState.subscribed = false;
    pushState.msg = { ok: true, text: "Уведомления на этом устройстве выключены." };
  } finally { pushState.busy = false; render(); }
}
const evWhen = (ts) => { const d = new Date(ts * 1000); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
function notifyCard() {
  const s = pushState, p = s.prefs || defaultPrefs();
  let body;
  if (!s.loaded) body = `<p class="hint">Проверяю…</p>`;
  else if (!s.supported) body = `<p class="hint">${esc(PUSH_WHY[s.why] || PUSH_WHY.unsupported)}</p>`;
  else if (!s.subscribed) body = `<p class="hint">Придёт уведомление, когда поставят оценку, зададут домашку, отменят урок или отметят пропуск. Работает и когда страница закрыта.
      Текст уведомления шифруется: прочитать его может только этот телефон.</p>
      <label for="pn-name" class="hint" style="display:block;margin-top:10px">Название этого устройства (по желанию, видно в списке устройств на роутере)</label>
      <input class="pw" id="pn-name" data-pname type="text" maxlength="30" autocomplete="off" placeholder="например: Планшет Ани" value="${esc(s.name)}">
      <button class="setbtn main" data-push="enable" ${s.busy ? "disabled" : ""}>${s.busy ? "Включаю…" : "Включить уведомления на этом устройстве"}</button>`;
  else body = `<p class="hint">Включены на этом устройстве. О чём сообщать:</p>
      ${PUSH_TYPES.map(([k, label, hint]) => `<div class="setrow"><div class="lbl">${esc(label)}<small>${esc(hint)}</small></div>
        <button class="sw" role="switch" aria-checked="${!!p.types[k]}" aria-label="${esc(label)}" data-pf="${k}"></button></div>`).join("")}
      <label for="pn-name" class="hint" style="display:block;margin-top:10px">Название устройства (видно в списке на роутере)</label>
      <input class="pw" id="pn-name" data-pname type="text" maxlength="30" autocomplete="off" placeholder="например: Планшет Ани" value="${esc(s.name)}">
      <div class="setrow"><div class="lbl">Тихие часы<small>В это время уведомления не приходят, утром придёт сводка</small></div>
        <button class="sw" role="switch" aria-checked="${!!p.quiet.on}" aria-label="Тихие часы" data-pq="on"></button></div>
      ${p.quiet.on ? `<div class="qrow">с <input type="time" value="${esc(p.quiet.from)}" data-pq="from" aria-label="Тихие часы с"> до <input type="time" value="${esc(p.quiet.to)}" data-pq="to" aria-label="Тихие часы до"></div>` : ""}
      <button class="setbtn" data-push="test" ${s.busy ? "disabled" : ""}>${s.busy && s.diag ? "Проверяю…" : "Проверить уведомления"}</button>${diagHtml()}
      <button class="setbtn danger" data-push="disable" ${s.busy ? "disabled" : ""}>Выключить на этом устройстве</button>`;
  const msg = s.msg ? `<div class="msg ${s.msg.ok ? "good" : "bad"}">${esc(s.msg.text)}</div>` : "";
  const ev = s.events && s.events.length ? `<h2 style="margin-top:16px;font-size:16px">Что нового</h2>${s.events.map((e) => `<div class="evrow"><b>${esc(e.title)}</b>${esc(e.body)}<small>${esc(evWhen(e.ts))}</small></div>`).join("")}`
    : s.loaded && s.events ? `<p class="hint" style="margin-top:12px">Пока ничего нового.</p>` : "";
  return `<div class="set-card"><h2>Уведомления</h2>${body}${msg}${ev}</div>`;
}

// ---------- Семейный пароль ----------
function noteLocked(r, body) {                     // ответ «нужен пароль» от любого запроса: показываем экран входа
  if (body?.auth === true) { locked = true; lockMsg = null; showSettings = false; render(); void loadHint(); return true; }
  return false;
}
async function loadHint() {                        // подсказка к паролю открыта всем: её показываем на экране входа
  try {
    const r = await fetch("cgi-bin/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }) });
    lockHint = String((await r.json()).hint || "");
  } catch { lockHint = ""; }
  const hint = $("#family-lock-hint");
  if (locked && hint) {
    hint.hidden = !lockHint;
    hint.querySelector("span").textContent = lockHint;
  }
}
function lockCard() {
  const msg = lockMsg ? `<div class="msg ${lockMsg.ok ? "good" : "bad"}">${esc(lockMsg.text)}</div>` : "";
  return `<div class="card setup">${schoolScene()}<h2>Пароль семьи</h2>
    <p>Этот дневник закрыт паролем. Введите пароль, который знает семья.</p>
    <p id="family-lock-hint"${lockHint ? "" : " hidden"}><b>Подсказка:</b> <span>${esc(lockHint)}</span></p>
    <form id="lock-form" autocomplete="on">
      <label for="l-pass">Пароль</label>
      <input id="l-pass" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" ${lockBusy ? "disabled" : ""}>
      <button class="go" type="submit" ${lockBusy ? "disabled" : ""}>${lockBusy ? "Проверяю…" : "Войти"}</button>
    </form>${msg}
    <details><summary>Забыли пароль?</summary>
      <p>Новый пароль может задать тот, кто управляет роутером: в веб-интерфейсе роутера, в разделе «Службы → Дневник → Пароль семьи». Старый пароль знать не нужно, а все устройства потом войдут заново.
      Сбросить пароль прямо на этой странице нельзя: иначе это мог бы сделать кто угодно.</p></details>
    <p class="fine">Устройство запомнит пароль на полгода.</p></div>`;
}
async function submitLock(form) {
  const password = form.password.value;
  if (!password) { lockMsg = { ok: false, text: "Введите пароль." }; return render(); }
  lockBusy = true; lockMsg = null; render();
  const r = await api("cgi-bin/auth", { action: "login", password });
  lockBusy = false;
  if (r.ok) { lockMsg = null; locked = false; return load(); }
  lockMsg = { ok: false, text: r.message || "Не получилось." };
  render();
  const input = $("#l-pass"); if (input) input.focus();
}
function passCard() {
  const on = !!data?.status?.family;
  const field = (id, label, auto) => `<label for="${id}" class="hint" style="display:block;margin-top:10px">${label}</label>
    <input class="pw" id="${id}" name="${id}" type="password" autocomplete="${auto}" autocapitalize="none" autocorrect="off" spellcheck="false">`;
  const msg = passMsg ? `<div class="msg ${passMsg.ok ? "good" : "bad"}">${esc(passMsg.text)}</div>` : "";
  const curHint = data?.status?.familyHint || "";
  const hintField = `<label for="p-hint" class="hint" style="display:block;margin-top:10px">Подсказка к паролю (по желанию). Её видит каждый на экране входа, поэтому сам пароль в ней не пишите.</label>
    <input class="pw" id="p-hint" name="p-hint" type="text" maxlength="100" autocomplete="off" value="${esc(passForm === "set" ? "" : curHint)}">`;
  let body;
  if (passForm) {
    const needCur = passForm !== "set", needNew = passForm === "set" || passForm === "change";
    body = `<form id="pass-form">
      ${needCur ? field("p-cur", "Текущий пароль", "current-password") : ""}
      ${needNew ? field("p-new", "Новый пароль (любой, хоть один символ)", "new-password") + field("p-new2", "Новый пароль ещё раз", "new-password") : ""}
      ${needNew ? `<p class="hint" style="margin:8px 0 0">Короткий пароль легко подобрать, особенно если дневник открыт из интернета.</p>` : ""}
      ${passForm !== "disable" ? hintField : ""}
      <button class="setbtn main" type="submit" ${passBusy ? "disabled" : ""}>${passBusy ? "Сохраняю…" : passForm === "disable" ? "Отключить пароль" : passForm === "hint" ? "Сохранить подсказку" : "Сохранить пароль"}</button>
      <button class="setbtn" type="button" data-pass="cancel">Отмена</button></form>${msg}`;
  } else if (on) {
    body = `<p class="hint">Включён. Без пароля дневник не открывается, даже по ссылке. Каждое устройство вводит его один раз.${curHint ? ` Подсказка: «${esc(curHint)}».` : " Подсказки нет."}</p>
      <button class="setbtn" data-pass="change">Сменить пароль</button>
      <button class="setbtn" data-pass="hint">Изменить подсказку</button>
      <button class="setbtn" data-pass="logout">Выйти на этом устройстве</button>
      <button class="setbtn danger" data-pass="disable">Отключить пароль</button>${msg}`;
  } else {
    body = `<p class="hint">Не задан: дневник видит любой, кто откроет страницу. Если дневник можно открыть вне дома, обязательно задайте пароль.</p>
      <button class="setbtn main" data-pass="set">Задать пароль для семьи</button>${msg}`;
  }
  return `<div class="set-card"><h2>Пароль для семьи</h2>${body}</div>`;
}
async function submitPass(form) {
  const cur = form["p-cur"]?.value || "", n1 = form["p-new"]?.value || "", n2 = form["p-new2"]?.value || "", hint = form["p-hint"]?.value || "";
  if (passForm === "set" || passForm === "change") {
    if (!n1.trim()) { passMsg = { ok: false, text: "Введите пароль." }; return render(); }
    if (n1 !== n2) { passMsg = { ok: false, text: "Пароли не совпадают." }; return render(); }
  }
  passBusy = true; passMsg = null; render();
  const r = await api("cgi-bin/auth", passForm === "disable" ? { action: "disable", current: cur }
    : passForm === "hint" ? { action: "hint", current: cur, hint } : { action: "set", current: cur, password: n1, hint });
  passBusy = false;
  if (locked) return;
  if (!r.ok) { passMsg = { ok: false, text: r.message || "Не получилось." }; return render(); }
  const did = passForm;
  passForm = null; passMsg = { ok: true, text: did === "disable" ? "Пароль отключён. Дневник снова открыт всем, кто видит эту страницу." : did === "hint" ? "Подсказка сохранена." : "Готово. Остальные устройства попросят новый пароль." };
  await load();
  showSettings = true; render();
}
async function passLogout() {                      // выйти на этом устройстве: пароль снова понадобится
  await api("cgi-bin/auth", { action: "logout" });
  try { localStorage.removeItem("cache"); } catch {}
  forgetHomework();
  passForm = null; passMsg = null; showSettings = false; locked = true; lockMsg = null; data = null; render();
}

// ---------- Экран «Настройки» ----------
const setSeg = (key, items) => `<div class="seg">${items.map(([v, label]) =>
  `<button type="button" class="${settings[key] === v ? "on" : ""}" aria-pressed="${settings[key] === v}" data-set="${key}" data-val="${esc(v)}">${esc(label)}</button>`).join("")}</div>`;
const setSwitch = (key, label, hint = "") => `<div class="setrow"><div class="lbl">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ""}</div>
  <button class="sw" role="switch" aria-checked="${settings[key]}" aria-label="${esc(label)}" data-flip="${key}"></button></div>`;
function settingsView() {
  const canLogout = !window.__DATA__ && data?.status && !data.status.needLogin;
  const themes = [["light", "Светлая"], ["dark", "Темная"], ["auto", "Системная"]];
  return `<div class="settings"><div class="settings-native-header">
    <button class="back" data-settings-close aria-label="Назад">${nativeIcon("back")}</button><h1>Настройки и темная тема</h1></div>
    <div class="native-rating-switch">${setSwitch("showRating", "Показывать рейтинг")}</div>
    <h2 class="settings-theme-heading" id="theme-heading">Тема оформления</h2>
    <div class="native-themes" role="group" aria-labelledby="theme-heading">${themes.map(([key, title]) =>
      `<button type="button" class="native-theme" data-set="theme" data-val="${key}" aria-pressed="${settings.theme === key}">
        ${key === "auto" ? "" : `<i class="${key}" aria-hidden="true"></i>`}<strong>${title}</strong>
        ${key === "auto" ? "<small>Такая же, как на устройстве</small>" : ""}
      </button>`).join("")}</div>
    <div class="set-card"><h2>Рейтинг</h2>
      ${setSwitch("showImportantRating", "Показывать рейтинг во «Важном»")}
      ${setSwitch("showSavedRating", "Показывать последнее доступное место", "Если Дневник.ру не вернул свежее место.")}</div>
    <div class="set-card"><h2>Последние оценки</h2>
      ${setSwitch("showRecentAverage", "Показывать средний балл в карточках", "Средний балл по предмету за период, к которому относится оценка.")}</div>
    <div class="set-card"><h2>Размер текста и кнопок</h2><p class="hint">Один размер на всех экранах: домашка, оценки и расписание.</p>
      ${setSeg("scale", [[0.8, "Мини"], [0.9, "Мелко"], [1, "Обычно"], [1.1, "Крупно"], [1.2, "Очень"]])}</div>
    <div class="set-card"><h2>Листание дней</h2>
      ${setSwitch("swipe", "Листать дни свайпом", "В режиме «По одному дню» в Домашке. Стрелки ‹ › работают всегда.")}</div>
    <div class="set-card"><h2>Домашка</h2><button class="setbtn" type="button" data-open-homework>Открыть домашку</button><p class="hint">Как показывать задания.</p>
      ${setSeg("hwMode", [["feed", "Лентой"], ["pages", "По одному дню"]])}
      ${setSwitch("showPast", "Прошлые дни сразу открыты", "Только для ленты: над сегодняшним днём видны прошлые.")}</div>
    <div class="set-card"><h2>Расписание</h2>
      <h3>Как определять сегодняшний день</h3>
      ${setSeg("schoolShift", [["calendar", "По календарю"], ["first", "Первая смена"], ["second", "Вторая смена"]])}
      <p class="hint">Во «Важном» и «Дневнике» первая смена переключается на следующий учебный день в 13:00, вторая — в 18:00 по времени устройства.</p>
      ${setSwitch("teachers", "Учителя рядом с уроками", "Фамилия и инициалы под названием урока.")}${Object.values(data?.teachers || {}).some((entries) => entries.length) ? '<button class="setbtn" type="button" data-pview="teachers">Учителя</button>' : ""}</div>
    <div class="set-card"><h2>Что открывать при запуске</h2>${setSeg("startTab", [["hw", "Важное"], ["plan", "Дневник"], ["marks", "Оценки"], ["homework", "Домашка"]])}</div>
    <div class="set-card"><h2>Порядок</h2>
      <button class="setbtn ${askClearDone ? "asked" : ""}" data-clear-done>${askClearDone ? `Снять все отметки${hasSharedHomeworkState() ? " на всех устройствах" : ""}? Нажмите ещё раз` : "Снять все отметки «сделано»"}</button>
      <button class="setbtn" data-reset-settings>Сбросить настройки</button></div>
    ${window.__DATA__ ? "" : `<div id="notifications">${notifyCard()}</div>`}
    ${window.__DATA__ || typeof data?.status?.family !== "boolean" ? "" : passCard()}
    ${canLogout ? `<div class="set-card" id="account"><h2>Аккаунт</h2><p class="hint">Вход в Дневник.ру хранится на роутере.</p>
      <button class="setbtn danger" data-change-login>Выйти из аккаунта</button></div>` : ""}
    ${data?.version ? `<div class="ver">Мой дневник · версия ${esc(data.version)}</div>` : ""}</div>`;
}
