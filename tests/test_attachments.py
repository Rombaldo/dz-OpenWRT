import io
import unittest
import zipfile
from unittest.mock import patch
from urllib.request import Request

import attachments


def office_file(parts):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in parts.items():
            archive.writestr(name, content)
    return buffer.getvalue()


class AttachmentTests(unittest.TestCase):
    KEY = "2026-12-27|0|0"

    def page(self, kind, url="https://files.dnevnik.ru/example", size=100):
        return {"days": [{"date": "2026-12-27", "lessons": [{"files": [{"ext": kind, "url": url, "size": size}]}]}]}

    def test_docx_returns_original_archive_with_styles(self):
        xml = """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
            <w:p><w:r><w:t>Задание</w:t></w:r></w:p>
            <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Срок</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
            </w:body></w:document>"""
        raw = office_file({"word/document.xml": xml, "word/styles.xml": "<extra/>"})
        with patch.object(attachments, "download", return_value=raw):
            code, mime, body = attachments.preview(self.page("docx"), self.KEY)
        self.assertEqual(code, 200)
        self.assertEqual(mime, attachments.OFFICE_TYPES["docx"])
        self.assertEqual(body, raw)

    def test_pptx_keeps_slides_relationships_and_media(self):
        raw = office_file({
            "ppt/presentation.xml": "<presentation/>",
            "ppt/_rels/presentation.xml.rels": "<relationships/>",
            "ppt/slides/slide1.xml": "<slide/>",
            "ppt/media/image1.jpg": "ignored",
        })
        with patch.object(attachments, "download", return_value=raw):
            self.assertEqual(attachments.preview(self.page("pptx"), self.KEY),
                             (200, attachments.OFFICE_TYPES["pptx"], raw))

    def test_office_limits_cover_media_and_relationships(self):
        raw = office_file({"word/document.xml": "<w/>", "word/media/a.png": bytes(4096)})
        with patch.object(attachments, "MAX_EXPANDED", 2048), patch.object(attachments, "download", return_value=raw):
            self.assertEqual(attachments.preview(self.page("docx"), self.KEY)[0], 413)
        for part in ["../bad.xml", "word/_rels/document.xml.rels"]:
            raw = office_file({"word/document.xml": "<w/>", part: "<!DOCTYPE a><a/>".encode("utf-16")})
            with self.assertRaises(ValueError):
                attachments.check_office(raw, "docx")

    def test_office_preview_rejects_doctype(self):
        raw = office_file({"word/document.xml": "<!DOCTYPE a><a/>"})
        with self.assertRaises(ValueError):
            attachments.check_office(raw, "docx")

    def test_proxy_only_opens_known_attachments_and_rejects_external_redirects(self):
        with patch.object(attachments, "download") as download:
            self.assertEqual(attachments.preview(self.page("pdf"), "2026-12-27|-1|0")[0], 400)
            self.assertEqual(attachments.preview(self.page("pdf", "https://example.net/private"), self.KEY)[0], 404)
            self.assertEqual(attachments.preview(self.page("pdf", size=attachments.MAX_FILE + 1), self.KEY)[0], 413)
            download.assert_not_called()
        with self.assertRaises(ValueError):
            attachments.AttachmentRedirect().redirect_request(
                Request("https://files.dnevnik.ru/example"), None, 302, "", {}, "http://127.0.0.1/")

    def test_proxy_never_serves_html_as_pdf(self):
        with patch.object(attachments, "download", return_value=b"<html>"):
            self.assertEqual(attachments.preview(self.page("pdf"), self.KEY)[0], 502)
        raw = b"%PDF-1.7\n"
        with patch.object(attachments, "download", return_value=raw):
            self.assertEqual(attachments.preview(self.page("pdf"), self.KEY), (200, "application/pdf", raw))
