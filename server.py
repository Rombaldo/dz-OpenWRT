"""Сервер для Mac и для разработки: раз в N минут обновляет дневник и отдаёт страницу по Wi-Fi.
(На роутере то же делают cron и встроенный веб-сервер роутера, см. router/.)

Запуск:  .venv/bin/python server.py          (настоящие данные)
         .venv/bin/python server.py --demo   (выдуманные данные, вход не нужен)
Открыть: http://<адрес-Mac>:8765  (адрес печатается при запуске)
"""
import json
import socket
import sys
import threading
import time
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs
from pathlib import Path

import auth
import core
import devices
import fetcher
import push

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DEMO = "--demo" in sys.argv   # выдуманные данные, без входа и без обращений к сайту
PORT = 8766 if DEMO else 8765
VERSION = (ROOT / "VERSION").read_text().strip()
INTERVAL = 20 * 60          # обновление раз в 20 минут
NIGHT = (23, 6)             # ночью не ходим на сайт
MIN_MANUAL_GAP = 120        # кнопка «Обновить» не чаще раза в 2 минуты

state = {"needLogin": not (fetcher.SESSION.exists() or (fetcher.DATA / "credentials.json").exists()), "error": None, "lastTry": 0, "syncing": False}
wake = threading.Event()
PUSH_DIR = None   # только для тестов: где лежат подписки уведомлений. Обычно None: в демо уведомлений нет, иначе папка data
AUTH_DIR = None   # только для тестов: где лежит auth.json. Обычно None: в демо пароля нет, иначе берётся папка data


def push_dir():
    return PUSH_DIR or (None if DEMO else fetcher.DATA)


def auth_dir():
    return AUTH_DIR or (None if DEMO else fetcher.DATA)


def homework_dir():
    return AUTH_DIR if DEMO else fetcher.DATA


def worker():
    while True:
        now = datetime.now()
        night = now.hour >= NIGHT[0] or now.hour < NIGHT[1]
        due = time.time() - state["lastTry"] >= INTERVAL
        if (due and not night and not state["needLogin"]) or (wake.is_set() and not state["needLogin"]):
            wake.clear()
            state["syncing"] = True
            state["lastTry"] = time.time()
            try:
                fetcher.sync()
                state["error"] = None
            except fetcher.NeedLogin as e:
                state["needLogin"] = True
                state["error"] = str(e)
                print("Нужно войти заново:", e, flush=True)
            except Exception as e:  # сеть упала и т.п. - покажем старые данные
                state["error"] = f"{type(e).__name__}: {e}"
                traceback.print_exc()
            finally:
                state["syncing"] = False
        # вход могли обновить командой login - подхватываем
        if state["needLogin"] and fetcher.SESSION.exists():
            if fetcher.SESSION.stat().st_mtime > state["lastTry"]:
                state["needLogin"] = False
                wake.set()
        time.sleep(5)


def read_data():
    if DEMO:
        from dev.sample import make_sample
        d = make_sample()
        d["status"] = {"needLogin": False, "error": None, "syncing": False}
        d["config"] = {"name": "Тест"}
        d["version"] = VERSION
        if auth_dir() is not None:
            d["status"]["family"] = auth.enabled(auth_dir())
            d["status"]["familyHint"] = auth.get_hint(auth_dir()) if d["status"]["family"] else ""
        return d
    try:
        d = json.loads(fetcher.OUT.read_text())
    except (OSError, ValueError):
        d = {"updatedAt": None, "days": []}
    d["status"] = {"needLogin": state["needLogin"], "error": state["error"], "syncing": state["syncing"],
                   "canRestore": core.backup_available(fetcher.DATA)}
    d.setdefault("config", {})
    d["version"] = VERSION
    if auth_dir() is not None:
        d["status"]["family"] = auth.enabled(auth_dir())
        d["status"]["familyHint"] = auth.get_hint(auth_dir()) if d["status"]["family"] else ""
    return d


MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype, extra=None):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", (extra or {}).get("Cache-Control", "no-cache"))
        for k, v in (extra or {}).items():
            if k != "Cache-Control":
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def locked(self):
        """Включён семейный пароль, а запрос пришёл без него: отвечаем отказом (как на роутере). True, если ответ уже отправлен."""
        d = auth_dir()
        if d is None or auth.authed(d, self.headers.get("Cookie")):
            return False
        code, body = auth.locked_reply()
        self.send(code, json.dumps(body, ensure_ascii=False), MIME[".json"])
        return True

    def do_POST(self):
        if self.path == "/cgi-bin/data?homework=1":
            if self.locked():
                return
            directory = homework_dir()
            if directory is None:
                return self.send(404, '{"ok": false}', MIME[".json"])
            length = self.headers.get("Content-Length", "")
            if (self.headers.get_content_type() != "application/json" or not length.isascii() or not length.isdigit()
                    or len(length) > 6 or int(length) > core.HOMEWORK_BODY_LIMIT):
                return self.send(400, '{"ok": false}', MIME[".json"])
            code, body = core.homework_request(directory, "POST", self.rfile.read(int(length)))
            return self.send(code, json.dumps(body, ensure_ascii=False), MIME[".json"], {"Cache-Control": "no-store"})
        if self.path == "/cgi-bin/auth":   # тот же адрес и те же правила, что на роутере
            d = auth_dir()
            if d is None:
                return self.send(200, json.dumps({"ok": False, "message": "Это демо: пароля здесь нет."}, ensure_ascii=False), MIME[".json"])
            try:
                payload = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 2048)).decode("utf-8"))
            except Exception:
                payload = None
            secure = self.headers.get("X-Forwarded-Proto", "").lower() == "https" or auth.is_secure_host(self.headers.get("Host"))
            code, body, cookie = auth.handle(d, payload, self.headers.get("Cookie"), Path(d) / "auth-throttle.json", secure=secure)
            if isinstance(payload, dict) and payload.get("action") == "login" and code in (200, 401) and body.get("enabled") is not False:   # журнал входов, как на роутере
                try:
                    did = devices.dev_id_from_cookie(self.headers.get("Cookie")) or devices.new_dev_id()
                    devices.record_login(d, code == 200, self.headers.get("User-Agent"), self.client_address[0], did)
                    if code == 200:
                        devices.touch(Path(d) / "devices-seen.json", did, self.headers.get("User-Agent"), self.client_address[0])
                except Exception:
                    pass
            return self.send(code, json.dumps(body, ensure_ascii=False), MIME[".json"], {"Set-Cookie": cookie} if cookie else None)
        if self.path == "/cgi-bin/push":   # тот же адрес, что на роутере (за паролем семьи)
            if self.locked():
                return
            d = push_dir()
            if d is None:
                return self.send(200, json.dumps({"ok": False, "message": "Это демо: уведомлений здесь нет."}, ensure_ascii=False), MIME[".json"])
            try:
                payload = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 8192)).decode("utf-8"))
            except Exception:
                payload = None
            code, body = push.handle(d, payload)
            return self.send(code, json.dumps(body, ensure_ascii=False), MIME[".json"])
        if self.path in ("/cgi-bin/setup", "/cgi-bin/logout", "/cgi-bin/refresh") and self.locked():
            return
        if self.path == "/cgi-bin/setup":   # тот же адрес, что и на роутере
            if DEMO:   # демо-режим никогда не обращается к настоящему сайту
                return self.send(200, json.dumps({"ok": False, "message": "Это демо: вход здесь не работает."}, ensure_ascii=False), MIME[".json"])
            try:
                payload = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 4096)).decode("utf-8"))
                ok, message = core.setup_login(fetcher.DATA, payload.get("login"), payload.get("password"))
            except Exception:
                ok, message = False, "Не удалось прочитать данные формы."
            if ok:
                state["needLogin"], state["error"] = False, None
                wake.set()
            return self.send(200, json.dumps({"ok": ok, "message": message}, ensure_ascii=False), MIME[".json"])
        if self.path == "/cgi-bin/logout":   # тот же адрес и те же шаги, что на роутере
            if DEMO:
                return self.send(200, json.dumps({"ok": False, "message": "Это демо: выход здесь не работает."}, ensure_ascii=False), MIME[".json"])
            try:
                payload = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 1024)).decode("utf-8"))
                action = payload.get("action")
                if action == "begin":
                    return self.send(200, json.dumps({"ok": True, "token": core.begin_logout(fetcher.DATA)}), MIME[".json"])
                if action == "confirm":
                    ok, message = core.confirm_logout(fetcher.DATA, str(payload.get("token") or ""))
                elif action == "restore":
                    ok, message = core.restore_logout(fetcher.DATA)
                    if ok:
                        state["needLogin"], state["error"] = False, None
                        wake.set()
                else:
                    ok, message = False, "Неизвестное действие."
                if ok and action == "confirm":
                    state["needLogin"], state["error"] = True, "Вы вышли из аккаунта."
                    core.rebuild(fetcher.DATA, fetcher.OUT, config_path=ROOT / "config.json", version_path=ROOT / "VERSION")
            except Exception:
                ok, message = False, "Не удалось выполнить запрос."
            return self.send(200, json.dumps({"ok": ok, "message": message}, ensure_ascii=False), MIME[".json"])
        if self.path == "/cgi-bin/refresh":   # тот же адрес, что и на роутере
            if time.time() - state["lastTry"] >= MIN_MANUAL_GAP and not state["needLogin"]:
                wake.set()
            return self.send(200, json.dumps({"ok": True}), MIME[".json"])
        self.send(404, "нет", "text/plain; charset=utf-8")

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path in ("/data.json", "/cgi-bin/data"):   # /cgi-bin/data - тот же адрес, что на роутере
            if self.locked():
                return
            params = parse_qs(query)
            directory = homework_dir()
            if params.get("homework") == ["1"]:
                code, body = core.homework_request(directory) if directory is not None else (404, {"ok": False})
                return self.send(code, json.dumps(body, ensure_ascii=False), MIME[".json"], {"Cache-Control": "no-store"})
            if params.get("class") == ["1"]:
                body = core.class_roster(directory) if directory is not None else {"members": []}
                return self.send(200, json.dumps(body, ensure_ascii=False), MIME[".json"], {"Cache-Control": "no-store"})
            preview = params.get("preview")
            if preview:
                import attachments
                code, content_type, body = attachments.preview(read_data(), preview[0])
                return self.send(code, body, content_type, {"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})
            body = read_data()
            if directory is not None:
                code, state = core.homework_request(directory)
                if code == 200:
                    body["homework"] = state
            return self.send(200, json.dumps(body, ensure_ascii=False), MIME[".json"])
        if path == "/offline.html":  # страница с данными внутри: можно сохранить и открыть без сети
            if self.locked():
                return
            return self.send(200, core.offline_page(WEB, read_data()), MIME[".html"],
                             {"Content-Disposition": 'attachment; filename="dnevnik-offline.html"'})
        if path == "/":
            path = "/index.html"
        f = (WEB / path.lstrip("/")).resolve()
        if WEB not in f.parents or not f.is_file():
            return self.send(404, "не найдено", "text/plain; charset=utf-8")
        self.send(200, f.read_bytes(), MIME.get(f.suffix, "application/octet-stream"))


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    if DEMO:
        print(f"ДЕМО-режим (выдуманные данные): http://localhost:{PORT}", flush=True)
    else:
        threading.Thread(target=worker, daemon=True).start()
        wake.set()  # сразу обновимся при запуске
    print(f"Дневник {VERSION} запущен: http://{lan_ip()}:{PORT}  (на этом Mac: http://localhost:{PORT})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
