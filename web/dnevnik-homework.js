// Отметки хранятся на сервере. Локальная очередь сохраняет изменения без сети.
const HOMEWORK_QUEUE = "homeworkSync";
const homeworkKeyPattern = /^\d{4}-\d{2}-\d{2}\|[^\x00-\x1f]{1,200}\|\d{1,3}$/u;
const savedHomework = store.get(HOMEWORK_QUEUE, null);
let homeworkState = savedHomework?.scope && savedHomework.done && Array.isArray(savedHomework.pending) ? savedHomework : null;
let homeworkSyncing = false;

function homeworkOperation(change) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return { ...change, id: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("") };
}

function hasSharedHomeworkState() {
  return !window.__DATA__ && !!data?.homework?.scope && homeworkState?.scope === data.homework.scope;
}

function applyHomeworkChange(marks, change) {
  if (change.action === "clear") return {};
  if (change.action === "merge") {
    for (const key of change.keys) marks[key] = 1;
  } else if (change.done) marks[change.key] = 1;
  else delete marks[change.key];
  return marks;
}

function homeworkMarks() {
  if (!hasSharedHomeworkState()) return store.get("done", {}) || {};
  return homeworkState.pending.reduce(applyHomeworkChange, { ...homeworkState.done });
}

function adoptHomework(snapshot) {
  if (!snapshot?.scope || homeworkState?.scope === snapshot.scope) return;
  const pending = [];
  if (!homeworkState) {
    const legacy = store.get("done", {}) || {};
    const keys = Object.keys(legacy).filter((key) => legacy[key] && homeworkKeyPattern.test(key));
    for (let i = 0; i < keys.length; i += 64) pending.push(homeworkOperation({ action: "merge", keys: keys.slice(i, i + 64) }));
  }
  homeworkState = { scope: snapshot.scope, done: snapshot.done, pending };
  store.set(HOMEWORK_QUEUE, homeworkState);
  try { localStorage.removeItem("done"); } catch {}
}

function forgetHomework() {
  homeworkState = null;
  try { localStorage.removeItem("done"); localStorage.removeItem(HOMEWORK_QUEUE); } catch {}
}

function refreshHomeworkView() {
  if (locked || !data || showSettings) return;
  if (!["hw", "homework", "plan"].includes(tab)) {
    if (screens.at(-1)?.t === "lesson") renderScreen();
    return;
  }
  const y = window.scrollY, focused = document.activeElement?.closest(".check");
  const key = focused?.dataset.lessonDone || focused?.closest(".strip")?.dataset.key;
  const expanded = [...document.querySelectorAll(".lesson2.open .strip[data-key]")].map((strip) => strip.dataset.key);
  render();
  for (const entry of expanded) {
    $(`.lesson2 .strip[data-key="${CSS.escape(entry)}"]`)?.closest(".lesson2")?.classList.add("open");
  }
  if (key) {
    const selector = focused.dataset.lessonDone ? `[data-lesson-done="${CSS.escape(key)}"]` : `.strip[data-key="${CSS.escape(key)}"] .check`;
    $(selector)?.focus({ preventScroll: true });
  }
  window.scrollTo(0, y);
}

function changeHomework(change) {
  if (hasSharedHomeworkState()) {
    homeworkState.pending.push(homeworkOperation(change));
    store.set(HOMEWORK_QUEUE, homeworkState);
    void syncHomework();
  } else if (change.action === "clear") {
    try { localStorage.removeItem("done"); } catch {}
  } else {
    store.set("done", applyHomeworkChange(homeworkMarks(), change));
  }
  refreshHomeworkView();
}

function toggleHomework(key) {
  if (key) changeHomework({ action: "set", key, done: !homeworkMarks()[key] });
}

async function syncHomework() {
  if (homeworkSyncing || locked || !hasSharedHomeworkState()) return;
  homeworkSyncing = true;
  const current = homeworkState;
  try {
    do {
      const operation = current.pending[0];
      const response = await fetch("cgi-bin/data?homework=1", operation ? {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: current.scope, ...operation }),
      } : { cache: "no-store" });
      if (current !== homeworkState || locked) return;
      if ([401, 404, 409].includes(response.status)) {
        await load();
        return;
      }
      if (operation && response.status === 400) {
        current.pending.shift();
        store.set(HOMEWORK_QUEUE, current);
        refreshHomeworkView();
        toast("Не удалось сохранить отметку");
        continue;
      }
      if (!response.ok) return;
      const snapshot = await response.json();
      if (current !== homeworkState || locked || snapshot.scope !== current.scope || !snapshot.done) return;
      const before = Object.keys(homeworkMarks()).sort().join("\n");
      current.done = snapshot.done;
      if (operation) current.pending.shift();
      store.set(HOMEWORK_QUEUE, current);
      if (before !== Object.keys(homeworkMarks()).sort().join("\n")) refreshHomeworkView();
    } while (current === homeworkState && current.pending.length);
  } catch {
    // При следующем обращении к роутеру повторяем изменение с тем же значением.
  } finally {
    homeworkSyncing = false;
  }
}
