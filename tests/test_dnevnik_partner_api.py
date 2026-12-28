"""Формат документированного API проверяется с подставным HTTP-клиентом."""

import io
import json
import urllib.error
import unittest
from datetime import date
from unittest.mock import Mock

from tools.dnevnik_partner_api import API_ORIGIN, NoRedirect, PartnerAPI, PartnerError


class PartnerAPITests(unittest.TestCase):
    def setUp(self):
        self.api = PartnerAPI()
        self.api.opener = Mock()

    def respond(self, obj):
        payload = json.dumps(obj).encode()
        self.api.opener.open.side_effect = lambda *args, **kwargs: io.BytesIO(payload)

    def request(self):
        return self.api.opener.open.call_args.args[0]

    def test_code_exchange_and_refresh_use_documented_names(self):
        self.respond({"accessToken": "synthetic-access", "refreshToken": "synthetic-refresh",
                      "expiresIn": 120, "scope": "CommonInfo, EducationalInfo"})
        result = self.api.exchange_code("fixture-id", "fixture-secret", "fixture-code")
        self.assertEqual(self.request().full_url, API_ORIGIN + "/v2/authorizations")
        self.assertEqual(json.loads(self.request().data), {"client_id": "fixture-id", "client_secret": "fixture-secret",
                                                           "grant_type": "AuthorizationCode", "code": "fixture-code"})
        self.assertNotIn("synthetic-access", repr(result))
        self.assertEqual(result.scope, ("CommonInfo", "EducationalInfo"))
        self.api.refresh("fixture-id", "fixture-secret", result.refresh_token)
        self.assertEqual(json.loads(self.request().data)["grant_type"], "RefreshToken")
        self.assertEqual(json.loads(self.request().data)["refreshToken"], "synthetic-refresh")

    def test_school_requests_use_the_access_token_header(self):
        self.respond([])
        dates = date(2026, 9, 1), date(2026, 9, 7)
        for method, route in [
            (self.api.marks, "/v2/persons/1/schools/2/marks/"),
            (self.api.schedule, "/v2/persons/1/groups/2/schedules?"),
            (self.api.homework, "/v2/persons/1/school/2/homeworks?"),
        ]:
            with self.subTest(method=method):
                method("synthetic-access", 1, 2, *dates)
                req = self.request()
                self.assertTrue(req.full_url.startswith(API_ORIGIN + route))
                self.assertNotIn("synthetic-access", req.full_url)
                self.assertEqual(req.get_header("Access-token"), "synthetic-access")

    def test_redirect_is_disabled_and_provider_error_is_safe(self):
        self.assertIsNone(NoRedirect().redirect_request(None, None, 302, "", {}, "https://outside.example"))
        self.api.opener.open.side_effect = urllib.error.HTTPError(
            API_ORIGIN + "/v2/authorizations", 401, "fixture-secret", None, io.BytesIO(b"private"))
        with self.assertRaisesRegex(PartnerError, r"\(401\)\.$") as error:
            self.api.exchange_code("fixture-id", "fixture-secret", "fixture-code")
        self.assertNotIn("fixture", str(error.exception))

    def test_rejects_bad_token_and_invalid_identifiers_without_network(self):
        dates = date(2026, 9, 1), date(2026, 9, 7)
        with self.assertRaises(ValueError):
            self.api.schedule("fixture", "1/2", 2, *dates)
        with self.assertRaises(PartnerError):
            self.api.schedule("invalid\nheader", 1, 2, *dates)
        self.api.opener.open.assert_not_called()
