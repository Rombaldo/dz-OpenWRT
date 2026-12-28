"""Переносимый помощник не доверяет неизвестному ключу и не упаковывает данные семьи."""

import base64
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_login_package
import login_portable


def code_for(profile):
    return base64.urlsafe_b64encode(json.dumps(profile).encode()).decode().rstrip("=")


class PortableLoginTests(unittest.TestCase):
    def setUp(self):
        self.profile = {"version": 1, "host": "192.0.2.1", "keys": ["ssh-ed25519 " + "A" * 44]}

    def test_connection_code_pins_public_key(self):
        host, lines = login_portable.parse_router_code(code_for(self.profile))
        self.assertEqual(host, "192.0.2.1")
        self.assertEqual(lines, "192.0.2.1 ssh-ed25519 " + "A" * 44 + "\n")

    def test_does_not_allow_code_to_add_options_or_hosts(self):
        for profile in ([], {**self.profile, "host": "192.0.2.1 -o IgnoreUnknown"},
                        {**self.profile, "keys": ["ssh-ed25519 AAAA\n* ssh-rsa AAAA"]},
                        {**self.profile, "keys": []}):
            with self.subTest(profile=profile), self.assertRaises(ValueError):
                login_portable.parse_router_code(code_for(profile))

    def test_login_uses_only_the_pinned_temporary_file(self):
        def fake_login(args):
            self.assertIn("--temporary", args)
            self.assertIn("--ssh-arg=StrictHostKeyChecking=yes", args)
            self.assertIn("--ssh-arg=GlobalKnownHostsFile=none", args)
            option = next(arg for arg in args if arg.startswith("--ssh-arg=UserKnownHostsFile="))
            known = Path(option.split('=', 2)[2].strip('"'))
            self.assertTrue(known.is_file())
            self.known_path = known
            return 0
        with patch("builtins.input", return_value=code_for(self.profile)),              patch.object(login_portable.login_computer, "main", side_effect=fake_login):
            self.assertEqual(login_portable.main(), 0)
        self.assertFalse(self.known_path.exists())

    def test_archive_has_only_program_files_and_can_launch_after_unpacking(self):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            archive = folder / "helper.zip"
            build_login_package.build(archive)
            with zipfile.ZipFile(archive) as package:
                self.assertEqual(set(package.namelist()), set(build_login_package.FILES))
                self.assertEqual(len(package.namelist()), 9)
                self.assertIsNone(package.testzip())
                self.assertEqual((package.getinfo("start-macos.command").external_attr >> 16) & 0o777, 0o755)
                package.extractall(folder / "extracted")
            result = subprocess.run([sys.executable, "tools/login_portable.py"], input="bad-code\n",
                                    cwd=folder / "extracted", capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 2, result.stderr)
            self.assertIn("Код не подошёл", result.stdout)
