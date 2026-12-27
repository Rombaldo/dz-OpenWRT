"""Локальный предпросмотр вложений, ссылки на которые уже есть в дневнике."""
import io
from http.client import HTTPException
import json
import re
import urllib.request
import zipfile
from urllib.parse import urlsplit

from core import make_ssl_context, trusted_link


MAX_FILE = 8 * 1024 * 1024
MAX_XML = 2 * 1024 * 1024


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
    with opener.open(url, timeout=12) as response:
        raw = response.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE:
        raise OverflowError
    return raw


def office_parts(raw, kind):
    """Достаёт только нужные XML-части. XML разбирает браузер, на OpenWrt модуль не нужен."""
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        names = ["word/document.xml"] if kind == "docx" else ["ppt/presentation.xml", "ppt/_rels/presentation.xml.rels"]
        if kind == "pptx":
            names.extend(name for name in archive.namelist() if re.fullmatch(r"ppt/slides/slide[0-9]+\.xml", name))
        parts = [archive.getinfo(name) for name in names]
        if len(parts) > 102 or sum(info.file_size for info in parts) > MAX_XML:
            raise OverflowError
        result = {}
        for info in parts:
            content = archive.read(info)
            encoding = "utf-16" if content.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            xml = content.decode(encoding)
            if "<!DOCTYPE" in xml or "<!ENTITY" in xml:
                raise ValueError("unsupported XML")
            result[info.filename] = xml
        return result


def preview(payload, key):
    """По позиции вложения из открытого дневника возвращает PDF или безопасные для разбора части Office."""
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
            if not raw.startswith(b"%PDF-"):
                return error(502, "Источник не вернул PDF. Попробуйте открыть оригинал.")
            return 200, "application/pdf", raw
        parts = office_parts(raw, kind)
        return 200, "application/json; charset=utf-8", json.dumps({"parts": parts}, ensure_ascii=False).encode()
    except OverflowError:
        return error(413, "Файл слишком большой для предпросмотра. Откройте оригинал.")
    except (OSError, EOFError, ValueError, KeyError, RuntimeError, HTTPException, zipfile.BadZipFile):
        return error(502, "Предпросмотр недоступен. Попробуйте открыть оригинал.")
