// Вложения открываются в том же стеке экранов, что и уроки.
const documentPreviews = new WeakMap();

function openDocument(file, key) {
  const screen = { t: "file", file };
  const preview = { controller: new AbortController() };
  documentPreviews.set(screen, preview);
  const kind = file.ext.toLowerCase();
  if (window.__DATA__) preview.message = "Предпросмотр документов доступен в дневнике на роутере.";
  else if (kind === "doc" || kind === "dox") preview.message = "Для просмотра старого формата DOC откройте оригинал.";
  else if (kind === "pdf" && navigator.pdfViewerEnabled === false) preview.message = "Этот браузер не показывает PDF внутри страницы.";
  openScreen(screen);
  if (!preview.message) loadDocument(screen, key, kind);
}

async function loadDocument(screen, key, kind) {
  const preview = documentPreviews.get(screen);
  try {
    const response = await fetch(`cgi-bin/data?preview=${encodeURIComponent(key)}`, { signal: preview.controller.signal });
    if (!response.ok) {
      preview.message = (await response.json()).message || "Не удалось открыть предпросмотр.";
    } else if (kind === "pdf" && response.headers.get("Content-Type")?.startsWith("application/pdf")) {
      const pdf = await response.blob();
      if (!preview.controller.signal.aborted) preview.url = URL.createObjectURL(pdf);
    } else {
      preview.sections = officeSections((await response.json()).parts, kind);
    }
  } catch {
    preview.message = "Не удалось открыть предпросмотр.";
  }
  if (!preview.controller.signal.aborted && screens.at(-1) === screen) renderScreen("", true);
}

function officeSections(parts, kind) {
  const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const presentation = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const drawing = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const documentRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const packageRel = "http://schemas.openxmlformats.org/package/2006/relationships";
  const readPart = (name) => {
    if (typeof parts?.[name] !== "string") throw new Error("Missing document part");
    const xml = new DOMParser().parseFromString(parts[name], "application/xml");
    if (xml.doctype || xml.getElementsByTagName("parsererror").length) throw new Error("Invalid document XML");
    return xml;
  };
  const children = (node, ns, name) => [...node.children].filter((child) => child.namespaceURI === ns && child.localName === name);
  const paragraph = (node, ns) => [...node.getElementsByTagNameNS(ns, "t")].map((text) => text.textContent).join("");

  if (kind === "docx") {
    const body = readPart("word/document.xml").getElementsByTagNameNS(word, "body")[0];
    if (!body) throw new Error("Missing document body");
    // Соблюдаем порядок абзацев и таблиц в документе.
    return [{ blocks: [...body.children].filter((node) => node.namespaceURI === word).flatMap((node) => {
      if (node.localName === "p") return [{ text: paragraph(node, word) }];
      if (node.localName !== "tbl") return [];
      return [{ rows: children(node, word, "tr").map((row) =>
        children(row, word, "tc").map((cell) => children(cell, word, "p").map((p) => paragraph(p, word)).join("\n"))) }];
    }) }];
  }

  const rels = readPart("ppt/_rels/presentation.xml.rels").getElementsByTagNameNS(packageRel, "Relationship");
  const targets = new Map([...rels].filter((link) => link.getAttribute("TargetMode") !== "External")
    .map((link) => [link.getAttribute("Id"), link.getAttribute("Target") || ""]));
  const slides = readPart("ppt/presentation.xml").getElementsByTagNameNS(presentation, "sldId");
  return [...slides].map((slide, index) => {
    const target = targets.get(slide.getAttributeNS(documentRel, "id"))?.replace(/^\/?ppt\/|^\.\//, "");
    if (!target || !/^slides\/slide[0-9]+\.xml$/.test(target)) throw new Error("Invalid slide path");
    const paragraphs = readPart(`ppt/${target}`).getElementsByTagNameNS(drawing, "p");
    return { title: `Слайд ${index + 1}`, blocks: [...paragraphs].map((p) => ({ text: paragraph(p, drawing) })) };
  });
}

function releaseDocument(screen) {
  const preview = documentPreviews.get(screen);
  if (!preview) return;
  preview.controller.abort();
  if (preview.url) URL.revokeObjectURL(preview.url);
  documentPreviews.delete(screen);
}

function documentScreen(screen) {
  const { file } = screen;
  const preview = documentPreviews.get(screen);
  const title = `${file.name}.${file.ext}`;
  const original = `<a class="document-original" href="${esc(file.url)}" target="_blank" rel="noopener noreferrer">Открыть оригинал</a>`;
  let contents;
  if (preview.url) {
    contents = `<object class="document-pdf" data="${esc(preview.url)}" type="application/pdf" aria-label="${esc(title)}">
      <p>Если PDF не виден, откройте оригинал.</p></object>`;
  } else if (preview.sections) {
    const sections = preview.sections.filter((section) => section.title || section.blocks.length);
    contents = sections.length ? sections.map((section) => `<section class="document-section">
      ${section.title ? `<h2>${esc(section.title)}</h2>` : ""}
      ${section.blocks.map((block) => block.rows
        ? `<div class="document-table"><table><tbody>${block.rows.map((row) =>
          `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
        : `<p>${esc(block.text)}</p>`).join("")}</section>`).join("")
      : "<p>В документе нет текста для предпросмотра.</p>";
  } else {
    contents = `<p role="status">${esc(preview.message || "Загружаем файл…")}</p>`;
  }
  return { theme: "light", html: scrTop(title) + `<div class="document-preview">${original}${contents}</div>` };
}
