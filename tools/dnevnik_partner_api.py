"""Экспериментальный клиент документированного API Дневник.ру для зарегистрированного приложения.

Вход приложения и его токены проверяются отдельно от рабочего дневника.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import date

API_ORIGIN = "https://api.dnevnik.ru"
MAX_RESPONSE = 2 * 1024 * 1024


class PartnerError(Exception):
    """Понятная ошибка без ответа сервиса, кода входа или токена."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass(frozen=True)
class Authorization:
    access_token: str = field(repr=False)
    refresh_token: str = field(repr=False)
    expires_in: int
    scope: tuple[str, ...]


def token_value(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 8192 or not all(33 <= ord(c) <= 126 for c in value):
        raise PartnerError("API вернул неподходящий токен.")
    return value


def positive_id(value):
    value = str(value)
    if not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= 2**63 - 1:
        raise ValueError("Ожидается числовой идентификатор Дневник.ру.")
    return value


def period(start, end):
    if type(start) is not date or type(end) is not date or start > end:
        raise ValueError("Укажите начало и конец периода в порядке дат.")
    return [d.isoformat() + "T00:00:00" for d in (start, end)]


class PartnerAPI:
    def __init__(self):
        self.opener = urllib.request.build_opener(NoRedirect)

    def request(self, path, *, query=None, token=None, body=None):
        if not path.startswith("/v2/"):
            raise ValueError("Ожидается путь партнёрского API v2.")
        url = API_ORIGIN + path
        if query:
            url += "?" + urllib.parse.urlencode(query)
        headers = {"Accept": "application/json"}
        if token is not None:
            headers["Access-Token"] = token_value(token)
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(url, headers=headers, data=data)
        try:
            with self.opener.open(request, timeout=12) as response:
                raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                raise PartnerError("Ответ API слишком большой.")
            return json.loads(raw)
        except urllib.error.HTTPError as error:
            status = error.code
            error.close()
            raise PartnerError(f"Дневник.ру отклонил запрос API ({status}).") from None
        except (OSError, ValueError):
            raise PartnerError("Не удалось получить ответ партнёрского API Дневник.ру.") from None

    def _authorize(self, client_id, client_secret, **grant):
        payload = self.request("/v2/authorizations", body={
            "client_id": client_id, "client_secret": client_secret, **grant,
        })
        if not isinstance(payload, dict) or type(payload.get("expiresIn")) is not int or payload["expiresIn"] <= 0:
            raise PartnerError("API вернул неподходящий срок действия токена.")
        scopes = payload.get("scope")
        if not isinstance(scopes, str) or not scopes.strip():
            raise PartnerError("API не сообщил права приложения.")
        return Authorization(token_value(payload.get("accessToken")), token_value(payload.get("refreshToken")),
                             payload["expiresIn"], tuple(part.strip() for part in scopes.split(",") if part.strip()))

    def exchange_code(self, client_id, client_secret, code):
        return self._authorize(client_id, client_secret, grant_type="AuthorizationCode", code=token_value(code))

    def refresh(self, client_id, client_secret, refresh_token):
        return self._authorize(client_id, client_secret, grant_type="RefreshToken",
                               refreshToken=token_value(refresh_token))

    def marks(self, token, person, school, start, end):
        start, end = [urllib.parse.quote(value, safe="") for value in period(start, end)]
        return self.request(f"/v2/persons/{positive_id(person)}/schools/{positive_id(school)}/marks/{start}/{end}",
                            token=token)

    def schedule(self, token, person, group, start, end):
        start, end = period(start, end)
        return self.request(f"/v2/persons/{positive_id(person)}/groups/{positive_id(group)}/schedules",
                            token=token, query={"startDate": start, "endDate": end})

    def homework(self, token, person, school, start, end):
        start, end = period(start, end)
        return self.request(f"/v2/persons/{positive_id(person)}/school/{positive_id(school)}/homeworks",
                            token=token, query={"startDate": start, "endDate": end})
