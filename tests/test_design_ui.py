"""Оформление: рисованные значки и картинки вместо смайликов, движение, доступность. Проверяется настоящим браузером."""
import re
import unittest

from tests.test_marks_card import MarksUiBase


class IconsAndArtTests(MarksUiBase):
    def test_subjects_have_drawn_icons_not_emoji(self):
        page = self.open(tab="hw")
        icons = page.eval_on_selector_all(".lesson2 .lic", "e => e.map(x => [x.querySelector('svg.si') !== null, x.textContent.trim()])")
        self.assertTrue(icons)
        for has_svg, text in icons:
            self.assertTrue(has_svg)
            self.assertEqual(text, "")                                             # внутри только рисунок, смайлика нет
        self.assertEqual(self.errors, [])

    def test_every_known_subject_has_its_own_icon_and_unknown_ones_get_a_book(self):
        page = self.open(tab="hw")
        names = ["Русский язык", "Математика", "Геометрия", "Литература", "Английский язык", "История", "География", "Биология",
                 "Музыка", "ИЗО", "Физкультура", "Труд", "Информатика", "РоВ", "Родной язык", "ОПД", "Что-то новое"]
        icons = page.evaluate("(names) => names.map((n) => subj(n).icon)", names)
        self.assertEqual(len(set(icons[:-1])), 16)                                  # у каждого из 16 предметов свой значок
        self.assertEqual(icons[-1], icons[0])                                       # неизвестный предмет: книга, как у русского
        self.assertTrue(all(i.startswith("<svg") and "aria-hidden" in i for i in icons))

    def test_each_day_of_the_week_has_its_own_picture(self):
        page = self.open(tab="hw")
        scenes = page.evaluate("""() => [...Array(7).keys()].map((i) => scene(`2026-11-${String(16 + i).padStart(2, "0")}`))""")
        self.assertEqual(len(set(scenes)), 7)
        self.assertTrue(all("viewBox" in s and 'aria-hidden="true"' in s for s in scenes))

    def test_day_cards_show_a_picture_that_does_not_catch_taps(self):
        page = self.open(tab="hw")
        self.assertGreaterEqual(page.locator(".day > svg.scene").count(), 1)
        self.assertEqual(page.eval_on_selector(".day > svg.scene", "e => getComputedStyle(e).pointerEvents"), "none")
        page.click(".day .lhead")                                                    # нажатие по уроку работает как раньше
        page.wait_for_selector(".lesson2.open")
        self.assertEqual(self.errors, [])

    def test_empty_states_have_a_picture_with_the_right_glyph(self):
        page = self.open(tab="hw")
        html = page.evaluate("""() => emptyArt("calendar")""")
        self.assertIn('class="em art"', html)
        self.assertNotRegex(html, r"[\U0001F300-\U0001FAFF]")                        # смайликов нет
        self.assertIn("<svg", page.evaluate("""() => emptyArt("нет-такого")"""))     # неизвестное название: запасной значок, без ошибок

    def test_subject_card_watermark_is_a_drawing_and_stays_out_of_the_way(self):
        page = self.open(tab="marks")
        watermark = page.locator(".scard .wm .original-subject").first
        self.assertIn("dnevnik-native-area-", watermark.evaluate("e => getComputedStyle(e).backgroundImage"))
        self.assertEqual(page.eval_on_selector(".scard .wm", "e => getComputedStyle(e).pointerEvents"), "none")


class PlacementTests(MarksUiBase):
    def test_animation_never_replaces_the_place_of_a_figure(self):
        """У рисунка место задано в родительской группе, а покачивается вложенная: иначе человечек «улетает» в левый угол."""
        page = self.open(tab="hw")
        bad = page.evaluate("""() => { const svg = document.createElement('div'); svg.innerHTML = schoolScene() + SCENES.map((s, i) => scene('2026-11-' + (16 + i))).join('');
          document.body.append(svg);
          return [...svg.querySelectorAll('.kid')].filter((k) => k.hasAttribute('transform') || !k.parentElement.getAttribute('transform')).length; }""")
        self.assertEqual(bad, 0)

    def test_figures_stand_in_their_place_on_the_login_picture(self):
        page = self.open(tab="hw")
        xs = page.evaluate("""() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:132px'; d.innerHTML = schoolScene(); document.body.append(d);
          const r = d.getBoundingClientRect(); return [...d.querySelectorAll('.kid')].map((k) => Math.round(((k.getBoundingClientRect().x + k.getBoundingClientRect().width / 2) - r.x) / r.width * 100)); }""")
        self.assertEqual(len(xs), 2)
        self.assertTrue(20 < xs[0] < 34 and 66 < xs[1] < 80, xs)                          # слева около четверти, справа около трёх четвертей

    def test_login_card_starts_with_the_school_picture(self):
        page = self.open(tab="hw")
        html = page.evaluate("() => lockCard()")
        self.assertIn('class="card setup"><svg class="hero-art"', html)

    def test_homework_day_picker_has_the_days_picture(self):
        page = self.open(tab="hw")
        page.evaluate('setSetting("hwMode", "pages"); render()')
        self.assertEqual(page.locator(".nav > svg.scene").count(), 1)
        self.assertEqual(page.eval_on_selector(".nav > svg.scene", "e => getComputedStyle(e).pointerEvents"), "none")
        page.click('.nav button[data-nav="1"]')                                             # листание дней работает поверх картинки
        page.wait_for_selector(".nav > svg.scene")


class NothingSticksOutTests(MarksUiBase):
    """«Не растекается никуда»: на узком телефоне, обычном, планшете и широком экране ничего не выходит за край и не даёт горизонтальной прокрутки."""
    WIDTHS = (320, 390, 768, 1280)

    def overflowing(self, page, width):
        return page.evaluate("""(w) => [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
          return r.width > 0 && cs.position !== 'fixed' && !e.closest('svg, .scene, .hero-art, #modal, .rstrip, .important-days') && r.right > w + 1; }).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)).slice(0, 5)""", width)

    def test_every_tab_fits_every_width(self):
        for w in self.WIDTHS:
            ctx = self.browser.new_context(viewport={"width": w, "height": 900})
            page = ctx.new_page()
            page.goto(self.url)
            page.wait_for_selector("nav.tabs")
            for tab in ("hw", "marks", "plan"):
                page.click(f'nav.tabs button[data-tab="{tab}"]')
                page.wait_for_selector("#main .day, #main .scard, #main .lesson, #main .empty", timeout=8000)
                page.wait_for_timeout(500)                                                       # анимации входа закончились
                self.assertEqual(self.overflowing(page, w), [], f"{tab} при ширине {w}")
                self.assertLessEqual(page.evaluate("() => document.documentElement.scrollWidth"), w, f"{tab} при ширине {w}")
            ctx.close()

    def test_settings_and_subject_screen_fit_every_width(self):
        for w in self.WIDTHS:
            ctx = self.browser.new_context(viewport={"width": w, "height": 900})
            page = ctx.new_page()
            page.goto(self.url)
            page.wait_for_selector("nav.tabs")
            page.click('nav.tabs button[data-tab="profile"]')
            page.click("[data-profile-settings]")
            page.wait_for_selector(".settings")
            page.wait_for_timeout(500)
            self.assertEqual(self.overflowing(page, w), [], f"настройки при ширине {w}")
            page.click("[data-settings-close]")
            page.click('nav.tabs button[data-tab="marks"]')
            page.wait_for_selector(".scard")
            page.click(".scard")
            page.wait_for_selector("#screen .atile, #screen .scr-card")
            page.wait_for_timeout(600)
            self.assertEqual(self.overflowing(page, w), [], f"экран предмета при ширине {w}")
            ctx.close()


class MotionTests(MarksUiBase):
    def test_original_bottom_tabs_and_important_day_navigation(self):
        page = self.open(tab="hw")
        page.emulate_media(reduced_motion="reduce")
        nav = page.get_by_role("navigation", name="Разделы")
        self.assertEqual(nav.get_by_role("button").all_text_contents(),
                         ["Важное", "Дневник", "Успеваемость", "Профиль"])
        nav.get_by_role("button", name="Важное").click()
        self.assertEqual(nav.locator("[aria-current=page]").inner_text(), "Важное")
        self.assertGreater(page.locator(".important-day").count(), 1)
        before = page.evaluate("importantDate")
        page.get_by_role("button", name="Следующий день").click()
        page.wait_for_function("before => importantDate > before", arg=before)
        today = page.get_by_role("button", name="К сегодняшнему дню")
        today.click()
        page.wait_for_function("before => importantDate === before", arg=before)
        self.assertFalse(today.is_visible())
        page.get_by_role("button", name="Следующий день").click()
        page.wait_for_function("before => importantDate > before", arg=before)
        page.get_by_role("button", name="Предыдущий день").click()
        page.wait_for_function("before => importantDate === before", arg=before)
        self.assertTrue(page.locator(".important-day .lesson-watermark .original-subject").first.is_visible())
        nav.get_by_role("button", name="Дневник").click()
        self.assertTrue(page.locator("#schedule-focus .lesson-watermark .original-subject").count() or
                        page.locator(".schedule-day .lesson-watermark .original-subject").count())
        nav.get_by_role("button", name="Профиль").click()
        self.assertEqual(nav.locator("[aria-current=page]").inner_text(), "Профиль")
        self.assertTrue(page.get_by_role("heading", name="Профиль").is_visible())
        self.assertEqual(self.errors, [])

    def test_profile_sections_open_and_return_to_profile(self):
        page = self.open()
        page.emulate_media(reduced_motion="reduce")
        page.locator('nav [data-tab="profile"]').click()
        for kind, title in (
            ("notifications", "Уведомления"), ("accounts", "Связанные аккаунты"),
        ):
            with self.subTest(section=kind):
                page.locator(f'[data-profile-section="{kind}"]').click()
                self.assertEqual(page.locator("#screen h1").inner_text(), title)
                page.locator("#screen [data-scr-back]").click()
                page.locator("#screen h1").wait_for(state="hidden")
        for removed in ("Базовая версия", "Получить доступ к ПРО-подписке", "QR-код для входа",
                        "Поддержка", "Политика конфиденциальности", "Восстановить подписку"):
            self.assertNotIn(removed, page.locator("#main").inner_text())
        page.locator("[data-profile-settings]").click()
        page.get_by_role("heading", name="Настройки и темная тема", exact=True).wait_for()
        page.go_back()
        page.locator(".profile-hero").wait_for()
        self.assertEqual(self.errors, [])

    def test_page_slides_in_the_direction_of_the_tab_change(self):
        page = self.open(tab="hw")
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertTrue(page.evaluate("() => document.querySelector('#main').classList.contains('slide-r')"))   # вперёд: слева направо
        page.click('nav.tabs button[data-tab="hw"]')
        self.assertTrue(page.evaluate("() => document.querySelector('#main').classList.contains('slide-l')"))

    def test_numbers_count_up_and_end_on_the_exact_value(self):
        page = self.open(tab="hw")
        page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false });")      # как у человека, а не у проверки
        page.reload()
        page.wait_for_selector("nav.tabs")
        sel = ".scard .avg2 strong, .scard .atile strong"
        page.click('nav.tabs button[data-tab="marks"]')
        page.wait_for_selector(".scard")
        page.wait_for_timeout(1100)
        final = page.inner_text(sel)                                                    # после анимации: точное число
        self.assertRegex(final, r"^\d,\d\d$")
        page.click('nav.tabs button[data-tab="plan"]')
        page.click('nav.tabs button[data-tab="marks"]')
        page.wait_for_selector(".scard")
        start = float(page.inner_text(sel).replace(",", "."))
        self.assertLess(start, float(final.replace(",", ".")))                          # сразу после входа число ещё «набегает»
        page.wait_for_timeout(1100)
        self.assertEqual(page.inner_text(sel), final)                                   # и заканчивает ровно на настоящем значении

    def test_bottom_labels_stay_visible_and_icons_keep_their_position(self):
        page = self.open(tab="hw")
        page.set_viewport_size({"width": 320, "height": 700})
        labels = page.locator("nav.tabs .tab-label")
        for label in labels.all():
            self.assertTrue(label.is_visible())
            self.assertGreater(label.bounding_box()["width"], 15)
        icon = page.locator('nav.tabs [data-tab="plan"] .e')
        before = icon.bounding_box()["y"]
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertAlmostEqual(icon.bounding_box()["y"], before, delta=1)

    def test_numbers_count_up_on_the_subject_screen_too(self):
        page = self.open(tab="marks")
        page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false });")
        page.reload()
        page.wait_for_selector("nav.tabs")
        page.click('nav.tabs button[data-tab="marks"]')
        page.wait_for_selector(".scard")
        page.wait_for_timeout(900)
        page.click(".scard")
        page.wait_for_selector("#screen .atile strong")
        first = float(page.inner_text("#screen .atile strong").replace(",", "."))
        page.wait_for_timeout(1000)
        final = float(page.inner_text("#screen .atile strong").replace(",", "."))
        self.assertLess(first, final)
        self.assertGreater(final, 0)

    def test_no_motion_when_the_person_asked_for_less_of_it(self):
        page = self.browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce").new_page()
        page.goto(self.url)
        page.wait_for_selector("nav.tabs")
        dur = page.evaluate("() => parseFloat(getComputedStyle(document.querySelector('nav.tabs .e')).transitionDuration)")
        self.assertLess(dur, 0.01)

    def test_decor_never_changes_the_page_width(self):
        page = self.open(tab="hw")
        self.assertLessEqual(page.evaluate("() => document.documentElement.scrollWidth"), 390)
        page.click('nav.tabs button[data-tab="marks"]')
        page.wait_for_selector(".scard")
        self.assertLessEqual(page.evaluate("() => document.documentElement.scrollWidth"), 390)

    def test_decorative_pictures_are_hidden_from_screen_readers(self):
        page = self.open(tab="hw")
        bad = page.evaluate("""() => [...document.querySelectorAll('.scene, .em.art, .scard .wm')].filter((e) => !(e.getAttribute('aria-hidden') === 'true')).length""")
        self.assertEqual(bad, 0)


class StaticDesignTests(unittest.TestCase):
    def test_gradients_used_by_pictures_are_defined_once(self):
        from pathlib import Path
        from core import offline_page
        html = offline_page(Path(__file__).resolve().parent.parent / "web", {})
        used = set(re.findall(r"sg-[a-z0-9]+", html))                                       # и url(#sg-…), и имена, подставляемые в код
        defined = re.findall(r'<linearGradient id="(sg-[a-z0-9]+)"', html)
        self.assertEqual(sorted(used), sorted(defined))                                  # ничего не пропущено и нет повторов
        self.assertEqual(len(defined), len(set(defined)))


if __name__ == "__main__":
    unittest.main()
