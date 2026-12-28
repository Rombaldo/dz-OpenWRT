"""Точка входа помощника с GitHub. Адрес и публичные SSH-ключи задаёт код из LuCI."""

import base64
import ipaddress
import json
import re
import tempfile
from pathlib import Path

import login_computer

KEY_FORMATS = {"ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521"}


def parse_router_code(code):
    code = code.strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{20,8192}", code):
        raise ValueError
    profile = json.loads(base64.b64decode(code + "=" * (-len(code) % 4), altchars=b"-_", validate=True))
    if not isinstance(profile, dict) or profile.get("version") != 1 or not isinstance(profile.get("host"), str):
        raise ValueError
    host = str(ipaddress.IPv4Address(profile["host"]))
    keys = profile.get("keys")
    if not isinstance(keys, list) or not 1 <= len(keys) <= 6:
        raise ValueError
    lines = []
    for key in keys:
        if not isinstance(key, str):
            raise ValueError
        parts = key.split(" ")
        if len(parts) != 2 or parts[0] not in KEY_FORMATS or not re.fullmatch(r"[A-Za-z0-9+/]{20,2048}={0,2}", parts[1]):
            raise ValueError
        lines.append(f"{host} {key}\n")
    return host, "".join(lines)


def main():
    print("Скопируйте код подключения из раздела «Вход в Дневник.ру» в вашей LuCI.")
    try:
        host, lines = parse_router_code(input("Код подключения: "))
    except (EOFError, ValueError):
        print("Код не подошёл. Скопируйте его целиком из LuCI.")
        return 2
    with tempfile.TemporaryDirectory(prefix="my-dnevnik-router-") as work:
        known = Path(work) / "known_hosts"
        known.write_text(lines, encoding="ascii")
        known.chmod(0o600)
        return login_computer.main([
            "--router", host, "--temporary", "--ssh-arg=-F", "--ssh-arg=none",
            "--ssh-arg=-o", "--ssh-arg=StrictHostKeyChecking=yes",
            "--ssh-arg=-o", "--ssh-arg=GlobalKnownHostsFile=none",
            "--ssh-arg=-o", f'--ssh-arg=UserKnownHostsFile="{known.as_posix()}"',
            "--ssh-arg=-o", "--ssh-arg=UpdateHostKeys=no",
        ])


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        raise SystemExit(130)
