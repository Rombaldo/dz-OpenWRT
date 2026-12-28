#!/usr/bin/env python3
"""Перенести видимые поздравления из «Общение → События» на свой роутер."""
import argparse
import json
import re
import subprocess
import sys
from xml.etree import ElementTree


PACKAGE = "ru.dnevnik.app"
BIRTHDAY = re.compile(r"(.+?)\s+празднует\s+сегодня\s+день\s+рождения[!.]?", re.IGNORECASE)
REMOTE_IMPORT = """cd /root/dnevnik && python3 -c '
import json, sys, core
try:
    count = core.import_class_birthdays("data", json.loads(sys.stdin.buffer.read(8192)))
except ValueError as exc:
    sys.exit(str(exc))
if not count:
    sys.exit("Совпадений со списком текущего класса нет.")
print(f"Подтверждено карточек: {count}.")
'"""


def visible_birthdays(dump):
    start, end = dump.find(b"<?xml"), dump.find(b"</hierarchy>")
    if start < 0 or end < start:
        raise ValueError("Экран Samsung не считывается. Проверьте, что он разблокирован.")
    root = ElementTree.fromstring(dump[start:end + len(b"</hierarchy>")])
    nodes = root.findall(".//node")
    if not any(n.get("resource-id") == f"{PACKAGE}:id/CommunicationTabs.Events" for n in nodes):
        raise ValueError("На Samsung откройте «Дневник.ру → Общение → События».")
    names = []
    for node in nodes:
        if node.get("package") != PACKAGE:
            continue
        texts = [" ".join(child.get("text", "").split()) for child in node.findall("node")]
        if not any(text.rstrip("!.").casefold() == "день рождения" for text in texts):
            continue
        for text in texts:
            match = BIRTHDAY.fullmatch(text)
            if match:
                names.append(match[1])
    return list(dict.fromkeys(names))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--router", required=True, help="имя из настроек SSH или root@адрес")
    parser.add_argument("--device", help="серийный номер, если к ADB подключено несколько устройств")
    args = parser.parse_args()
    if not re.fullmatch(r"(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9.:-]*", args.router):
        parser.error("Укажите имя из настроек SSH или root@адрес.")
    adb = ["adb"] + (["-s", args.device] if args.device else [])
    try:
        day = subprocess.check_output(adb + ["shell", "date", "+%F"], timeout=8).decode("ascii").strip()
        names = visible_birthdays(subprocess.check_output(
            adb + ["exec-out", "uiautomator", "dump", "/dev/tty"], timeout=20))
    except (OSError, ValueError, ElementTree.ParseError, subprocess.SubprocessError) as exc:
        message = str(exc) if isinstance(exc, ValueError) else "Не удалось прочитать экран через ADB."
        sys.exit(message)
    if not names:
        sys.exit("На открытом экране нет видимых поздравлений на сегодня.")
    capture = json.dumps({"day": day, "names": names}, ensure_ascii=False).encode("utf-8")
    try:
        subprocess.run(["ssh", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8",
                        args.router, REMOTE_IMPORT], input=capture, check=True, timeout=25)
    except (OSError, subprocess.SubprocessError):
        sys.exit("Импорт на роутер не завершён.")


if __name__ == "__main__":
    main()
