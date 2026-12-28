#!/usr/bin/python3
"""Отдаёт данные дневника странице, но только тому, кто знает семейный пароль (если он включён).
Сами данные лежат вне папки, которую раздаёт веб-сервер (/tmp/dnevnik-private), поэтому прямой ссылкой их не достать."""
import json
import os
import sys
from urllib.parse import parse_qs

HOME_DIR = os.environ.get("DNEVNIK_HOME", "/root/dnevnik")      # другое значение нужно только тестам
OUT_FILE = os.environ.get("DNEVNIK_OUT", "/tmp/dnevnik-private/data.json")
sys.path.insert(0, HOME_DIR)
import auth  # noqa: E402

DATA = os.path.join(HOME_DIR, "data")
extra = ""
content_type = "application/json; charset=utf-8"
method = os.environ.get("REQUEST_METHOD", "GET")
query = parse_qs(os.environ.get("QUERY_STRING", ""))
preview = query.get("preview")
if query.get("homework") == ["1"]:
    if not auth.authed(DATA, os.environ.get("HTTP_COOKIE")):
        code, result = auth.locked_reply()
    else:
        import core
        if method == "POST":
            length = os.environ.get("CONTENT_LENGTH", "")
            is_json = os.environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower() == "application/json"
            if not is_json or not length.isascii() or not length.isdigit() or len(length) > 6 or int(length) > core.HOMEWORK_BODY_LIMIT:
                code, result = 400, {"ok": False}
            else:
                code, result = core.homework_request(DATA, method, sys.stdin.buffer.read(int(length)))
        else:
            code, result = core.homework_request(DATA, method)
    body = json.dumps(result, ensure_ascii=False).encode("utf-8")
elif method not in ("GET", "HEAD") or (preview and method != "GET"):
    code, body = 405, b'{"ok": false}'
elif query.get("class") == ["1"]:
    if not auth.authed(DATA, os.environ.get("HTTP_COOKIE")):
        code, result = auth.locked_reply()
    else:
        import core
        code, result = 200, core.class_roster(DATA)
    body = json.dumps(result, ensure_ascii=False).encode("utf-8")
else:
    code, body = auth.private_page(DATA, OUT_FILE, os.environ.get("HTTP_COOKIE"))
    if code == 200 and preview:
        import attachments
        import fcntl
        # До завершения CGI удерживаем один из двух слотов. Файлы блокировок
        # в /tmp пустые, сам документ никогда не записывается на диск.
        for slot in range(2):
            lock = open(os.path.join(os.path.dirname(OUT_FILE), f"preview-{slot}.lock"), "a")
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                lock.close()
                continue
            code, content_type, body = attachments.preview(json.loads(body), preview[0])
            break
        else:
            code = 429
            body = json.dumps({"message": "Сейчас загружаются другие файлы. Повторите через минуту."}).encode()
        extra = f"X-Content-Type-Options: nosniff\r\nContent-Length: {len(body)}\r\n"
    elif code == 200:
        import core
        status, state = core.homework_request(DATA)
        if status == 200:
            try:
                page = json.loads(body)
                page["homework"] = state
                body = json.dumps(page, ensure_ascii=False).encode("utf-8")
            except (ValueError, TypeError):
                pass
        if auth.enabled(DATA):                              # «последний заход»: только для устройств с семейным паролем
            try:
                import devices
                seen = os.environ.get("DNEVNIK_SEEN", devices.SEEN_DEFAULT)
                had = devices.dev_id_from_cookie(os.environ.get("HTTP_COOKIE"))
                did = had or devices.new_dev_id()
                devices.touch(seen, did, os.environ.get("HTTP_USER_AGENT"), os.environ.get("REMOTE_ADDR"))
                if not had:                                # вошедшие до обновления получают метку при первом заходе
                    secure = os.environ.get("HTTPS", "").lower() == "on" or auth.is_secure_host(os.environ.get("HTTP_HOST"))
                    extra = "Set-Cookie: " + devices.dev_cookie_header(did, secure) + "\r\n"
            except Exception:
                pass
sys.stdout.buffer.write((auth.status_line(code) + "\r\nContent-Type: " + content_type + "\r\nCache-Control: no-store\r\n" + extra + "\r\n").encode("ascii"))
sys.stdout.buffer.write(body)
