"""Локальный предпросмотр вложений, ссылки на которые уже есть в дневнике."""
import io
from http.client import HTTPException
import json
import re
import urllib.request
import zipfile
from urllib.parse import urlsplit

from core import make_ssl_context, trusted_link


MAX_FILE = 24 * 1024 * 1024
MAX_EXPANDED = 96 * 1024 * 1024
MAX_XML = 16 * 1024 * 1024
OFFICE_TYPES = {
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


def allowed_url(url):
    try:
        parts = urlsplit(url)
        return trusted_link(url) and not (parts.username or parts.password) and parts.port in (None, 443)
    except ValueError:
        return False


class AttachmentRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed_url(newurl):
            raise ValueError("unexpected download host")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url):
    opener = urllib.request.build_opener(AttachmentRedirect(), urllib.request.HTTPSHandler(context=make_ssl_context()))
    with opener.open(url, timeout=25) as response:
        raw = response.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE:
        raise OverflowError
    return raw


def check_office(raw, kind):
    """Проверяем контейнер без распаковки медиа и без записи на диск."""
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        parts = archive.infolist()
        if len(parts) > 4096 or sum(info.file_size for info in parts) > MAX_EXPANDED:
            raise OverflowError
        archive.getinfo("word/document.xml" if kind == "docx" else "ppt/presentation.xml")
        names = set()
        for info in parts:
            name = info.filename
            if (name in names or name.startswith("/") or ".." in name.split("/")
                    or "\\" in name or info.flag_bits & 1):
                raise ValueError("invalid Office archive")
            names.add(name)
            if not name.lower().endswith((".xml", ".rels")):
                continue
            if info.file_size > MAX_XML:
                raise OverflowError
            # Нулевые байты могут разделять буквы в UTF-16/32.
            xml = archive.read(info).replace(b"\0", b"")
            if b"<!DOCTYPE" in xml or b"<!ENTITY" in xml:
                raise ValueError("unsupported XML")


def preview(payload, key):
    """По позиции вложения из открытого дневника возвращает оригинальные байты для изолированного просмотрщика."""
    def error(code, message):
        return code, "application/json; charset=utf-8", json.dumps({"message": message}, ensure_ascii=False).encode()

    match = re.fullmatch(r"(\d{4}-\d{2}-\d{2})\|(\d{1,3})\|(\d{1,3})", key)
    if not match:
        return error(400, "Неверная ссылка на вложение.")
    try:
        day = next(day for day in payload["days"] if day["date"] == match[1])
        file = day["lessons"][int(match[2])]["files"][int(match[3])]
        url, kind = file.get("url", ""), file.get("ext", "").lower()
    except (StopIteration, IndexError, KeyError, TypeError):
        return error(404, "Вложение не найдено.")
    if kind not in {"pdf", "docx", "pptx"} or not allowed_url(url):
        return error(404, "Для этого вложения предпросмотр недоступен.")
    try:
        if (file.get("size") or 0) > MAX_FILE:
            raise OverflowError
        raw = download(url)
        if kind == "pdf":
            if not raw[:1024].lstrip(b" \t\n\r\0").startswith(b"%PDF-"):
                return error(502, "Источник не вернул PDF. Попробуйте открыть оригинал.")
            return 200, "application/pdf", raw
        check_office(raw, kind)
        return 200, OFFICE_TYPES[kind], raw
    except OverflowError:
        return error(413, "Файл слишком большой для просмотра. Лимит — 24 МБ, после распаковки — 96 МБ. Откройте оригинал.")
    except (OSError, EOFError, ValueError, KeyError, RuntimeError, HTTPException, zipfile.BadZipFile):
        return error(502, "Предпросмотр недоступен. Попробуйте открыть оригинал.")
