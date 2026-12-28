"""Рейтинг и экраны по образцу приложения Дневник.ру: лента оценок на главной, «Оценки», «Ваш рейтинг», списки, окно предмета, карточка оценки, страница урока."""
import unittest

from tests.test_marks_card import MarksUiBase, page_data


class RatingUiTests(MarksUiBase):
    def screen(self, page):
        return page.inner_text("#screen")

    def show_important_rating(self, page):
        page.evaluate("""() => {
            const settings = JSON.parse(localStorage.settings || "{}");
            localStorage.settings = JSON.stringify({ ...settings, showImportantRating: true });
        }""")
        page.reload()
        page.locator('nav.tabs button[data-tab="hw"]').click()

    def test_wide_important_fills_the_window_and_hides_rating_by_default(self):
        page = self.open(data=page_data(), tab="hw")
        page.set_viewport_size({"width": 1440, "height": 900})
        page.locator('nav.tabs [data-tab="hw"]').click()
        main = page.locator("#main")
        self.assertGreater(main.bounding_box()["width"], 1400)
        self.assertEqual(main.locator(".important-hero").count(), 0)
        self.assertIn("Дневник Roboto", main.evaluate("el => getComputedStyle(el).fontFamily"))
        strip = main.locator(".important-marks .rstrip")
        self.assertEqual(strip.evaluate("el => new Set([...el.children].map(card => card.offsetTop)).size"), 1)
        page.get_by_role("button", name="Следующие оценки").click()
        page.wait_for_function("document.querySelector('.important-marks .rstrip').scrollLeft > 0")
        self.assertEqual(self.errors, [])

    def test_home_has_a_strip_of_latest_marks_with_short_labels(self):
        data = page_data()
        page = self.open(data=data, tab="hw")
        page.locator('nav.tabs [data-tab="hw"]').click()
        self.assertEqual(page.inner_text("#main h2.strip-h"), "Последние оценки")
        tiles = page.query_selector_all(".rstrip .rtile2")
        self.assertGreaterEqual(len(tiles), 5)
        first = tiles[0].inner_text()
        self.assertIsNotNone(tiles[0].query_selector(".mark .recent-subject-icon .original-subject"))
        self.assertAlmostEqual(tiles[0].bounding_box()["width"], tiles[0].query_selector(".mark").bounding_box()["width"], delta=0.5)
        self.assertRegex(first.replace("\n", " ").upper(), r"(ОТВ|С/Р|П/Р).*ЗА \d+")          # «ОТВ, за 13 нояб.»
        tiles[0].click()
        page.wait_for_selector("#modal .markmodal")
        page.close()
        self.assertEqual(self.errors, [])

    def test_my_class_opens_inside_the_diary_and_shows_available_ages(self):
        data = page_data()
        data["student"]["classGroupId"] = "12345"
        page = self.open(data=data, tab="hw")
        page.locator('nav.tabs [data-tab="hw"]').click()
        page.route("**/cgi-bin/data?class=1", lambda route: route.fulfill(json={"members": [
            {"name": "Ученик <тест>", "age": 13}, {"name": "Ученица"},
        ]}))
        url = page.url
        page.get_by_role("button", name="Мой класс").click()
        roster = page.locator("#screen .class-roster")
        roster.wait_for()
        self.assertEqual(roster.locator("b").all_inner_texts(), ["Ученик <тест>", "Ученица"])
        self.assertEqual(roster.locator("small").all_inner_texts(), ["13 лет"])
        self.assertEqual(page.url, url)
        page.locator("#screen [data-scr-back]").click()
        roster.wait_for(state="hidden")
        self.assertEqual(self.errors, [])

    def test_important_uses_the_class_preview_and_distinct_animal_icons(self):
        data = page_data()
        data["rating"]["classPreview"] = [
            [0, 0, "4,20", "", 4, 0, 22],
            [0, 0, "4,10", "", 5, 1, 0],
            [0, 0, "", "", 0, 0, 7],
        ]
        page = self.open(data=data, tab="hw")
        page.emulate_media(reduced_motion="reduce")
        self.show_important_rating(page)
        places = page.locator(".important-rank-row .important-place")
        self.assertEqual(places.all_inner_texts(), ["4", "5", ""])
        self.assertEqual(places.last.locator(".native-lock").count(), 1)
        animals = page.locator(".important-rating [data-animal]")
        self.assertEqual(animals.evaluate_all("nodes => nodes.map(n => n.dataset.animal)"), ["22", "7"])
        self.assertNotEqual(animals.first.evaluate("n => getComputedStyle(n).backgroundPosition"),
                            animals.last.evaluate("n => getComputedStyle(n).backgroundPosition"))
        self.assertEqual(self.errors, [])

    def test_saved_personal_places_are_shown_with_date_when_current_places_are_closed(self):
        data = page_data()
        data["rating"] = {"period": "2 триместр", "classPreview": [
            [0, 0, "", "", 0, 0, 22], [0, 0, "", "", 0, 1, 0], [0, 0, "", "", 0, 0, 7],
        ], "history": [{"d": "2026-12-14", "c": 21, "p": 34}]}
        data["ratingCheck"] = {"checkedAt": "2026-12-27T00:05:00+00:00", "result": "unavailable"}
        page = self.open(data=data, tab="hw")
        page.emulate_media(reduced_motion="reduce")
        self.show_important_rating(page)
        self.assertEqual(page.locator(".important-rank-row.current .important-place").inner_text(), "21")
        self.assertIn("В параллели 34", page.locator(".rating-saved-summary").inner_text())
        self.assertIn("14 декабря", page.locator(".rating-saved-summary").inner_text())
        self.assertEqual(page.locator(".important-rank-row:not(.current) .important-place").all_inner_texts(), ["—", "—"])
        note = page.locator(".important-rating .rating-check")
        self.assertIn("Свежих мест нет", note.inner_text())
        self.assertEqual(note.locator("time").get_attribute("datetime"), data["ratingCheck"]["checkedAt"])
        self.assertTrue(note.evaluate("""node => {
            const style = getComputedStyle(node);
            return node.clientHeight <= Math.ceil(parseFloat(style.lineHeight) + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
        }"""))
        page.get_by_role("button", name="Ваш рейтинг").click()
        self.assertEqual(page.locator("#screen .plq .dia").all_inner_texts(), ["21", "34"])
        self.assertIn("14 декабря", page.locator("#screen .plq").first.inner_text())
        self.assertEqual(self.errors, [])

    def test_rating_settings_control_the_important_card_and_saved_places_separately(self):
        data = page_data()
        data["rating"]["parallel"] = None
        data["rating"]["history"] = [{"d": "2026-12-14", "p": 34}]
        data["ratingCheck"] = {"checkedAt": "2026-12-27T00:05:00+00:00", "result": "available"}
        page = self.open(data=data, tab="hw")
        tabs = page.locator("nav.tabs")
        tabs.locator('[data-tab="hw"]').click()
        self.assertEqual(page.locator(".important-rating").count(), 0)
        self.show_important_rating(page)
        self.assertIn("В параллели 34", page.locator(".rating-saved-summary").inner_text())
        self.assertEqual(page.locator(".rating-check").count(), 0)
        page.get_by_role("button", name="Ваш рейтинг").click()
        self.assertEqual(page.locator("#screen .rating-check").count(), 0)
        page.locator("[data-scr-back]").click()

        tabs.locator('[data-tab="profile"]').click()
        page.locator("[data-profile-settings]").click()
        page.get_by_role("switch", name="Показывать рейтинг во «Важном»").click()
        page.locator("[data-settings-close]").click()
        tabs.locator('[data-tab="hw"]').click()
        self.assertEqual(page.locator(".important-rating, .rating-check").count(), 0)
        tabs.locator('[data-tab="marks"]').click()
        self.assertIn("34", page.locator(".plq").last.inner_text())

        tabs.locator('[data-tab="profile"]').click()
        page.locator("[data-profile-settings]").click()
        page.get_by_role("switch", name="Показывать последнее доступное место").click()
        page.locator("[data-settings-close]").click()
        tabs.locator('[data-tab="marks"]').click()
        self.assertEqual(page.locator(".plq .dia").first.inner_text(), str(data["rating"]["class"]["place"]))
        self.assertNotIn("34", page.locator(".plq .dia").all_inner_texts())
        page.reload()
        page.wait_for_function("JSON.parse(localStorage.settings).showSavedRating === false")
        tabs.locator('[data-tab="hw"]').click()
        self.assertEqual(page.locator(".important-rating, .rating-check").count(), 0)
        self.assertEqual(self.errors, [])

    def test_failed_rating_check_displays_saved_numbers_only_as_history(self):
        data = page_data()
        data["rating"]["stale"] = True
        data["rating"]["history"] = [{"d": "2026-12-14", "c": 21}]
        data["ratingCheck"] = {"checkedAt": "2026-12-27T00:05:00+00:00", "result": "error"}
        page = self.open(data=data, tab="hw")
        self.show_important_rating(page)
        self.assertIn("Рейтинг не обновился", page.locator(".important-rating .rating-check").inner_text())
        self.assertEqual(page.locator(".important-place").count(), 0)
        self.assertIn("В классе 21", page.locator(".rating-saved-summary").inner_text())
        self.assertIn("14 декабря", page.locator(".rating-saved-summary").inner_text())
        self.assertEqual(self.errors, [])

    def test_marks_tab_shows_plaques_cards_hint_tile_and_streak(self):
        page = self.open()
        self.assertEqual([x.strip().split()[0] for x in page.eval_on_selector_all(".plq", "e => e.map(x => x.innerText)")], [str(page_data()["rating"]["class"]["place"]), "35"])
        text = page.inner_text("#main")
        self.assertIn("Литература", text)
        lit = page.query_selector("xpath=//div[contains(@class,'scard')][.//div[@class='sc-name' and text()='Литература']]")
        self.assertIn("можно повысить", lit.inner_text().lower())                      # плитка с подсказкой сайта
        self.assertIn("рейтинг", lit.inner_text())                                     # значки мест по предмету
        self.assertTrue(page.query_selector(".scard.mid"))                              # цвет карточки от сайта: оранжевая у «Рус. языка»
        data = page_data()
        data["days"][-3]["lessons"][0]["marks"] += [{"value": "5", "work": "Ответ", "created": "2099-01-01T12:00:00", "id": "x1"}] * 3
        page.close()
        page = self.open(data)
        self.assertTrue(page.query_selector(".streak em"))                              # серия пятёрок: «подряд!»
        self.assertEqual(page.inner_text(".streak em"), "подряд!")
        page.close()

    def test_rating_screen_lists_open_and_go_back(self):
        page = self.open()
        page.click(".plq")
        page.wait_for_selector("#screen.scr-rating")
        text = self.screen(page)
        for need in ("Ваш рейтинг", "Рейтинг общий", "Место в классе", "Место в параллели", "Рейтинг по предметам", "(1 триместр)"):
            self.assertIn(need, text)
        subjects = page.eval_on_selector_all("#screen .srow .sn", "e => e.map(x => x.textContent)")
        self.assertEqual(subjects[:2], ["Англ. язык", "Музыка"])                         # по месту в параллели
        self.assertTrue(page.query_selector("#screen .crown"))                          # у первого места корона
        page.click('#screen [data-open-board=""][data-bmode="class"]')
        page.wait_for_selector("#screen.scr-board")
        self.assertIn("Персональный рейтинг", self.screen(page))
        rows_class = len(page.query_selector_all("#screen .brow"))
        self.assertEqual(rows_class, 34)                                                # только свой класс
        self.assertIn("Показать все", self.screen(page))
        page.click("#screen [data-bmode-toggle]")
        self.assertEqual(len(page.query_selector_all("#screen .brow")), 68)             # вся параллель
        self.assertEqual(len(page.query_selector_all("#screen .brow.me")), 1)           # своя строка одна
        page.click("#screen [data-scr-back]")
        page.wait_for_selector("#screen.scr-rating")
        page.go_back()                                                                  # кнопка «назад» телефона закрывает экран
        page.wait_for_function("document.getElementById('screen').innerHTML === ''")
        self.assertFalse(page.evaluate("document.body.classList.contains('has-screen')"))
        page.close()
        self.assertEqual(self.errors, [])

    def test_bars_form_a_staircase_whatever_sits_on_the_right(self):
        """Чем выше балл, тем длиннее полоска, и порядок не ломают значки «место в классе» и изменения справа (на любой ширине)."""
        js = """() => [...document.querySelectorAll('#screen .b-list .brow')].map(r => {
            const b = r.querySelector('.bar2').getBoundingClientRect(), row = r.getBoundingClientRect();
            const line = r.querySelector('.bline'), last = line.lastElementChild.getBoundingClientRect(), rk = r.querySelector('.rk');
            const over = r.scrollWidth > r.clientWidth + 1 || last.right > line.getBoundingClientRect().right + 1 || (rk && last.right > rk.getBoundingClientRect().left + 1) || b.right > row.right + 1;
            return {w: Math.round(b.width), m: parseFloat(r.querySelector('.bm').textContent.replace(',', '.')), over};
        })"""
        for width, zoom in ((320, 1), (390, 1), (390, 1.25), (768, 1)):                   # 1,25: крупный шрифт в настройках (эффективная ширина всего 312)
            page = self.open()
            page.set_viewport_size({"width": width, "height": 900})
            page.evaluate(f"document.documentElement.style.zoom = '{zoom}'")
            page.click(".plq")
            page.wait_for_selector("#screen.scr-rating")
            page.click('#screen [data-open-board=""][data-bmode="all"]')
            page.wait_for_selector("#screen.scr-board")
            rows = page.evaluate(js)
            self.assertGreater(len(rows), 30)
            for a, b in zip(rows, rows[1:]):
                if a["m"] > b["m"]:
                    self.assertGreaterEqual(a["w"], b["w"], f"{width}px: {a} короче {b}")     # ёлочка: не короче, чем у того, у кого балл ниже
                elif a["m"] == b["m"]:
                    self.assertEqual(a["w"], b["w"], f"{width}px: равные баллы, разная длина")
            self.assertFalse(any(r["over"] for r in rows), f"{width}px x{zoom}: строка вылезает")
            if width >= 390 and zoom == 1:
                self.assertGreater(rows[0]["w"], rows[-1]["w"] + 20)                          # ступеньки видны глазом
            page.close()
        self.assertEqual(self.errors, [])

    def test_escape_closes_the_top_screen(self):
        page = self.open()
        page.click(".plq")
        page.wait_for_selector("#screen.scr-rating")
        page.keyboard.press("Escape")
        page.wait_for_function("document.getElementById('screen').innerHTML === ''")
        page.close()

    def test_subject_window_and_subject_rating(self):
        page = self.open()
        page.click("xpath=//div[contains(@class,'scard')][.//div[@class='sc-name' and text()='Рус. язык']]")
        page.wait_for_selector("#screen.scr-subject")
        text = self.screen(page)
        self.assertIn("В параллели", text)
        self.assertIn("повысить балл до четверки", text)                                 # подсказка сайта целиком
        self.assertIn("Поделиться", text)
        self.assertEqual(len(page.query_selector_all("#screen .brow")), 3)               # ученик и соседи
        self.assertIn("subj mid", page.get_attribute("#screen", "class"))                 # у «Рус. языка» сайт прислал Average: оранжевый
        page.click("#screen [data-open-board]")
        page.wait_for_selector("#screen.scr-board")
        self.assertIn("Рейтинг по предмету Рус. язык", self.screen(page))
        self.assertEqual(len(page.query_selector_all("#screen .brow")), 68)
        page.close()
        self.assertEqual(self.errors, [])

    def test_mark_card_like_the_app(self):
        page = self.open()
        page.click(".scard .chips [data-mark]")
        page.wait_for_selector("#modal .markmodal")
        text = page.inner_text("#modal")
        for need in ("Выставлено", "Ваша оценка", "Одноклассники", "12 учеников", "1 ученик", "Рейтинг", "Описание урока", "Все оценки по предмету"):
            self.assertIn(need, text)
        self.assertTrue(page.query_selector("#modal .mm-nav"))                          # листание между оценками предмета
        before = page.inner_text("#modal .mm-nav span")
        page.click('#modal [data-mark-nav="1"]')
        self.assertNotEqual(page.inner_text("#modal .mm-nav span"), before)
        page.click('#modal [data-mark-nav="-1"]')
        self.assertEqual(page.inner_text("#modal .mm-nav span"), before)
        page.click("#modal [data-open-subject]")                                        # «Все оценки по предмету»
        page.wait_for_selector("#screen.scr-subject")
        self.assertEqual(page.inner_html("#modal"), "")                                 # окно закрылось
        page.close()
        self.assertEqual(self.errors, [])

    def test_lesson_page_opens_from_the_mark_card_and_homework_check_works(self):
        page = self.open()
        page.click(".scard .chips [data-mark]")
        page.wait_for_selector("#modal .markmodal")
        page.click("#modal [data-open-lesson]")
        page.wait_for_selector("#screen.scr-lesson")
        text = self.screen(page)
        for need in ("УРОК", "Отметки"):
            self.assertIn(need, text)
        check = page.query_selector("#screen [data-lesson-done]")
        if check:                                                                       # у урока есть домашка
            check.click()
            page.wait_for_selector("#screen .ls-hw.done")
            self.assertTrue(page.evaluate("Object.keys(JSON.parse(localStorage.getItem('done') || '{}')).length") >= 1)
        page.close()
        self.assertEqual(self.errors, [])

    def test_rating_from_another_term_does_not_follow_the_current_grades(self):
        data = page_data()
        data["rating"]["period"] = " 2\u00a0триместр "
        page = self.open(data)
        self.assertIn("1 триместр", page.inner_text('[data-grade-picker="period"]'))
        self.assertFalse(page.query_selector("#main .plaques, #main .sbar"))
        page.click(".scard .chips [data-mark]")
        page.wait_for_selector("#modal .markmodal")
        self.assertFalse(page.query_selector("#modal .plq"))
        page.click("#modal [data-open-subject]")
        page.wait_for_selector("#screen.scr-subject")
        self.assertNotIn("В параллели", self.screen(page))
        self.assertTrue(page.query_selector("#screen .chips .mark"))
        page.close()
        self.assertEqual(self.errors, [])

    def test_rating_matches_the_number_and_kind_of_period(self):
        page = self.open(page_data())
        self.assertTrue(page.query_selector("#main .plaques"))
        for label, expected in [("1 триместр", True), ("1 четверть", False),
                                ("2-й триместр", False), ("", True)]:
            with self.subTest(label=label):
                self.assertEqual(page.evaluate("""label => {
                    data.rating.period = label;
                    const year = data.years[0];
                    return gradeRatingApplies(year, defaultGradeTerm(year));
                }""", label), expected)
        page.close()
        self.assertEqual(self.errors, [])

    def test_without_rating_everything_still_works(self):
        data = page_data()
        data.pop("rating"), data.pop("markInfo")
        page = self.open(data)
        self.assertFalse(page.query_selector(".plq"))                                   # нет подписки: плиток рейтинга нет
        self.assertTrue(page.query_selector(".scard"))                                  # карточки предметов есть
        self.assertFalse(page.query_selector(".scard .sbar"))
        page.click(".scard .chips [data-mark]")
        page.wait_for_selector("#modal .markmodal")
        text = page.inner_text("#modal")
        self.assertNotIn("Одноклассники", text)
        self.assertNotIn("Рейтинг", text)
        self.assertIn("Выставлено", text)                                               # дата выставления считается по дневнику
        page.click("#modal [data-open-subject]")
        page.wait_for_selector("#screen.scr-subject")
        self.assertNotIn("В параллели", self.screen(page))
        page.close()
        self.assertEqual(self.errors, [])

    def test_no_other_children_names_anywhere(self):
        page = self.open()
        page.click(".plq")
        page.wait_for_selector("#screen.scr-rating")
        page.click('#screen [data-open-board=""][data-bmode="all"]')
        page.wait_for_selector("#screen.scr-board")
        for foreign in ("Чужая", "Фамилия", "@"):
            self.assertNotIn(foreign, self.screen(page))
        page.close()

    def test_font_size_has_a_smaller_choice(self):
        page = self.open()
        page.click('nav.tabs button[data-tab="profile"]')
        page.click("[data-profile-settings]")
        labels = page.eval_on_selector_all('[data-set="scale"]', "e => e.map(x => x.textContent)")
        self.assertEqual(labels, ["Мини", "Мелко", "Обычно", "Крупно", "Очень"])
        page.click('[data-set="scale"][data-val="0.8"]')
        self.assertEqual(page.evaluate("document.documentElement.style.zoom"), "0.8")
        page.reload()
        page.wait_for_selector("nav.tabs")
        self.assertEqual(page.evaluate("document.documentElement.style.zoom"), "0.8")      # выбор запомнился
        page.close()

    def test_classes_view_best_subjects_and_history(self):
        page = self.open()
        self.assertIn("неделю назад", page.inner_text(".plaques"))                        # прежнее место под плиткой
        page.click(".plq")
        page.wait_for_selector("#screen.scr-rating")
        self.assertTrue(page.query_selector("#screen svg.spark polyline"))                 # график мест по дням
        self.assertIn("Ваши места по предметам", self.screen(page))
        self.assertEqual(len(page.query_selector_all("#screen .srow")), 7)                 # все предметы сразу, без «Открыть все»
        self.assertIsNone(page.query_selector("#screen [data-open-subjects]"))
        page.click('#screen [data-rview="cls"]')
        self.assertIn("Ваш класс 5А", self.screen(page))
        self.assertTrue(page.query_selector("#screen .cb.mine"))                          # свой класс выделен
        page.click("#screen .crow >> nth=1")
        page.wait_for_selector("#screen.scr-cls")
        text = self.screen(page)
        for need in ("Места классов", "Топ учеников 5А", "Ваш средний балл"):
            self.assertIn(need, text)
        page.close()
        self.assertEqual(self.errors, [])

    def test_mark_sheet_closes_with_phone_back_and_has_a_ring(self):
        page = self.open()
        page.click(".scard .chips [data-mark]")
        page.wait_for_selector("#modal .markmodal .donut circle")
        page.go_back()                                                                  # «назад» на телефоне закрывает карточку, а не уходит со страницы
        page.wait_for_function("document.querySelector('#modal').innerHTML.trim() === ''")
        self.assertIn("127.0.0.1", page.url)
        page.close()

    def test_tap_on_the_day_title_goes_back_to_today_and_strip_swipe_keeps_the_day(self):
        data = page_data()
        page = self.open(data, tab="hw")
        page.evaluate("setSetting('hwMode', 'pages'); render()")
        start = page.evaluate("hwDate")
        page.click('[data-nav="1"]'); page.click('[data-nav="1"]')
        self.assertNotEqual(page.evaluate("hwDate"), start)
        self.assertIn("к сегодня", page.inner_text(".nav .ttl"))
        page.click(".nav .ttl")
        self.assertEqual(page.evaluate("hwDate"), start)                                # нажали на дату — снова сегодня
        swipe = """(sel) => { const el = document.querySelector(sel), r = el.getBoundingClientRect();
            const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: r.top + 30 });
            el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(300)], changedTouches: [t(300)] }));
            el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(90)] })); }"""
        page.evaluate(swipe, ".rstrip")
        self.assertEqual(page.evaluate("hwDate"), start)                                # лента оценок листается сама, день не меняется
        page.evaluate(swipe, "#plan-body")
        self.assertNotEqual(page.evaluate("hwDate"), start)                             # а по самому дню — листает
        page.close()
        self.assertEqual(self.errors, [])


if __name__ == "__main__":
    unittest.main()
