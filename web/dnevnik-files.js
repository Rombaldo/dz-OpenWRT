// Документ живёт только до возврата к уроку. Код нужного формата загружается по нажатию.
const documentPreviews = new WeakMap();
const readerVersion = "0.30.0";

function openDocument(file, key) {
  const screen = { t: "file", file };
  const preview = { controller: new AbortController() };
  documentPreviews.set(screen, preview);
  openScreen(screen);
  const kind = file.ext.toLowerCase();
  if (window.__DATA__) return documentError(screen, "Откройте вложение в дневнике на роутере.");
  if (!["pdf", "docx", "pptx"].includes(kind)) return documentError(screen, "Для старого формата DOC доступен только оригинал.");
  if (!window.DecompressionStream) return documentError(screen, "Для просмотра обновите браузер.");
  loadDocument(screen, key, kind);
}

function releaseDocument(screen) {
  const preview = documentPreviews.get(screen);
  if (!preview) return;
  preview.controller.abort();
  clearTimeout(preview.timer);
  preview.port?.close();
  documentPreviews.delete(screen);
}

function documentError(screen, message) {
  if (screens.at(-1) !== screen) return;
  releaseDocument(screen);
  const panel = $("#screen .document-preview");
  panel.querySelector("iframe")?.remove();
  panel.querySelector(".reader-controls").hidden = true;
  const status = panel.querySelector("[role=status]");
  status.hidden = false;
  status.textContent = message;
}

async function readDocument(response, status) {
  const size = Number(response.headers.get("Content-Length"));
  if (!response.body || !size || size > 24 * 1024 * 1024) return response.arrayBuffer();
  const file = new Uint8Array(size);
  const reader = response.body.getReader();
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    file.set(value, offset);
    offset += value.length;
    status.textContent = `Загрузка · ${Math.round(offset / size * 100)}%`;
  }
  if (offset !== size) throw new Error("Incomplete document");
  return file.buffer;
}

async function loadDocument(screen, key, kind) {
  const preview = documentPreviews.get(screen);
  const { signal } = preview.controller;
  const panel = $("#screen .document-preview");
  const status = panel.querySelector("[role=status]");
  const controls = panel.querySelector(".reader-controls");
  const fallback = "Не удалось показать файл. Попробуйте ещё раз или откройте оригинал.";
  preview.timer = setTimeout(() => documentError(screen, "Загрузка затянулась. Попробуйте открыть файл ещё раз."), 210000);
  try {
    const [response, reader, library] = await Promise.all([
      fetch(`cgi-bin/data?preview=${encodeURIComponent(key)}`, { signal, cache: "no-store" }),
      fetch(`reader.html?v=${readerVersion}`, { signal }),
      fetch(`reader-${kind}.bin?v=${readerVersion}`, { signal }),
    ]);
    if (!response.ok) {
      const error = await response.json();
      return documentError(screen, error.message || fallback);
    }
    if (!reader.ok || !library.ok) throw new Error();
    const [file, html, bundle] = await Promise.all([readDocument(response, status), reader.text(), library.arrayBuffer()]);
    if (signal.aborted) return;
    status.textContent = kind === "pptx" ? "Готовим слайды…" : "Готовим страницы…";
    const frame = document.createElement("iframe");
    frame.title = kind === "pptx" ? "Слайды презентации" : "Страницы документа";
    frame.setAttribute("sandbox", "allow-scripts");
    const { port1, port2 } = new MessageChannel();
    preview.port = port1;
    port1.onmessage = ({ data }) => {
      if (signal.aborted) return;
      clearTimeout(preview.timer);
      if (data.error) return documentError(screen, data.password ? "Документ защищён паролем. Откройте оригинал." : fallback);
      status.hidden = true;
      controls.hidden = false;
      panel.querySelector(".reader-page").textContent = `${data.page} / ${data.total}`;
      panel.querySelector("[data-reader=fit]").textContent = `${data.zoom}%`;
      for (const [action, disabled] of Object.entries({
        prev: data.page <= 1, next: data.page >= data.total, out: data.zoom <= 50, in: data.zoom >= 300,
      })) panel.querySelector(`[data-reader=${action}]`).disabled = disabled;
    };
    controls.addEventListener("click", (event) => {
      const action = event.target.closest("[data-reader]")?.dataset.reader;
      if (action) port1.postMessage(action);
    }, { signal });
    frame.addEventListener("load", () => {
      frame.contentWindow.postMessage({ kind, file, bundle }, "*", [port2, file, bundle]);
    }, { once: true, signal });
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    frame.srcdoc = html.replaceAll("@@READER_NONCE@@", nonce);
    panel.append(frame);
  } catch {
    if (!signal.aborted) documentError(screen, fallback);
  }
}

function documentScreen({ file }) {
  const button = (action, label, icon) => `<button type="button" aria-label="${label}" title="${label}" data-reader="${action}">${icon}</button>`;
  const slide = file.ext.toLowerCase() === "pptx";
  return { theme: "light", html: scrTop(`${file.name}.${file.ext}`) + `<div class="document-preview">
    <div class="reader-tools">
      <div class="reader-controls" hidden>
        ${button("prev", slide ? "Предыдущий слайд" : "Предыдущая страница", "‹")}
        <span class="reader-page" aria-live="polite"></span>
        ${button("next", slide ? "Следующий слайд" : "Следующая страница", "›")}
        ${button("out", "Уменьшить", "−")}${button("fit", "Вписать в окно", "100%")}${button("in", "Увеличить", "+")}
      </div>
      <a class="document-original" href="${esc(file.url)}" target="_blank" rel="noopener noreferrer" aria-label="Открыть оригинал">Оригинал ↗</a>
    </div>
    <p role="status">Загружаем файл${file.size ? " · " + fmtSize(file.size) : ""}…</p>
  </div>` };
}
