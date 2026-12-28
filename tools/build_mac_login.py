#!/usr/bin/env python3
"""Собирает локальный ярлык для LuCI без Xcode и без доступа к аккаунту."""

import argparse
import ipaddress
import plistlib
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUNDLE_ID = "org.moydnevnik.login"
SCHEME = "dnevnik-router-login"
DISPLAY_NAME = "Вход в Мой дневник"
LSREGISTER = Path("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister")


def build(router, output, register):
    key, known = ROOT / "data/router_key", ROOT / "data/known_hosts"
    if not key.is_file() or not known.is_file():
        raise ValueError("Сначала настройте SSH-ключ и доверенный ключ своего роутера.")
    host = str(ipaddress.IPv4Address(router))
    if subprocess.run(["ssh-keygen", "-F", host, "-f", str(known)], stdout=subprocess.DEVNULL,
                      stderr=subprocess.DEVNULL).returncode:
        raise ValueError("Адрес роутера отсутствует в списке доверенных ключей.")
    python = ROOT / ".venv/bin/python"
    if not python.is_file():
        raise ValueError("Сначала подготовьте окружение помощника для входа.")
    if output.exists():
        raise ValueError("Выберите новую папку для сборки. Ярлык с таким именем уже существует.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent, prefix=".dnevnik-login-") as work:
        app = Path(work) / output.name
        contents = app / "Contents"
        resources = contents / "Resources"
        executable = contents / "MacOS" / "DnevnikLogin"
        resources.mkdir(parents=True)
        executable.parent.mkdir()
        (contents / "Info.plist").write_bytes(plistlib.dumps({
            "CFBundleIdentifier": BUNDLE_ID, "CFBundleName": DISPLAY_NAME,
            "CFBundleDisplayName": DISPLAY_NAME, "CFBundleExecutable": executable.name,
            "CFBundlePackageType": "APPL", "CFBundleShortVersionString": "1.0", "CFBundleVersion": "1",
            "CFBundleURLTypes": [{"CFBundleURLName": BUNDLE_ID, "CFBundleTypeRole": "Viewer",
                                  "CFBundleURLSchemes": [SCHEME]}],
        }))
        cmd = [str(python), str(ROOT / "tools/login_computer.py"), "--router", host, "--identity", str(key),
               "--ssh-arg=-o", "--ssh-arg=StrictHostKeyChecking=yes", "--ssh-arg=-o",
               "--ssh-arg=UserKnownHostsFile=data/known_hosts", "--ssh-arg=-o", "--ssh-arg=IdentitiesOnly=yes", "--forget"]
        runner = resources / "Login.command"
        runner.write_text("#!/bin/sh\ncd " + shlex.quote(str(ROOT)) + " || exit 1\nexec " + shlex.join(cmd) + "\n")
        runner.chmod(0o700)
        subprocess.run(["swiftc", "-module-cache-path", str(Path(work) / "swift-cache"),
                        str(ROOT / "tools/mac_login/Main.swift"), "-o", str(executable)], check=True)
        subprocess.run(["codesign", "--force", "--sign", "-", str(app)], check=True)
        app.rename(output)
    if register:
        subprocess.run([str(LSREGISTER), "-f", str(output)], check=True)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--router", required=True, help="IPv4-адрес роутера, уже известного SSH-помощнику")
    parser.add_argument("--output", type=Path, default=ROOT / "data/apps/Вход в Мой дневник.app")
    parser.add_argument("--register", action="store_true", help="зарегистрировать кнопку запуска на этом Mac")
    args = parser.parse_args()
    if sys.platform != "darwin":
        parser.error("Для сборки нужен macOS.")
    try:
        print(build(args.router, args.output.expanduser().resolve(), args.register))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
