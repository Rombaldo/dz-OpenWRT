"""Rebuild local browser assets from verified npm tarballs in the supplied directory.

Download each https://registry.npmjs.org/<package>/-/<basename>-<version>.tgz
as <basename>.tgz. No package install, build hooks or network at runtime.
"""
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

PACKAGES = {
    "@aiden0z/pptx-renderer": ("1.4.0", "GUQbdJCYjTfXkJWtSgo5pIYXZYQjOQLlnjfRYE5ycpWgPa8rIK711wQa0kAl71H++vYnFYUp9fjQkKB8K/6ShA=="),
    "jszip": ("3.10.2", "3l+rb15IOWtUhU0H5MFqES/T6Kh7abYwjosBey/vD6hDt8zoEffkSC5Ws5SGtgVw3gBx2NEbhTeSW1+kWkpyTQ=="),
    "docx-preview": ("0.4.1", "Dv4g+LeE0swHpPvNC0lAT0YsR5Zq5pAxw7d3vHQ8EChBLgIrqqe9VPL5nVt2HBJap8bEZbXUI0TJob7kBeNU9w=="),
    "pdfjs-dist": ("6.5.438", "vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=="),
}
WEB = Path(__file__).resolve().parents[1] / "web"


def package(directory, name):
    raw = (directory / (name.split("/")[-1] + ".tgz")).read_bytes()
    if hashlib.sha512(raw).digest() != base64.b64decode(PACKAGES[name][1]):
        raise ValueError(f"Bad checksum for {name}")
    with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
        return {entry.name[8:]: archive.extractfile(entry).read() for entry in archive if entry.isfile()}


def pack(kind, **parts):
    raw = json.dumps(parts, ensure_ascii=False, separators=(",", ":")).encode()
    (WEB / f"reader-{kind}.bin").write_bytes(gzip.compress(raw, mtime=0))


def main(directory):
    ppt, jszip, doc, pdf = (package(directory, name) for name in PACKAGES)
    pack("pptx", main=ppt["dist/aiden0z-pptx-renderer.browser.es.js"].decode())
    pack("docx", zip=jszip["dist/jszip.min.js"].decode(), main=doc["dist/docx-preview.min.js"].decode())
    pack("pdf", main=pdf["legacy/build/pdf.min.mjs"].decode(), worker=pdf["legacy/build/pdf.worker.min.mjs"].decode(),
         resources={name.split("/")[-1]: base64.b64encode(value).decode() for name, value in sorted(pdf.items())
                    if name.startswith(("standard_fonts/", "wasm/")) and name.endswith((".ttf", ".pfb", ".wasm"))
                    and "quickjs" not in name})
    licenses = [f"{name} {version} https://www.npmjs.com/package/{name}/v/{version}" for name, (version, _) in PACKAGES.items()]
    for files in (ppt, jszip, doc, pdf):
        for name, value in sorted(files.items()):
            if (name.startswith(("LICENSE", "THIRD_PARTY", "licenses/", "standard_fonts/LICENSE", "wasm/LICENSE"))
                    and "QUICKJS" not in name):
                licenses.append(name + "\n" + "\n".join(line.rstrip() for line in value.decode().splitlines()).strip())
    (WEB / "reader-licenses.txt").write_text("\n\n".join(licenses) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
