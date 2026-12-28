"""Проверки встроенного просмотра на вымышленных вложениях."""
from pathlib import Path

from tests.test_attachments import office_file
from tests.test_marks_card import MarksUiBase, page_data


class ReaderUiTests(MarksUiBase):
    def open_file(self, kind, body):
        data = page_data()
        day = next(day for day in data["days"] if day["lessons"])
        day["lessons"][0]["files"] = [{"name": "План", "ext": kind, "size": len(body),
                                      "url": "https://files.dnevnik.ru/example"}]
        page = self.open(data=data, tab="plan")
        self.assertFalse(page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('reader-'))"))
        page.route("**/cgi-bin/data?preview=*", lambda route: route.fulfill(body=body, content_type="application/octet-stream"))
        page.get_by_text(f"План.{kind}", exact=True).click()
        panel = page.locator("#screen .document-preview")
        panel.locator(".reader-controls:not([hidden]), [role=status]:has-text('Не удалось')").first.wait_for(timeout=10000)
        self.assertTrue(panel.locator(".reader-controls").is_visible(), (panel.inner_text(), self.errors))
        self.assertEqual(panel.locator("iframe").get_attribute("sandbox"), "allow-scripts")
        return page, panel.frame_locator("iframe")

    def test_docx_opens_inside_the_diary_and_escapes_text(self):
        xml = """<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
            <w:p><w:r><w:rPr><w:b/><w:color w:val="336699"/></w:rPr><w:t>&lt;script&gt;План&lt;/script&gt;</w:t></w:r></w:p>
            <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Задание</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
            <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:left="720" w:top="720" w:right="720" w:bottom="720"/></w:sectPr>
            </w:body></w:document>"""
        page, frame = self.open_file("docx", office_file({
            "_rels/.rels": """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
                  Target="word/document.xml"/></Relationships>""",
            "[Content_Types].xml": """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
                </Types>""",
            "word/document.xml": xml,
        }))
        text = frame.locator("section.docx p span").first
        self.assertEqual(text.text_content(), "<script>План</script>")
        self.assertEqual(text.evaluate("el => getComputedStyle(el).color"), "rgb(51, 102, 153)")
        self.assertEqual(frame.locator("td").inner_text().strip(), "Задание")
        self.assertEqual(frame.locator("section.docx script").count(), 0)
        self.assertEqual(frame.locator("head meta[http-equiv]").count(), 1)
        self.assertLessEqual(frame.locator("section.docx").bounding_box()["width"], 375)
        page.locator("[data-scr-back]").click()
        page.wait_for_selector("#screen .document-preview", state="hidden")
        self.assertEqual(self.errors, [])

    def test_pdf_renders_two_pages_and_zoom_without_browser_plugin(self):
        source = self.browser.new_page()
        source.set_content('<style>body{margin:0}div{background:#ee2200;height:150px;break-after:page}</style><div></div>2')
        raw = source.pdf(print_background=True)
        source.close()
        page, frame = self.open_file("pdf", raw)
        canvas = frame.locator("canvas")
        self.assertEqual(canvas.evaluate("c => [...c.getContext('2d').getImageData(20,20,1,1).data].slice(0,3)"), [238, 34, 0])
        width = canvas.bounding_box()["width"]
        page.get_by_role("button", name="Увеличить").click()
        page.get_by_text("125%", exact=True).wait_for()
        self.assertGreater(canvas.bounding_box()["width"], width)
        page.get_by_role("button", name="Следующая страница").click()
        frame.locator('canvas[aria-label="Страница 2"]').wait_for()
        self.assertTrue(page.get_by_role("button", name="Следующая страница").is_disabled())
        self.assertEqual(self.errors, [])

    def test_pptx_background_picture_and_order(self):
        ns = "http://schemas.openxmlformats.org"
        attrs = f'xmlns:p="{ns}/presentationml/2006/main" xmlns:a="{ns}/drawingml/2006/main" xmlns:r="{ns}/officeDocument/2006/relationships"'
        def rels(*targets):
            entries = "".join(f'<Relationship Id="rId{i}" Type="{ns}/officeDocument/2006/relationships/{kind}" Target="{path}"/>'
                              for i, (kind, path) in enumerate(targets, 1))
            return f'<Relationships xmlns="{ns}/package/2006/relationships">{entries}</Relationships>'
        def slide(color):
            return f"""<p:sld {attrs}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="{color}"/></a:solidFill></p:bgPr></p:bg>
              <p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
              <p:pic><p:nvPicPr><p:cNvPr id="2" name="Icon"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
              <p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
              <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2000000" cy="2000000"/></a:xfrm>
              <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld></p:sld>"""
        raw = office_file({
            "[Content_Types].xml": f'<Types xmlns="{ns}/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>',
            "ppt/presentation.xml": f"""<p:presentation {attrs}><p:sldIdLst><p:sldId id="256" r:id="rId2"/>
                <p:sldId id="257" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>""",
            "ppt/_rels/presentation.xml.rels": rels(("slide", "slides/slide1.xml"), ("slide", "slides/slide2.xml")),
            "ppt/slides/slide1.xml": slide("FF0000"), "ppt/slides/slide2.xml": slide("00FF00"),
            "ppt/slides/_rels/slide1.xml.rels": rels(("image", "../media/icon.png")),
            "ppt/slides/_rels/slide2.xml.rels": rels(("image", "../media/icon.png")),
            "ppt/media/icon.png": (Path(__file__).resolve().parents[1] / "web/icon.png").read_bytes(),
        })
        page, frame = self.open_file("pptx", raw)
        frame.locator("#sheet img").first.wait_for(timeout=5000)
        colors = "el => [...el.querySelectorAll('*')].map(e => getComputedStyle(e).backgroundColor)"
        self.assertIn("rgb(0, 255, 0)", frame.locator("#sheet").evaluate(colors))
        page.get_by_role("button", name="Следующий слайд").click()
        page.get_by_text("2 / 2", exact=True).wait_for()
        self.assertIn("rgb(255, 0, 0)", frame.locator("#sheet").evaluate(colors))
        self.assertEqual(self.errors, [])
