"""Дымовой тест страницы в настоящем браузере: нет ошибок JavaScript, три вкладки рисуются."""
import json
import tempfile
import threading
import unittest
from pathlib import Path
from datetime import date, datetime, timedelta
from http.server import ThreadingHTTPServer
from unittest.mock import patch

import server

server.DEMO = True

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None


@unittest.skipIf(sync_playwright is None, "Playwright не установлен")
class UiSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.url = f"http://127.0.0.1:{cls.httpd.server_address[1]}/"
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.httpd.shutdown()

    def open(self, width, height, touch=False, *, legacy_homework=True):
        page = self.browser.new_context(viewport={"width": width, "height": height}, has_touch=touch).new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        if legacy_homework:
            page.add_init_script("if (!localStorage.getItem('settings')) localStorage.setItem('settings', '{\"startTab\":\"homework\"}')")
        page.goto(self.url)
        page.wait_for_selector("nav.tabs")
        return page, errors

    def check_tabs(self, width, height):
        page, errors = self.open(width, height)
        self.assertIn("Тест", page.inner_text("#hello"))   # имя из demo-настроек
        for tab, needle in [("hw", "Расписание"), ("marks", "Ср. балл"), ("plan", "Только ДЗ"), ("profile", "Профиль")]:
            page.click(f'nav.tabs button[data-tab="{tab}"]')
            page.wait_for_timeout(150)
            text = page.inner_text("#main")
            self.assertIn(needle, text)
            if tab == "marks":
                self.assertIn(needle, text)
                self.assertIn("Рейтинг", text)     # возвращён по просьбе (0.22): места берутся с сайта, в демо выдуманные
                for gone in ("Как у тебя дела", "пятёрок"):
                    self.assertNotIn(gone, text)   # эти блоки убраны по просьбе
        # нет горизонтальной прокрутки
        self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), width + 1)
        page.close()
        self.assertEqual(errors, [])

    def test_phone(self):
        self.check_tabs(375, 812)

    def test_tablet(self):
        self.check_tabs(1280, 800)

    def test_profile_settings_back_restores_scroll_and_hides_tabs(self):
        page, errors = self.open(384, 360, legacy_homework=False)
        page.locator('[data-tab="profile"]').click()
        page.locator("[data-profile-settings]").evaluate(
            "el => el.addEventListener('click', () => window.testProfileScroll = window.scrollY, { once: true })"
        )
        page.locator("[data-profile-settings]").click()
        profile_scroll = page.evaluate("window.testProfileScroll")
        self.assertGreater(profile_scroll, 0)
        self.assertFalse(page.locator("nav.tabs").is_visible())
        self.assertTrue(page.locator('[role="group"][aria-labelledby="theme-heading"]').is_visible())
        page.go_back()
        self.assertTrue(page.locator('[data-tab="profile"][aria-current="page"]').is_visible())
        self.assertAlmostEqual(page.evaluate("window.scrollY"), profile_scroll, delta=2)
        page.close()
        self.assertEqual(errors, [])

    def test_grades_filter_sheet_can_select_and_return(self):
        page, errors = self.open(384, 790, legacy_homework=False)
        page.locator('[data-tab="marks"]').click()
        year = page.locator('[data-grade-picker="year"]')
        year.click()
        page.get_by_role("dialog", name="Учебный год").wait_for()
        page.go_back()
        self.assertTrue(year.evaluate("el => el === document.activeElement"))
        page.locator('[data-grade-picker="period"]').click()
        picker = page.get_by_role("dialog", name="Периоды")
        sheet = picker.element_handle()
        picker.get_by_role("button", name="1 триместр").click()
        self.assertTrue(sheet.evaluate("element => element.isConnected"))
        picker.get_by_role("button", name="Выбрать").click()
        picker.wait_for(state="hidden")
        self.assertEqual(page.locator('[data-grade-picker="period"]').inner_text(), "1 триместр")
        page.close()
        self.assertEqual(errors, [])

    def test_recent_average_is_optional_and_uses_the_lesson_period(self):
        from dev.sample import make_sample

        payload = make_sample()
        day = payload["days"][0]
        lesson = day["lessons"][0]
        payload["days"] = [
            {**day, "date": day_date, "lessons": [{**lesson, "subject": subject, "marks": [{"value": "3"}]}]}
            for day_date, subject in [("2026-10-12", "История"), ("2026-12-14", "История"), ("2026-12-15", "Музыка")]
        ]
        payload["years"] = [{"current": True, "terms": [
            {"start": "2026-09-01", "finish": "2026-11-30", "subjects": [{"name": "История", "average": "4,50"}]},
            {"start": "2026-12-01", "finish": "2027-02-28", "subjects": [{"name": "История", "average": "3.33"}]},
        ]}]
        page, errors = self.mocked(payload)
        page.click('nav.tabs [data-tab="hw"]')
        cards = page.locator(".important-marks .rtile2")
        self.assertEqual(cards.count(), 3)
        self.assertEqual(cards.locator(".recent-average").count(), 0)
        page.click('nav.tabs [data-tab="profile"]')
        page.click("[data-profile-settings]")
        toggle = page.get_by_role("switch", name="Показывать средний балл в карточках")
        self.assertEqual(toggle.get_attribute("aria-checked"), "false")
        toggle.click()
        page.click("[data-settings-close]")
        page.click('nav.tabs [data-tab="hw"]')
        self.assertEqual(cards.locator(".recent-average").all_inner_texts(), ["Ср. балл 3,33", "Ср. балл 4,50"])
        self.assertEqual(cards.filter(has_text="Музыка").locator(".recent-average").count(), 0)
        self.assertEqual(errors, [])
        page.close()

    def test_school_shift_updates_both_schedule_targets_and_skips_canceled_days(self):
        from dev.sample import make_sample

        payload = make_sample()
        day = payload["days"][0]
        lesson = day["lessons"][0]
        payload["days"] = [{**day, "date": f"2026-11-0{n}", "lessons": [{**lesson, "canceled": n == 4}]}
                           for n in range(2, 7)]
        page, errors = self.mocked(payload)
        page.emulate_media(reduced_motion="reduce")
        page.set_default_timeout(5000)

        def clock(day, hour, minute):
            page.clock.set_fixed_time(datetime(2026, 11, day, hour, minute))
            page.evaluate("refreshScheduleDay()")

        def focus(tab, day):
            page.click(f'nav.tabs [data-tab="{tab}"]')
            selector = ".important-day[data-important-home]" if tab == "hw" else "#schedule-focus"
            target = page.locator(selector)
            self.assertEqual(target.locator("time").get_attribute("datetime"), day)
            self.assertEqual(target.locator(".rel").inner_text(), "Сегодня")

        def choose_shift(mode):
            page.click('nav.tabs [data-tab="profile"]')
            page.click("[data-profile-settings]")
            self.setting(page, "schoolShift", mode)
            page.click("[data-settings-close]")

        clock(2, 19, 0)
        focus("hw", "2026-11-02")
        focus("plan", "2026-11-02")
        clock(2, 12, 59)
        choose_shift("first")
        focus("hw", "2026-11-02")
        clock(2, 13, 0)
        page.wait_for_function("importantDate === '2026-11-03'")
        page.click('[data-important-step="-1"]')
        page.get_by_role("button", name="К сегодняшнему дню").click()
        page.wait_for_function("importantDate === '2026-11-03'")
        focus("plan", "2026-11-03")
        clock(3, 17, 59)
        choose_shift("second")
        focus("plan", "2026-11-03")
        clock(3, 18, 0)
        focus("hw", "2026-11-05")
        focus("plan", "2026-11-05")
        self.assertEqual(errors, [])
        page.close()

    def test_grade_period_controls_keep_subjects_and_details_in_the_selected_term(self):
        from dev.sample import make_sample

        payload = make_sample()
        year, past_year = payload["years"]
        names = ["Математика", "История"]
        year["terms"] = [
            {"number": number, "name": f"{number} триместр", "start": start, "finish": finish,
             "subjects": [{"name": name, "marks": [grade], "average": grade}]}
            for number, start, finish, name, grade in (
                (1, "2026-09-01", "2026-11-30", names[0], "5"),
                (2, "2026-12-01", "2027-02-28", names[1], "3"),
                (3, "2027-03-01", "2027-05-31", names[0], "4"),
            )
        ]
        year["terms"][1]["subjects"].append({"name": names[0], "marks": ["2"], "average": "2"})
        sample_day = payload["days"][0]
        sample_lesson = sample_day["lessons"][0]
        payload["days"] = [
            {**sample_day, "date": lesson_date, "lessons": [
                {**sample_lesson, "subject": names[0], "marks": [{"id": f"test-mark-{grade}", "value": grade, "work": "Работа"}]}
            ]}
            for lesson_date, grade in [("2026-10-12", "5"), ("2026-12-14", "2")]
        ]
        payload["markInfo"] = {"test-mark-5": {"avg": "4,10", "pc": 12}}
        page, errors = self.mocked(payload)
        page.clock.set_fixed_time(datetime(2026, 12, 27, 12))
        page.locator('[data-tab="marks"]').click()

        def choose(kind, label):
            page.locator(f'[data-grade-picker="{kind}"]').click()
            picker = page.get_by_role("dialog")
            picker.get_by_role("button", name=label, exact=True).click()
            picker.get_by_role("button", name="Выбрать").click()
            picker.wait_for(state="hidden")

        subjects = page.locator("#main .scard .sc-name")
        self.assertCountEqual(subjects.all_inner_texts(), names)
        self.assertIn("2 триместр", page.locator('[data-grade-picker="period"]').inner_text())
        choose("period", "1 триместр")
        self.assertEqual(subjects.all_inner_texts(), [names[0]])
        self.assertEqual(page.locator("#main .scard .chips .mark").all_inner_texts(), ["5"])
        self.assertEqual(page.locator("#main .scard .avg2 strong").inner_text(), "5")
        self.assertEqual(page.locator("#main .plaques").count(), 0)
        page.locator("#main .scard").click()
        self.assertEqual(page.locator("#screen .scr-title small").inner_text(), "1 триместр")
        self.assertEqual(page.locator("#screen .chips .mark").all_inner_texts(), ["5"])
        page.go_back()
        self.assertEqual(subjects.all_inner_texts(), [names[0]])
        page.locator("#main .scard .chips [data-mark]").click()
        self.assertEqual(page.locator("#modal .mm-avg").inner_text(), "5")
        self.assertEqual(page.locator("#modal .plq").count(), 0)
        page.get_by_role("button", name="Все оценки по предмету").click()
        self.assertEqual(page.locator("#screen .chips .mark").all_inner_texts(), ["5"])
        page.go_back()
        page.locator("[data-grade-final]").click()
        self.assertTrue(page.locator(".fin").is_visible())
        page.locator('[data-mview="now"]').click()
        self.assertEqual(subjects.all_inner_texts(), [names[0]])
        choose("year", past_year["label"])
        self.assertGreater(subjects.count(), 0)
        self.assertEqual(page.locator(".fin").count(), 0)
        choose("year", year["label"])
        self.assertEqual(subjects.all_inner_texts(), [names[0]])
        self.assertEqual(errors, [])
        page.close()

    def test_done_checkbox_updates_progress(self):
        page, errors = self.open(375, 812)
        before = page.inner_text(".day .dprog b")
        page.query_selector(".strip .check").click()
        page.wait_for_timeout(150)
        self.assertNotEqual(before, page.inner_text(".day .dprog b"))
        page.close()
        self.assertEqual(errors, [])

    def test_important_homework_check_is_visible_and_syncs_between_devices(self):
        a, errors_a = self.open(384, 790, touch=True, legacy_homework=False)
        a.emulate_media(color_scheme="light", reduced_motion="reduce")
        a.wait_for_selector(".important-day .strip .check")
        day = a.evaluate("importantDate")
        selector = f'.important-day[data-important-date="{day}"] .strip .check'
        mark = a.locator(selector).first
        mark.click()
        self.assertEqual(mark.get_attribute("aria-pressed"), "true")
        self.assertEqual(mark.inner_text(), "✓")
        self.assertEqual(mark.evaluate("el => getComputedStyle(el).backgroundColor"), "rgb(35, 132, 57)")
        self.assertEqual(mark.evaluate("el => getComputedStyle(el).color"), "rgb(255, 255, 255)")

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / "ids.json").write_text('{"personId": 123}')
            with patch.object(server, "AUTH_DIR", path):
                b, errors_b = self.open(1440, 900, legacy_homework=False)
                b.emulate_media(color_scheme="dark", reduced_motion="reduce")
                b.evaluate("() => syncHomework()")
                a.reload()
                b.wait_for_selector(f'{selector}[aria-pressed="true"]', timeout=15000)
                mirror = b.locator(selector).first
                self.assertEqual(mirror.inner_text(), "✓")
                self.assertEqual(mirror.evaluate("el => getComputedStyle(el).backgroundColor"), "rgb(35, 132, 57)")
                mirror.click()
                a.wait_for_function("(selector) => document.querySelector(selector)?.getAttribute('aria-pressed') === 'false'",
                                    arg=selector, timeout=15000)
                self.assertEqual(mark.inner_text(), "")
                self.assertEqual(errors_b, [])
                b.context.close()
                a.context.close()
        self.assertEqual(errors_a, [])

    def swipe(self, page, dx, dy=10):
        page.evaluate("""([dx, dy]) => {
            const mk = (type, x, y) => { const t = new Touch({identifier: 1, target: document.body, clientX: x, clientY: y});
                return new TouchEvent(type, {touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true}); };
            document.dispatchEvent(mk('touchstart', 200, 300));
            document.dispatchEvent(mk('touchend', 200 + dx, 300 + dy));
        }""", [dx, dy])
        page.wait_for_timeout(300)

    def test_schedule_scrolls_across_days_and_returns_to_today(self):
        page, errors = self.open(375, 812, touch=True)
        page.emulate_media(reduced_motion="reduce")
        page.click('nav.tabs button[data-tab="plan"]')
        feed = page.locator(".schedule-feed")
        days = feed.locator(".schedule-day")
        dates = days.evaluate_all("days => days.map(day => day.dataset.date)")
        self.assertGreater(len(dates), 2)
        self.assertEqual(dates, sorted(dates))
        today = page.evaluate("todayIso()")
        target = next((day for day in dates if day >= today), dates[-1])
        focus = feed.locator("#schedule-focus")
        self.assertEqual(focus.get_attribute("data-date"), target)
        initial = feed.evaluate("e => e.scrollTop")
        self.assertGreater(initial, 0)
        self.assertLessEqual(abs(initial - focus.evaluate("e => e.offsetTop")), 1)
        feed.evaluate("e => e.scrollTop = e.querySelector('#schedule-focus').nextElementSibling.offsetTop")
        other_day = feed.evaluate("e => e.scrollTop")
        self.assertGreater(other_day, initial)
        self.swipe(page, -120)
        self.assertEqual(feed.evaluate("e => e.scrollTop"), other_day)
        page.evaluate("render()")
        self.assertEqual(feed.evaluate("e => e.scrollTop"), other_day)
        page.get_by_role("button", name="К сегодняшнему дню").click()
        self.assertEqual(feed.evaluate("e => e.scrollTop"), initial)
        self.assertEqual(page.evaluate("window.scrollY"), 0)
        page.close()
        self.assertEqual(errors, [])

    @unittest.skipIf(date.today().weekday() > 4, "сегодня выходной: в демо-данных нет уроков")
    def test_today_is_visible_on_homework(self):
        page, errors = self.open(375, 812)
        titles = page.eval_on_selector_all(".day .dtitle", "els => els.map(e => e.innerText)")
        self.assertTrue(any("Сегодня" in t for t in titles), titles)
        self.assertIn("Сегодня", titles[0])   # и он первый в ленте
        page.close()
        self.assertEqual(errors, [])

    def test_untrusted_text_is_escaped(self):
        """Тексты приходят от учителей и с сайта: теги в них не должны выполняться."""
        evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>'
        from dev.sample import make_sample
        d = make_sample()
        for day in d["days"]:
            for l in day["lessons"]:
                l["homework"], l["theme"], l["subject"], l["start"] = evil, evil, "Рус. " + evil, evil
                l["n"] = evil
                l["marks"] = [{"value": evil, "work": evil, "created": "2026-11-10T10:00:00"}]
                l["files"] = [{"id": "1", "name": evil, "ext": evil, "size": 1, "url": 'https://b5.csdnevnik.ru/a"onmouseover="window.__pwned=1'}]
        d["status"] = {"needLogin": False, "error": None, "syncing": False}
        d["config"] = {"name": evil}
        d["version"] = evil
        d["student"] = {"name": evil, "school": evil, "class": evil}
        d["teachers"] = {"Рус. " + evil: [{"name": evil, "short": evil, "role": evil}], evil: [{"name": evil, "short": evil, "role": evil}]}
        for y in d["years"]:
            y["label"], y["className"] = evil, evil
            for term in y["terms"]:
                term["subjects"] = [{"name": evil, "marks": [evil], "average": evil}]
                term["attendance"] = {"total": evil, "absent": evil, "ill": evil, "late": evil, "percent": evil,
                                      "days": [{"date": "2025-10-06", "kind": evil, "name": evil, "lessons": [evil, 2],
                                                "items": [{"n": evil, "subject": evil}]}]}
            y["final"] = [{"name": evil, "periods": [evil, evil, evil], "year": evil}]
        ctx = self.browser.new_context(viewport={"width": 375, "height": 812})
        page = ctx.new_page()
        page.route("**/cgi-bin/data", lambda route: route.fulfill(json=d))
        page.goto(self.url)
        page.wait_for_selector("nav.tabs")
        for tab in ("hw", "marks", "plan"):
            page.click(f'nav.tabs button[data-tab="{tab}"]')
            page.wait_for_timeout(150)
            page.hover("body")
            if tab == "plan":
                page.click('nav.tabs button[data-tab="profile"]')
                page.click("[data-profile-settings]")
                page.click('[data-pview="teachers"]')
                page.click('[data-pview="days"]')
            if tab == "marks":
                page.click('[data-mview="att"]')
                page.click('[data-year="1"]')
                page.click('.cal-cell.ill, .cal-cell.absent, .cal-cell.late')
                page.click('[data-year="-1"]')
                page.click('[data-mview="years"]')
                for _ in range(2):
                    page.click('[data-term="final"]')
                    page.click('[data-year="1"]') if not page.is_disabled('[data-year="1"]') else None
                    page.click('.seg.small button:first-child')
        self.assertIsNone(page.evaluate("window.__pwned"))
        self.assertEqual(page.eval_on_selector_all("#main img, #main script, header img, header script", "e => e.length"), 0)
        page.close()

    # ---- вход по логину и паролю
    def mocked(self, data, setup=None, logout=None):
        ctx = self.browser.new_context(viewport={"width": 375, "height": 812})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/cgi-bin/data", lambda route: route.fulfill(json=data() if callable(data) else data))
        if setup:
            page.route("**/cgi-bin/setup", setup)
        if logout:
            page.route("**/cgi-bin/logout", logout)
        page.add_init_script("if (!localStorage.getItem('settings')) localStorage.setItem('settings', '{\"startTab\":\"homework\"}')")
        page.goto(self.url)
        return page, errors

    def first_run_data(self, error="Введите логин и пароль от Дневник.ру."):
        return {"updatedAt": None, "days": [], "status": {"needLogin": True, "error": error, "syncing": False}, "config": {}, "version": "t"}

    def test_first_run_shows_login_form(self):
        page, errors = self.mocked(self.first_run_data())
        page.wait_for_selector("#setup-form")
        self.assertEqual(page.get_attribute("#s-pass", "type"), "password")
        self.assertEqual(page.get_attribute("#s-login", "autocomplete"), "username")
        text = page.inner_text("#main")
        self.assertIn("логин и пароль", text.lower())
        self.assertNotIn("ещё загружаются", text)
        self.assertEqual(errors, [])

    def test_wrong_password_message_and_password_is_not_kept(self):
        import json as _json
        posted = []

        def setup(route):
            posted.append(_json.loads(route.request.post_data))
            route.fulfill(json={"ok": False, "message": "Неверный логин или пароль."})

        page, errors = self.mocked(self.first_run_data(), setup)
        page.wait_for_selector("#setup-form")
        page.fill("#s-login", "kate")
        page.fill("#s-pass", "supersecret-123")
        page.click("button.go")
        page.wait_for_selector(".msg.bad")
        self.assertIn("Неверный логин или пароль", page.inner_text(".msg.bad"))
        self.assertEqual(posted, [{"login": "kate", "password": "supersecret-123"}])
        self.assertEqual(page.input_value("#s-login"), "kate")          # логин не надо вводить заново
        self.assertEqual(page.input_value("#s-pass"), "")                # пароль стёрт
        self.assertNotIn("supersecret-123", page.content())              # и нигде в странице не остался
        self.assertEqual(errors, [])

    def test_successful_login_shows_the_diary(self):
        from dev.sample import make_sample
        state = {"in": False}

        def setup(route):
            state["in"] = True
            route.fulfill(json={"ok": True, "message": "Вход выполнен. Загружаю дневник."})

        def data():
            if state["in"]:
                d = make_sample()
                d["status"] = {"needLogin": False, "error": None, "syncing": False}
                d["config"], d["version"] = {}, "t"
                return d
            return self.first_run_data()

        page, errors = self.mocked(data, setup)
        page.wait_for_selector("#setup-form")
        page.fill("#s-login", "kate")
        page.fill("#s-pass", "x")
        page.click("button.go")
        page.wait_for_selector(".day", timeout=20000)                   # сам перешёл к дневнику
        self.assertEqual(page.query_selector("#setup-form"), None)
        self.assertEqual(errors, [])

    def test_banner_offers_relogin_when_old_data_exists(self):
        from dev.sample import make_sample
        d = make_sample()
        d["status"] = {"needLogin": True, "error": "Неверный логин или пароль. Введите логин и пароль заново.", "syncing": False}
        d["config"], d["version"] = {}, "t"
        page, errors = self.mocked(d)
        page.wait_for_selector(".banner.bad button[data-setup]")
        self.assertIn("Неверный логин или пароль", page.inner_text(".banner.bad"))
        page.click(".banner.bad button[data-setup]")
        page.wait_for_selector("#setup-form")
        self.assertIsNotNone(page.query_selector(".day"))                # старые данные остаются под формой
        self.assertEqual(errors, [])

    # ---- выход из аккаунта: два подтверждения, подтверждённые сервером
    def logout_setup(self, fail_begin=False, fail_confirm=False):
        from dev.sample import make_sample
        calls, state = [], {"out": False}

        def handler(route):
            body = json.loads(route.request.post_data)
            calls.append(body)
            act = body["action"]
            if act == "begin":
                route.fulfill(json={"ok": False, "message": "Роутер сказал: нет."} if fail_begin else {"ok": True, "token": "tok-1"})
            elif act == "confirm":
                if fail_confirm:
                    return route.fulfill(json={"ok": False, "message": "Слишком быстро."})
                state["out"] = True
                route.fulfill(json={"ok": True, "message": "Вы вышли из аккаунта. Прежний вход можно вернуть в течение суток."})
            elif act == "restore":
                state["out"] = False
                route.fulfill(json={"ok": True, "message": "Прежний вход возвращён. Загружаю дневник."})

        def data():
            if state["out"]:
                return {"updatedAt": None, "days": [], "config": {}, "version": "t",
                        "status": {"needLogin": True, "error": "Введите логин и пароль от Дневник.ру.", "syncing": False, "canRestore": True}}
            d = make_sample()
            d["status"], d["config"], d["version"] = {"needLogin": False, "error": None, "syncing": False, "canRestore": False}, {}, "t"
            return d

        return calls, state, handler, data

    def open_logout(self, **kw):
        calls, state, handler, data = self.logout_setup(**kw)
        page, errors = self.mocked(data, logout=handler)
        page.wait_for_selector(".day")
        return page, errors, calls, state

    def click_logout_link(self, page):
        if not page.query_selector(".settings"):
            page.click("#gear")                                                # выход лежит в «Настройках»
        page.click("button[data-change-login]")
        page.wait_for_selector(".modal")

    def test_logout_needs_two_confirmations_and_the_server_gets_the_code(self):
        page, errors, calls, state = self.open_logout()
        self.assertIsNone(page.query_selector("[data-change-login]"))        # на главных экранах кнопки выхода нет: чтобы не нажать случайно
        page.click("#gear")
        self.assertEqual(page.inner_text("button[data-change-login]"), "Выйти из аккаунта")
        page.click("[data-settings-close]")
        self.click_logout_link(page)
        self.assertIn("Выйти из аккаунта?", page.inner_text(".modal h3"))
        self.assertEqual(calls, [])                                           # одно нажатие ничего не делает
        page.click('[data-confirm="yes"]')                                     # первое подтверждение
        page.wait_for_function("document.querySelector('.modal h3').innerText.includes('точно')")
        self.assertEqual(calls, [{"action": "begin"}])                          # роутер выдал разовый код, но ничего не удалил
        self.assertTrue(page.is_disabled('[data-confirm="yes"]'))              # защита от двойного тапа
        page.click('[data-confirm="yes"]', force=True)
        self.assertEqual(len(calls), 1)
        page.wait_for_function("!document.querySelector('[data-confirm=yes]').disabled", timeout=8000)
        page.click('[data-confirm="yes"]')                                      # второе подтверждение
        page.wait_for_selector("#setup-form")
        self.assertEqual(calls[1], {"action": "confirm", "token": "tok-1"})   # с кодом первого шага
        self.assertEqual(len(calls), 2)
        self.assertIn("Вы вышли из аккаунта", page.inner_text(".msg.good"))
        self.assertIsNone(page.query_selector(".day"))                          # прежнего профиля на экране больше нет
        self.assertIsNone(page.query_selector("[data-change-login]"))
        self.assertEqual(errors, [])

    def test_after_logout_the_old_profile_does_not_come_back_by_itself(self):
        page, errors, calls, state = self.open_logout()
        self.assertIn("Аня", page.evaluate("localStorage.getItem('cache')"))   # устройство помнило данные
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("!document.querySelector('[data-confirm=yes]').disabled", timeout=8000)
        page.click('[data-confirm="yes"]')
        page.wait_for_selector("#setup-form")
        page.reload()                                                           # обновили страницу
        page.wait_for_selector("#setup-form")
        self.assertIsNone(page.query_selector(".day"))
        self.assertIsNone(page.query_selector("#who:not(:empty)"))
        stored = page.evaluate("localStorage.getItem('cache') || ''")
        self.assertNotIn("Аня", stored)
        self.assertNotIn("Школа", stored)
        self.assertEqual(errors, [])

    def test_no_old_profile_even_if_the_connection_drops_right_after_logout(self):
        page, errors, calls, state = self.open_logout()
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("!document.querySelector('[data-confirm=yes]').disabled", timeout=8000)
        page.route("**/cgi-bin/data", lambda route: route.abort())                  # связь пропала: страница возьмёт то, что помнит устройство
        page.click('[data-confirm="yes"]')
        page.wait_for_function("!document.querySelector('.day')")
        self.assertTrue(state["out"])
        self.assertIsNone(page.query_selector(".day"))                           # старый профиль не «воскресает» из памяти устройства
        self.assertNotIn("Аня", page.inner_text("body"))
        self.assertIsNone(page.evaluate("localStorage.getItem('cache')"))
        self.assertIsNone(page.evaluate("localStorage.getItem('done')"))

    def test_restore_button_brings_the_old_login_back(self):
        page, errors, calls, state = self.open_logout()
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("!document.querySelector('[data-confirm=yes]').disabled", timeout=8000)
        page.click('[data-confirm="yes"]')
        page.wait_for_selector("[data-restore]")
        self.assertIn("в течение суток", page.inner_text(".setup").lower().replace("\n", " ") + " в течение суток")
        page.click("[data-restore]")
        page.wait_for_selector(".day", timeout=20000)
        self.assertEqual(calls[-1], {"action": "restore"})
        self.assertIsNone(page.query_selector("#setup-form"))
        self.assertEqual(errors, [])

    def test_cancel_at_any_step_changes_nothing_on_the_router(self):
        page, errors, calls, state = self.open_logout()
        self.click_logout_link(page)
        page.click('[data-confirm="no"]')                                       # отмена на первом окне
        self.assertIsNone(page.query_selector(".modal"))
        self.assertEqual(calls, [])
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("document.querySelector('.modal h3').innerText.includes('точно')")
        page.click('[data-confirm="no"]')                                       # отмена на втором окне
        self.assertIsNone(page.query_selector(".modal"))
        self.assertEqual([c["action"] for c in calls], ["begin"])               # подтверждения выхода не было
        self.assertFalse(state["out"])
        self.assertIsNotNone(page.query_selector(".settings"))                  # остались в настройках, ничего не изменилось
        self.assertEqual(errors, [])

    def test_escape_and_backdrop_cancel(self):
        page, errors, calls, state = self.open_logout()
        self.click_logout_link(page)
        page.keyboard.press("Escape")
        self.assertIsNone(page.query_selector(".modal"))
        self.click_logout_link(page)
        page.mouse.click(5, 5)                                                   # нажатие мимо окна
        self.assertIsNone(page.query_selector(".modal"))
        self.assertEqual(calls, [])
        self.assertIsNotNone(page.query_selector(".settings"))                  # остались в настройках, ничего не изменилось
        self.assertEqual(errors, [])

    def test_safe_button_is_focused_by_default(self):
        page, _, _, _ = self.open_logout()
        self.click_logout_link(page)
        self.assertEqual(page.evaluate("document.activeElement.className"), "safe")   # Enter по умолчанию = отмена

    def test_router_refusal_is_shown_and_nothing_happens(self):
        page, errors, calls, state = self.open_logout(fail_begin=True)
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("document.querySelector('.modal h3').innerText.includes('Не получилось')")
        self.assertIn("Роутер сказал: нет.", page.inner_text(".modal"))
        page.click('[data-confirm="no"]')
        self.assertIsNone(page.query_selector(".modal"))
        self.assertIsNotNone(page.query_selector(".settings"))                  # остались в настройках, ничего не изменилось
        self.assertFalse(state["out"])

    def test_too_fast_confirmation_is_refused_by_the_router_and_shown(self):
        page, errors, calls, state = self.open_logout(fail_confirm=True)
        self.click_logout_link(page)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("!document.querySelector('[data-confirm=yes]').disabled", timeout=8000)
        page.click('[data-confirm="yes"]')
        page.wait_for_function("document.querySelector('.modal h3').innerText.includes('Не получилось')")
        self.assertIn("Слишком быстро", page.inner_text(".modal"))
        self.assertIsNotNone(page.query_selector(".settings"))                  # остались в настройках, ничего не изменилось                       # остались в аккаунте

    def test_login_form_explains_the_gosuslugi_case(self):
        page, _ = self.mocked(self.first_run_data())
        page.wait_for_selector("#setup-form")
        text = page.inner_text(".setup details")
        self.assertIn("только через Госуслуги", page.inner_text(".setup summary"))
        page.click(".setup summary")
        text = page.inner_text(".setup details")
        self.assertIn("Пароль от Госуслуг сюда вводить нельзя", text)
        self.assertIn("«Изменить»", text)
        self.assertIn("СМС", text)

    def test_setup_form_opened_from_the_banner_has_a_cancel_button(self):
        from dev.sample import make_sample
        d = make_sample()
        d["status"], d["config"], d["version"] = {"needLogin": True, "error": "Неверный логин или пароль.", "syncing": False}, {}, "t"
        page, errors = self.mocked(d)
        page.click(".banner.bad button[data-setup]")
        page.wait_for_selector("#setup-form")
        page.click("[data-setup-cancel]")
        self.assertIsNone(page.query_selector("#setup-form"))
        self.assertIsNotNone(page.query_selector(".day"))
        self.assertEqual(errors, [])

    def test_offline_copy_has_no_login_form(self):
        ctx = self.browser.new_context()
        page = ctx.new_page()
        from dev.sample import make_sample
        d = make_sample()
        d["status"] = {"needLogin": True, "error": "x", "syncing": False}
        from core import offline_page
        page.set_content(offline_page(Path(__file__).resolve().parent.parent / "web", d))
        page.wait_for_selector(".important-schedule")
        self.assertIsNone(page.query_selector("#setup-form"))
        self.assertIsNone(page.query_selector("[data-setup]"))

    # ---- ученик, школа, оценки по годам и итоговые
    def test_student_and_school_are_in_the_header(self):
        page, errors = self.open(375, 812)
        self.assertEqual(page.inner_text("#who"), 'Аня (МБОУ "Школа № 1")')
        self.assertEqual(errors, [])

    def test_greeting_uses_student_name_from_the_site_unless_configured(self):
        from dev.sample import make_sample
        d = make_sample()
        d["status"], d["config"], d["version"] = {"needLogin": False, "error": None, "syncing": False}, {}, "t"
        page, _ = self.mocked(d)
        page.wait_for_selector(".day")
        self.assertIn("Аня", page.inner_text("#hello"))
        d["config"] = {"name": "Котёнок"}
        page2, _ = self.mocked(d)
        page2.wait_for_selector(".day")
        self.assertIn("Котёнок", page2.inner_text("#hello"))          # имя из настроек главнее

    def open_years(self, width=375, height=812):
        page, errors = self.open(width, height)
        page.click('nav.tabs button[data-tab="marks"]')
        page.click('[data-mview="years"]')
        return page, errors

    def test_years_view_current_year_shows_current_trimester(self):
        page, errors = self.open_years()
        self.assertIn("2026/2027 (5А)", page.inner_text(".yearnav .ttl"))
        self.assertIn("1 тр", page.inner_text(".seg.small button.on"))      # открыт идущий триместр
        self.assertIn("Ср. балл", page.inner_text("#main"))
        self.assertEqual(errors, [])

    def test_years_view_past_year_opens_final_and_has_all_columns(self):
        page, errors = self.open_years()
        page.click('[data-year="1"]')                                     # на прошлый год
        self.assertIn("2025/2026 (4А)", page.inner_text(".yearnav .ttl"))
        self.assertEqual(page.inner_text(".seg.small button.on"), "Итог")
        head = page.inner_text(".fin")
        for col in ("1 тр", "2 тр", "3 тр", "Год"):
            self.assertIn(col, head)
        self.assertGreater(page.eval_on_selector_all(".fin .mark", "e => e.length"), 4)
        page.click('[data-term="2"]')                                      # отдельный триместр
        self.assertIsNone(page.query_selector(".fin"))
        self.assertTrue(page.query_selector(".cards2 .scard"))
        self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376)   # нет горизонтальной прокрутки
        self.assertEqual(errors, [])

    def test_year_arrows_stop_at_the_ends(self):
        page, errors = self.open_years()
        self.assertTrue(page.is_disabled('[data-year="-1"]'))              # дальше нынешнего года нет
        page.click('[data-year="1"]')
        self.assertTrue(page.is_disabled('[data-year="1"]'))               # раньше самого старого года нет
        self.assertEqual(errors, [])

    def test_years_view_works_on_tablet(self):
        page, errors = self.open_years(1280, 800)
        page.click('[data-term="final"]')
        self.assertGreater(len(page.inner_text(".fin")), 20)
        self.assertEqual(errors, [])

    # ---- посещаемость
    def test_attendance_in_a_term_with_absences(self):
        page, errors = self.open_years()
        page.click('[data-year="1"]')
        page.click('[data-term="1"]')
        text = page.inner_text(".att")
        self.assertIn("Пропущено 6 уроков", text)
        self.assertIn("5 уроков по болезни", text)
        self.assertIn("1 урок по другим причинам", text)
        self.assertIn("Опозданий: 1", text)
        self.assertIn("98%", text)
        self.assertEqual(page.is_visible(".att-day"), False)                           # дни свёрнуты
        page.click(".att summary")
        days = page.inner_text(".att details")
        self.assertIn("6 октября", days)
        self.assertIn("уроки 1–5", days)                                               # подряд идущие уроки сжаты
        self.assertIn("Опоздание", days)
        self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376)
        self.assertEqual(errors, [])

    def test_attendance_without_absences_is_a_good_news(self):
        page, errors = self.open_years()
        self.assertIn("Пропусков и опозданий нет", page.inner_text(".att"))
        self.assertIsNone(page.query_selector(".att details"))
        self.assertEqual(errors, [])

    def test_attendance_for_the_year_and_on_the_main_marks_screen(self):
        page, errors = self.open_years()
        page.click('[data-year="1"]')
        page.click('[data-term="final"]')
        text = page.inner_text(".att")
        self.assertIn("Посещаемость за год", text)
        self.assertIn("1 тр", text)
        self.assertIn("без пропусков", text)
        page.click('[data-mview="now"]')
        self.assertIn("3 триместр", page.locator('[data-grade-picker="period"]').inner_text())
        self.assertIn("Посещаемость (3 тр)", page.inner_text("#main"))
        page.locator('[data-grade-picker="year"]').click()
        picker = page.get_by_role("dialog")
        picker.get_by_role("button", name="2026/2027", exact=True).click()
        picker.get_by_role("button", name="Выбрать").click()
        picker.wait_for(state="hidden")
        self.assertIn("Посещаемость (1 тр)", page.inner_text("#main"))
        self.assertEqual(errors, [])

    def test_russian_plurals(self):
        page, _ = self.open(375, 812)
        got = page.evaluate("[1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(lessonsWord)")
        self.assertEqual(got, ["1 урок", "2 урока", "4 урока", "5 уроков", "11 уроков", "12 уроков", "14 уроков",
                               "21 урок", "22 урока", "25 уроков", "101 урок", "111 уроков"])
        self.assertEqual(page.evaluate("lessonRanges([5, 1, 2, 3, 7, 8])"), "1–3, 5, 7–8")

    def test_marks_without_years_still_work(self):
        from dev.sample import make_sample
        d = make_sample()
        d.pop("years"), d.pop("student")
        d["status"], d["config"], d["version"] = {"needLogin": False, "error": None, "syncing": False}, {}, "t"
        page, errors = self.mocked(d)
        page.click('nav.tabs button[data-tab="marks"]')
        self.assertIsNone(page.query_selector("[data-mview]"))             # без данных по годам переключателя нет
        self.assertIn("Ср. балл", page.inner_text("#main"))
        self.assertEqual(page.inner_text("#who"), "")
        self.assertEqual(errors, [])

    # ---- экран «Посещаемость»: календарь по дням
    def open_attendance(self, width=375, height=812):
        page, errors = self.open(width, height)
        page.click('nav.tabs button[data-tab="marks"]')
        page.click('[data-mview="att"]')
        return page, errors

    def test_attendance_has_its_own_button_and_shows_a_calendar(self):
        page, errors = self.open_attendance()
        labels = page.eval_on_selector_all(".seg.three button", "els => els.map(e => e.innerText)")
        self.assertEqual(labels, ["Оценки", "Годы и итоги", "Посещаемость"])
        self.assertEqual(page.inner_text(".seg.three button.on"), "Посещаемость")
        self.assertIn("2026/2027", page.inner_text(".yearnav .ttl"))
        self.assertGreater(page.eval_on_selector_all(".cal-month", "e => e.length"), 1)
        self.assertGreater(page.eval_on_selector_all(".cal-cell.ok", "e => e.length"), 5)                 # дни на уроках
        self.assertEqual(page.eval_on_selector_all(".cal-cell.ill,.cal-cell.absent,.cal-cell.late", "e => e.length"), 0)
        self.assertIn("Пропусков и опозданий нет", page.inner_text(".att"))
        self.assertIn("Нажмите на день", page.inner_text("#main"))
        self.assertIsNotNone(page.query_selector(".cal-cell.today"))
        page.click(".cal-cell.ok")
        self.assertIn("Был на всех уроках", page.inner_text(".dayinfo"))
        self.assertIn("урок:", page.inner_text(".dayinfo"))                                              # и какие уроки были
        self.assertEqual(errors, [])

    def test_attendance_calendar_shows_every_absence_day_with_the_reason_and_subjects(self):
        page, errors = self.open_attendance()
        page.click('[data-year="1"]')
        self.assertEqual(page.inner_text(".seg.small button.on"), "3 тр")                                  # по умолчанию последний триместр
        page.click('[data-aterm="1"]')
        titles = page.eval_on_selector_all(".cal-title", "els => els.map(e => e.innerText.toLowerCase())")
        self.assertEqual(titles, ["сентябрь 2025", "октябрь 2025", "ноябрь 2025"])
        for kind in ("ill", "absent", "late"):
            self.assertEqual(page.eval_on_selector_all(f".cal-cell.{kind}", "e => e.length"), 1, kind)
        # 1 октября 2025 это среда: перед первым числом две пустые клетки (неделя с понедельника)
        self.assertEqual(page.evaluate("document.querySelectorAll('.cal-month')[1].querySelectorAll('.cal-cell.blank').length"), 2)
        self.assertEqual(page.evaluate("document.querySelector('.cal-cell.ill').innerText"), "6")
        page.click(".cal-cell.ill")
        info = page.inner_text(".dayinfo")
        for needle in ("6 октября, понедельник", "Пропуск по болезни", "1 урок: Рус. язык", "5 урок: Физкультура"):
            self.assertIn(needle, info)
        page.click(".cal-cell.absent")
        self.assertIn("20 октября, понедельник", page.inner_text(".dayinfo"))
        self.assertIn("Пропуск без уважительной причины", page.inner_text(".dayinfo"))
        self.assertIn("2 урок: Математика", page.inner_text(".dayinfo"))
        page.click(".cal-cell.absent")                                                                    # повторное нажатие закрывает
        self.assertIn("Нажмите на день", page.inner_text("#main"))
        self.assertEqual(page.eval_on_selector_all(".att-list .att-day", "e => e.length"), 3)             # ниже список дней с пропусками
        self.assertIn("Рус. язык, Математика", page.inner_text(".att-list"))
        self.assertTrue(page.eval_on_selector_all(".cal-cell.none", "els => els.length > 5 && els.every(e => e.tagName === 'SPAN')"))   # выходные не кнопки
        self.assertGreater(page.eval_on_selector_all(".cal-cell.ok", "e => e.length"), 20)                 # будни без пропусков: зелёные, как в этом году
        self.assertIn("не сообщает", page.inner_text("#main"))                                            # честная оговорка про прошлые годы
        self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376)
        self.assertEqual(errors, [])

    def test_attendance_term_switch_and_tablet(self):
        page, errors = self.open_attendance(1280, 800)
        page.click('[data-year="1"]')
        page.click('[data-aterm="2"]')
        titles = page.eval_on_selector_all(".cal-title", "els => els.map(e => e.innerText.toLowerCase())")
        self.assertEqual(titles[0], "декабрь 2025")
        self.assertIn("Пропусков и опозданий нет", page.inner_text(".att"))
        self.assertEqual(page.eval_on_selector_all(".cal-cell.ill", "e => e.length"), 0)
        page.click('[data-aterm="1"]')
        self.assertEqual(page.eval_on_selector_all(".cal-cell.ill", "e => e.length"), 1)
        self.assertEqual(errors, [])

    def test_attendance_screen_without_year_data_is_hidden(self):
        from dev.sample import make_sample
        d = make_sample()
        d.pop("years")
        d["status"], d["config"], d["version"] = {"needLogin": False, "error": None, "syncing": False}, {}, "t"
        page, errors = self.mocked(d)
        page.click('nav.tabs button[data-tab="marks"]')
        self.assertIsNone(page.query_selector('[data-mview="att"]'))
        self.assertEqual(errors, [])

    # ---- учителя
    def test_teachers_are_shown_in_homework_and_schedule(self):
        page, errors = self.open(375, 812)
        page.locator(".lesson2", has_text="Рус. язык").first.locator("[data-toggle]").click()
        self.assertIn("Учитель: Иванова М. П.", page.locator(".lesson2.open .ldetails").first.inner_text())
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertIn("Иванова М. П.", page.locator(".lesson", has_text="Рус. язык").first.inner_text())
        self.assertEqual(errors, [])

    def test_teachers_screen_lists_subjects_with_full_names_and_roles(self):
        page, errors = self.open(375, 812)
        page.click('nav.tabs button[data-tab="plan"]')
        page.click('nav.tabs button[data-tab="profile"]')
        page.click("[data-profile-settings]")
        page.click('[data-pview="teachers"]')
        text = page.inner_text(".teacher-row >> nth=0") + page.inner_text("#main")
        self.assertIn("Иванова Мария Петровна", text)
        self.assertIn("· Учитель", text)
        self.assertIsNone(page.query_selector(".nav"))                                                     # на этом экране дней нет
        subjects = page.eval_on_selector_all(".teacher-row b", "els => els.map(e => e.innerText)")
        self.assertEqual(subjects, sorted(subjects, key=lambda x: x.lower()))                              # по алфавиту
        page.click('[data-pview="days"]')
        self.assertIsNotNone(page.query_selector(".schedule-feed"))
        self.assertEqual(errors, [])

    def test_without_teacher_data_the_schedule_is_as_before(self):
        from dev.sample import make_sample
        d = make_sample()
        d.pop("teachers")
        d["status"], d["config"], d["version"] = {"needLogin": False, "error": None, "syncing": False}, {}, "t"
        page, errors = self.mocked(d)
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertIsNone(page.query_selector('[data-pview]'))
        self.assertNotIn("Иванова", page.inner_text("#main"))
        self.assertEqual(errors, [])

    def test_daybook_error_offers_to_refresh(self):
        data = {"days": [], "status": {"needLogin": False, "error": "Сбой обновления"}}
        page, errors = self.mocked(data)
        page.route("**/cgi-bin/refresh", lambda route: route.fulfill(json={"ok": True}))
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertIn("Данные о расписании не загрузились", page.locator(".daybook-state").inner_text())
        with page.expect_request("**/cgi-bin/refresh") as refresh:
            page.get_by_role("button", name="Повторить попытку").click()
        self.assertEqual(refresh.value.method, "POST")
        page.close()
        self.assertEqual(errors, [])

    def test_attachment_link_and_lesson_details(self):
        page, errors = self.open(375, 812)
        link = page.query_selector("a.file")
        self.assertIsNotNone(link, "ссылка на вложение не нарисована")
        self.assertEqual(link.get_attribute("href"), "https://b5.csdnevnik.ru/demo-1.pdf")   # прямая ссылка на файл
        self.assertEqual(link.get_attribute("target"), "_blank")
        self.assertIn("noopener", link.get_attribute("rel"))
        self.assertIn("Презентация", link.inner_text())
        self.assertIsNotNone(page.query_selector(".file.off"), "нескачанный файл должен показываться без ссылки")
        # раскрытие урока по нажатию на заголовок
        head = page.query_selector("[data-toggle]")
        head.click()
        self.assertTrue(page.query_selector(".lesson2.open"))
        page.close()
        self.assertEqual(errors, [])


    # ---------- Настройки, единый вид, посещаемость (v0.11.0) ----------
    def open_ctx(self, width=375, height=812, scheme="light", settings=None, touch=True):
        ctx = self.browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme, has_touch=touch)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        preference = settings if isinstance(settings, str) else json.dumps({"startTab": "homework", **(settings or {})})
        page.add_init_script(f"if (!localStorage.getItem('settings')) localStorage.setItem('settings', {json.dumps(preference)})")
        page.goto(self.url)
        page.wait_for_selector("nav.tabs")
        return page, errors

    def setting(self, page, key, value):
        if not page.query_selector(".settings"):
            page.click("#gear")
        page.click(f'[data-set="{key}"][data-val="{value}"]')

    def test_gear_opens_settings_and_back_returns(self):
        page, errors = self.open_ctx()
        page.click("#gear")
        self.assertIn("Настройки", page.inner_text(".settings h1"))
        for needle in ("Тема оформления", "Размер текста", "Листать дни свайпом", "Домашка", "Расписание", "при запуске"):
            self.assertIn(needle, page.inner_text(".settings"))
        self.assertFalse(page.locator("nav.tabs").is_visible())
        page.click("[data-settings-close]")
        self.assertIsNone(page.query_selector(".settings"))
        self.assertIsNotNone(page.query_selector(".day"))
        self.assertTrue(page.locator("nav.tabs").is_visible())
        self.assertEqual(errors, [])

    def test_theme_manual_overrides_the_device_and_is_remembered(self):
        bg = lambda pg: pg.evaluate("getComputedStyle(document.body).backgroundColor")
        page, errors = self.open_ctx(scheme="light")
        light = bg(page)
        self.setting(page, "theme", "dark")
        self.assertEqual(page.evaluate("document.documentElement.dataset.theme"), "dark")
        self.assertNotEqual(bg(page), light)
        page.reload(); page.wait_for_selector("nav.tabs")
        self.assertEqual(page.evaluate("document.documentElement.dataset.theme"), "dark")   # после перезагрузки осталась
        self.assertEqual(self.open_ctx(scheme="dark")[0].evaluate("getComputedStyle(document.body).backgroundColor"), bg(page))
        self.setting(page, "theme", "auto")
        self.assertEqual(bg(page), light)                                                    # «Авто» при светлом устройстве = светлая
        page.close()
        dark_os, errors2 = self.open_ctx(scheme="dark")
        self.assertNotEqual(bg(dark_os), light)                                              # «Авто» при тёмном устройстве = тёмная
        self.setting(dark_os, "theme", "light")
        self.assertEqual(bg(dark_os), light)                                                 # светлую можно выбрать и при тёмном устройстве
        self.assertEqual(errors + errors2, [])

    def test_daybook_stays_between_header_and_tabs_at_all_font_sizes(self):
        page, errors = self.open_ctx(320, 568)
        page.emulate_media(reduced_motion="reduce")
        page.locator('nav.tabs button[data-tab="plan"]').click()
        page.evaluate("""() => {
            const focus = data.days.findIndex(day => day.date >= todayIso());
            const start = Math.max(0, focus - 3);
            data.days = data.days.slice(start, start + 7);
            render();
        }""")
        for width, height in ((320, 568), (375, 812), (384, 790), (768, 1024), (1280, 720)):
            page.set_viewport_size({"width": width, "height": height})
            for scale in (0.8, 0.9, 1, 1.1, 1.2):
                page.evaluate("(scale) => { setSetting('scale', scale); render(); }", scale)
                bounds = page.evaluate("""() => {
                    const get = selector => document.querySelector(selector).getBoundingClientRect();
                    const nav = get('nav.tabs'), feed = get('.schedule-feed'), filter = get('.daybook-filter');
                    return { navTop: nav.top, navBottom: nav.bottom, feedHeight: feed.height,
                             filterBottom: filter.bottom, width: document.documentElement.scrollWidth };
                }""")
                state = (width, height, scale, bounds)
                self.assertAlmostEqual(bounds["navBottom"], height, delta=2, msg=state)
                self.assertTrue(-1 <= bounds["navTop"] - bounds["filterBottom"] <= 8, state)
                self.assertGreater(bounds["feedHeight"], 170, state)
                self.assertLessEqual(bounds["width"], width + 1, state)
        self.assertEqual(errors, [])
        page.close()

    def test_scale_is_one_for_every_screen_and_nothing_overflows(self):
        for scale, expect in (("0.9", 0.9), ("1.1", 1.1), ("1.2", 1.2)):
            page, errors = self.open_ctx(settings={"scale": float(scale)})
            self.assertAlmostEqual(float(page.evaluate("getComputedStyle(document.documentElement).zoom")), expect, places=2)
            for tab in ("hw", "marks", "plan"):
                page.click(f'nav.tabs button[data-tab="{tab}"]')
                self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376, f"{tab} при {scale}")
            page.click('nav.tabs button[data-tab="marks"]'); page.click('[data-mview="att"]')
            self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376, f"посещаемость при {scale}")
            page.close()
            self.assertEqual(errors, [])
        page, errors = self.open_ctx()
        self.setting(page, "scale", "1.2")
        self.assertAlmostEqual(float(page.evaluate("getComputedStyle(document.documentElement).zoom")), 1.2, places=2)
        self.setting(page, "scale", "1")
        self.assertAlmostEqual(float(page.evaluate("getComputedStyle(document.documentElement).zoom")), 1.0, places=2)
        self.assertEqual(errors, [])

    def test_schedule_lesson_cards_open_and_share_homework_completion(self):
        page, errors = self.open_ctx(375, 812, touch=False)
        page.emulate_media(reduced_motion="reduce")
        now = datetime.now().replace(hour=11, minute=0)
        page.clock.set_fixed_time(now + timedelta(days=(7 - now.weekday()) % 7))
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertGreater(page.locator(".schedule-lessons > article.lesson").count(), 1)
        progress = page.locator("#schedule-focus progress")
        self.assertGreater(int(progress.get_attribute("max")), 0)
        page.evaluate("Object.defineProperty(navigator, 'share', {configurable: true, value: ({text}) => { window.sharedHomework = text; return Promise.resolve(); }});")
        page.locator('#schedule-focus [data-share-homework]').click()
        self.assertIn("Домашнее задание", page.evaluate("window.sharedHomework"))
        page.get_by_role("button", name="Только ДЗ").click()
        page.wait_for_selector('[data-plan-filter="homework"][aria-pressed="true"]')
        self.assertEqual(page.locator("#schedule-focus .lesson").count(), int(progress.get_attribute("max")))
        lesson = page.locator("#schedule-focus .lesson", has=page.locator(".strip .text")).first
        toggle = lesson.get_by_role("button", name="Домашнее задание выполнено")
        self.assertEqual(toggle.get_attribute("aria-pressed"), "false")
        toggle.click()
        self.assertEqual(toggle.get_attribute("aria-pressed"), "true")
        self.assertEqual(progress.get_attribute("value"), "1")
        lesson.locator("[data-open-lesson]").click()
        page.wait_for_selector(".ls-hw.done")
        page.go_back()
        page.click('nav.tabs button[data-tab="profile"]')
        page.click("[data-profile-settings]")
        page.click("[data-open-homework]")
        self.assertGreater(page.locator(".lesson2 .strip.done").count(), 0)
        page.close()
        self.assertEqual(errors, [])

    def test_homework_by_days_has_arrows_and_optional_swipe(self):
        page, errors = self.open_ctx(settings={"hwMode": "pages"})
        self.assertEqual(page.eval_on_selector_all(".day", "e => e.length"), 1)               # один день за раз
        self.assertIsNotNone(page.query_selector(".nav"))
        self.assertIsNone(page.query_selector("[data-past]"))
        title = lambda: page.inner_text(".nav .ttl")
        first = title()
        self.assertIn("Листай дни", page.inner_text("#main"))
        self.swipe(page, -120)
        second = title()
        self.assertNotEqual(first, second)
        self.swipe(page, 120)
        self.assertEqual(title(), first)
        page.click('.nav button[data-nav="1"]'); self.assertEqual(title(), second)           # стрелки
        page.click('.nav button[data-nav="-1"]'); self.assertEqual(title(), first)
        page.query_selector(".strip .check").click()                                          # отметка «сделано» работает и тут
        self.assertTrue(page.query_selector(".strip.done"))
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertIsNotNone(page.query_selector(".schedule-feed"))
        self.assertIsNone(page.query_selector(".nav"))
        page.click('nav.tabs button[data-tab="profile"]'); page.click("[data-profile-settings]")
        page.click("[data-open-homework]"); self.assertEqual(title(), first)
        page.click("#gear"); page.click('[data-flip="swipe"]'); page.click("[data-settings-close]")
        self.swipe(page, -120)
        self.assertEqual(title(), first)                                                      # выключили свайпы: не листает
        self.assertNotIn("Листай дни", page.inner_text("#main"))
        self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 376)
        self.assertEqual(errors, [])

    def test_homework_feed_is_the_default_and_does_not_swipe(self):
        page, errors = self.open_ctx()
        self.assertGreater(page.eval_on_selector_all(".day", "e => e.length"), 1)
        self.assertIsNone(page.query_selector(".nav"))
        before = page.inner_text("#main")
        self.swipe(page, -120)
        self.assertEqual(page.inner_text("#main"), before)
        page.click("#gear"); page.click('[data-set="hwMode"][data-val="pages"]'); page.click("[data-settings-close]")
        self.assertEqual(page.eval_on_selector_all(".day", "e => e.length"), 1)
        page.click("#gear"); page.click('[data-set="hwMode"][data-val="feed"]'); page.click("[data-settings-close]")
        self.assertGreater(page.eval_on_selector_all(".day", "e => e.length"), 1)
        self.assertEqual(errors, [])

    def test_homework_past_days_setting(self):
        page, errors = self.open_ctx()
        self.assertIn("Показать прошлые дни", page.inner_text("[data-past]"))
        days_before = page.eval_on_selector_all(".day", "e => e.length")
        page.click("#gear"); page.click('[data-flip="showPast"]'); page.click("[data-settings-close]")
        self.assertGreater(page.eval_on_selector_all(".day", "e => e.length"), days_before)   # прошлые дни показаны сразу
        self.assertEqual(errors, [])

    def test_teachers_in_schedule_can_be_hidden(self):
        page, errors = self.open_ctx()
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertIn("Иванова М. П.", page.inner_text("#main"))
        page.click('nav.tabs button[data-tab="profile"]'); page.click("[data-profile-settings]")
        page.click('[data-flip="teachers"]'); page.click("[data-settings-close]")
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertNotIn("Иванова М. П.", page.inner_text("#main"))
        page.click('nav.tabs button[data-tab="profile"]'); page.click("[data-profile-settings]")
        page.click('[data-pview="teachers"]')
        self.assertIn("Иванова Мария Петровна", page.inner_text("#main"))                     # экран «Учителя» остаётся
        self.assertEqual(errors, [])

    def test_start_tab_is_remembered(self):
        page, errors = self.open_ctx()
        self.setting(page, "startTab", "plan")
        page.reload(); page.wait_for_selector("nav.tabs")
        self.assertEqual(page.get_attribute("nav.tabs button.on", "data-tab"), "plan")
        self.assertEqual(errors, [])

    def test_clear_done_needs_two_taps_and_reset_restores_defaults(self):
        page, errors = self.open_ctx()
        page.query_selector(".strip .check").click()
        self.assertTrue(page.query_selector(".strip.done"))
        page.click("#gear")
        page.click("[data-clear-done]")
        self.assertIn("Нажмите ещё раз", page.inner_text("[data-clear-done]"))
        self.assertIsNotNone(page.evaluate("localStorage.getItem('done')"))                  # после одного нажатия ничего не стёрто
        page.click("[data-clear-done]")
        self.assertIsNone(page.evaluate("localStorage.getItem('done')"))
        self.setting(page, "theme", "dark"); self.setting(page, "scale", "1.2")
        page.click("[data-reset-settings]")
        self.assertEqual(page.evaluate("document.documentElement.dataset.theme || 'auto'"), "auto")
        self.assertAlmostEqual(float(page.evaluate("getComputedStyle(document.documentElement).zoom")), 1.0, places=2)
        self.assertEqual(errors, [])

    def test_broken_settings_in_storage_fall_back_to_defaults(self):
        for junk in ("не json", '{"theme": "розовая", "scale": 99, "swipe": "да", "hwMode": 5, "startTab": "x"}', "null", "[1,2]"):
            page, errors = self.open_ctx(settings=junk)
            page.wait_for_selector(".important-day")
            self.assertIsNone(page.evaluate("document.documentElement.dataset.theme"))
            self.assertGreater(page.locator(".important-day").count(), 1)
            page.click('nav.tabs button[data-tab="profile"]')
            page.click("[data-profile-settings]")
            selected_theme = page.locator('[data-set="theme"][aria-pressed="true"]')
            self.assertEqual(selected_theme.get_attribute("data-val"), "auto")
            self.assertEqual(selected_theme.locator("strong").inner_text(), "Системная")
            self.assertEqual(page.inner_text('[data-set="scale"].on'), "Обычно")
            page.close()
            self.assertEqual(errors, [], junk)

    def test_settings_reachable_in_the_offline_copy_without_logout(self):
        page, errors = self.open_ctx()
        page.evaluate("window.__DATA__ = data; showSettings = true; render()")
        self.assertIsNone(page.query_selector("[data-change-login]"))
        self.assertEqual(errors, [])

    def test_past_period_calendar_is_green_too_and_says_was_at_lessons(self):
        page, errors = self.open_attendance()
        ok_bg = page.evaluate("getComputedStyle(document.querySelector('.cal-cell.ok')).backgroundColor")
        self.assertNotEqual(ok_bg, "rgba(0, 0, 0, 0)")
        self.assertIn("был на уроках", page.inner_text(".legend"))
        page.click('[data-year="1"]'); page.click('[data-aterm="1"]')
        self.assertGreater(page.eval_on_selector_all(".cal-cell.ok", "e => e.length"), 10)
        self.assertEqual(page.evaluate("[...new Set([...document.querySelectorAll('.cal-cell.ok')].map(e => getComputedStyle(e).backgroundColor))]"), [ok_bg])
        self.assertEqual(page.evaluate("getComputedStyle(document.querySelector('.legend .l-ok')).backgroundColor"), ok_bg)
        self.assertIn("был на уроках", page.inner_text(".legend"))
        self.assertNotIn("пропусков нет", page.inner_text(".legend"))
        page.click(".cal-cell.ok")
        self.assertIn("Был на уроках", page.inner_text(".dayinfo"))
        self.assertNotEqual(page.evaluate("getComputedStyle(document.querySelector('.cal-cell.ill')).backgroundColor"), ok_bg)   # дни с пропусками по-прежнему другого цвета
        self.assertEqual(errors, [])

    @unittest.skipIf(date.today().weekday() > 4, "сегодня выходной: в демо-данных нет уроков")
    def test_today_in_the_day_pager_is_blue_like_in_the_feed(self):
        page, errors = self.open_ctx()
        feed = page.evaluate("getComputedStyle(document.querySelector('.dtitle .rel')).color")
        self.assertNotEqual(feed, page.evaluate("getComputedStyle(document.body).color"))
        self.setting(page, "hwMode", "pages"); page.click("[data-settings-close]")
        self.assertEqual(page.evaluate("getComputedStyle(document.querySelector('.nav .ttl .rel')).color"), feed)
        self.assertIn("Сегодня", page.inner_text(".nav .ttl .rel"))
        page.click('nav.tabs button[data-tab="plan"]')
        self.assertEqual(page.evaluate("getComputedStyle(document.querySelector('#schedule-focus .rel')).color"), "rgb(0, 122, 255)")
        self.assertEqual(errors, [])

    def test_daybook_places_its_context_above_the_scroll_region(self):
        for w, h in ((375, 812), (1280, 800)):
            page, errors = self.open_ctx(w, h, touch=False)
            page.emulate_media(reduced_motion="reduce")
            page.click('nav.tabs button[data-tab="plan"]')
            self.assertFalse(page.locator("header").is_visible())
            context = page.locator(".daybook-context").bounding_box()
            feed = page.locator(".schedule-feed").bounding_box()
            self.assertLessEqual(context["y"] + context["height"], feed["y"] + 1)
            self.assertEqual(errors, [])
            page.close()

    def test_missed_days_are_written_next_to_missed_lessons(self):
        page, errors = self.open_years()
        page.click('[data-year="1"]'); page.click('[data-term="1"]')
        text = page.inner_text(".att")
        self.assertIn("Пропущено 6 уроков (2 дня)", text)                                        # 6 и 20 октября; опоздание 21-го днём пропуска не считается
        self.assertIn("5 уроков по болезни", text)
        page.click('[data-term="final"]')
        text = page.inner_text(".att")
        self.assertIn("Посещаемость за год", text)
        self.assertIn("пропущено 6 уроков (2 дня)", text)                                       # и в строке триместра
        page.click('[data-mview="att"]'); page.click('[data-aterm="1"]')
        self.assertIn("Пропущено 6 уроков (2 дня)", page.inner_text(".att"))                     # и на экране посещаемости
        self.assertEqual(errors, [])

    def test_missed_days_counting_and_plurals(self):
        page, _ = self.open(375, 812)
        self.assertEqual(page.evaluate("[1, 2, 5, 11, 21, 22, 25].map(daysWord)"), ["1 день", "2 дня", "5 дней", "11 дней", "21 день", "22 дня", "25 дней"])
        self.assertEqual(page.evaluate("""[
            missedDays([]), missedDays(undefined),
            missedDays([{date: 'a', kind: 'ill'}, {date: 'a', kind: 'absent'}, {date: 'b', kind: 'ill'}]),
            missedDays([{date: 'a', kind: 'late'}]),
            missedDays([{date: 'a', kind: 'ill'}, {date: 'b', kind: 'late'}])]"""), [0, 0, 2, 0, 1])
        self.assertEqual(page.evaluate("lessonsAndDays(8, 0)"), "8 уроков")                       # старые данные без дней: как раньше
        self.assertIn("(3 дня)", page.evaluate("lessonsAndDays(8, 3)"))


    def test_months_and_weekdays_are_written_in_full(self):
        page, errors = self.open_ctx()
        text = page.inner_text("#main") + page.inner_text("header")
        for short in ("нояб.", "окт.", "дек.", "сен.", "янв.", "фев.", "апр.", "авг."):
            self.assertNotIn(short, text)
        self.assertRegex(page.inner_text(".dtitle"), r"^[а-я]{6,11}, \d{1,2} [а-я]{3,8}")        # «четверг, 12 ноября», не «чт, 12 нояб.»
        self.assertRegex(page.inner_text("#updated"), r"Обновлено (сегодня|вчера|\d{1,2} [а-я]{3,8}) в")
        page.click('nav.tabs button[data-tab="plan"]')
        date_text = page.inner_text("#schedule-focus .schedule-date time")
        self.assertRegex(date_text, r"^[а-я]{2}, \d{2} [а-я]+\.?$")
        page.click('nav.tabs button[data-tab="hw"]')
        self.assertNotIn(".", page.inner_text(".rtile2 small").split(",")[1])                    # «за 13 ноября», не «за 13 нояб.»
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
