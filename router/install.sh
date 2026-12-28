#!/bin/sh
# Установка и обновление «Мой дневник» на роутере с OpenWrt прямо из приватного репозитория GitHub.
#
# Установка на роутер (по SSH), одна команда:
#   wget -qO- https://raw.githubusercontent.com/Rombaldo/dnevnik-OpenWRT/main/router/install.sh | sh
# (если репозиторий приватный, нужен токен GitHub только на чтение: файл /root/.dnevnik-token и ключ
#  --header="Authorization: Bearer $(cat /root/.dnevnik-token)" в wget)
#
# Выбор: с пунктом «Службы → Дневник» в веб-интерфейсе LuCI или без него.
#   без LuCI (по умолчанию):  wget -qO- https://raw.githubusercontent.com/Rombaldo/dnevnik-OpenWRT/main/router/install.sh | sh
#   с LuCI:                   wget -qO- https://raw.githubusercontent.com/Rombaldo/dnevnik-OpenWRT/main/router/install.sh | sh -s -- --luci
#   убрать страницу LuCI:     ... | sh -s -- --no-luci
#   с уведомлениями:          ... | sh -s -- --push       (ставит модуль для отправки уведомлений, включаются на телефоне в ⚙)
#   с выходом в интернет:     ... | sh -s -- --remote     (после установки запускает router/remote.sh: Tailscale и постоянный адрес
#                                                          для семьи; нужен пароль семьи, без него в интернет не выставляет;
#                                                          ключи можно сочетать: sh -s -- --luci --remote)
# Если страница LuCI уже стоит, при обновлении без ключей она тоже обновляется.
#
# Обновление до последней версии:   sh /root/dnevnik/router/install.sh
# Конкретная версия:                REF=v0.5.0 sh /root/dnevnik/router/install.sh
#
# Ваши данные (вход, история, config.json) при установке и обновлении не трогаются.
# Для проверки без GitHub: SRC_TARBALL=/tmp/архив.tar.gz sh install.sh
set -e
umask 022

APP=/root/dnevnik
WWW=/tmp/dnevnik-www
TOKEN_FILE=/root/.dnevnik-token
# Для управления версиями эта метка сохраняется и при откате.
# DNEVNIK_LUCI_RELEASES
RELEASE_SHA256="${DNEVNIK_RELEASE_SHA256:-}"
TMP=""
PREVIOUS=0
# Репозиторий и версия не запоминаются: берётся имя из этого скрипта, если не задано REPO=... и REF=... при запуске
REPO="${REPO:-Rombaldo/dz-OpenWRT}"
REF="${REF:-main}"

LUCI=auto
REMOTE=0
PUSH=0
for arg in "$@"; do
    case "$arg" in
        --luci) LUCI=1 ;;
        --no-luci) LUCI=0 ;;
        --remote) REMOTE=1 ;;
        --push) PUSH=1 ;;
        *) echo "ОШИБКА: неизвестный ключ $arg (бывают --luci, --no-luci, --remote и --push)" >&2; exit 2 ;;
    esac
done

say() { echo "==> $*"; }
die() { echo "ОШИБКА: $*" >&2; exit 1; }

cleanup() {
    result=$?
    trap - EXIT
    if [ "$result" -ne 0 ] && [ "$PREVIOUS" = "1" ]; then
        if rm -rf "$APP/web" "$APP/router" "$APP/luci" && tar xf "$TMP/previous.tar" -C "$APP"; then
            cp "$APP/router/dnevnik.init" /etc/init.d/dnevnik && chmod 755 /etc/init.d/dnevnik || true
            [ "$LUCI" != "1" ] || sh "$APP/router/luci.sh" install >/dev/null 2>&1 || true
            if /etc/init.d/dnevnik restart >/dev/null 2>&1; then
                say "Восстановлена версия $OLD."
            else
                echo "ОШИБКА: прежние файлы восстановлены, но служба не запустилась." >&2
            fi
        else
            echo "ОШИБКА: не удалось восстановить прежние файлы. Копия: $TMP/previous.tar" >&2
            exit "$result"
        fi
    fi
    [ -z "$TMP" ] || rm -rf "$TMP"
    exit "$result"
}
trap cleanup EXIT

# >>> netlib
PROXY_HP="${DNEVNIK_PROXY:-127.0.0.1:7890}"
NETLIB_SET_PROXY=0

proxy_listening() { netstat -ltn 2>/dev/null | grep -q ":${PROXY_HP##*:} "; }
proxy_in_env() { [ -n "${https_proxy}${HTTPS_PROXY}${http_proxy}${HTTP_PROXY}" ]; }
use_proxy() {
    https_proxy="http://$PROXY_HP"; http_proxy="http://$PROXY_HP"; HTTPS_PROXY="http://$PROXY_HP"; HTTP_PROXY="http://$PROXY_HP"
    export https_proxy http_proxy HTTPS_PROXY HTTP_PROXY
    NETLIB_SET_PROXY=1
}
# Убрать прокси, который подставили мы (чужой, заданный человеком, не трогаем): дальше скрипт ходит как обычно.
drop_proxy() {
    [ "$NETLIB_SET_PROXY" = "1" ] || return 0
    unset https_proxy http_proxy HTTPS_PROXY HTTP_PROXY
    NETLIB_SET_PROXY=0
}
# net_try КОМАНДА…: выполняет команду; если прямой доступ не вышел, а на роутере слушает прокси, повторяет через него.
net_try() {
    "$@" && return 0
    if proxy_in_env || ! proxy_listening; then return 1; fi
    echo "!!  Прямое подключение не получилось. На роутере работает прокси ($PROXY_HP): повторяю через него (только для этой установки, настройки роутера не меняются)."
    use_proxy
    "$@"
}
# Запрос к самому роутеру всегда напрямую: прокси из окружения для 127.0.0.1 не годится.
local_get() { ( unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY all_proxy ALL_PROXY; wget -q -T 3 -O /dev/null "$1" 2>/dev/null ); }
# Адрес роутера в домашней сети. Сначала то, что роутер реально получил (работает и когда адрес выдан по DHCP), потом настройка.
lan_ip() {
    ip=$(ubus call network.interface.lan status 2>/dev/null | jsonfilter -e '@["ipv4-address"][0].address' 2>/dev/null) || ip=""
    [ -n "$ip" ] || ip=$(uci -q get network.lan.ipaddr 2>/dev/null | cut -d/ -f1) || ip=""
    echo "$ip"
}
# name_resolves ИМЯ АДРЕС: DNS роутера отдаёт для имени именно этот адрес. Без известного адреса проверить нечего: ответ «нет».
name_resolves() { [ -n "$2" ] && nslookup "$1" 127.0.0.1 2>/dev/null | grep -qwF "$2"; }
# <<< netlib

[ "$(id -u)" = "0" ] || die "запускайте от root"
[ -f /etc/openwrt_release ] || die "это не OpenWrt"
OLD=$(cat "$APP/VERSION" 2>/dev/null || echo "нет")
FIRST_INSTALL=""
if [ ! -f "$APP/VERSION" ]; then FIRST_INSTALL=--first-install; fi

# Раздел с программой может быть на ext4 или сжатом overlay. Измеряем на самом устройстве.
free_app_kb() { df -k /root 2>/dev/null | awk 'NF >= 5 && $(NF-2) ~ /^[0-9]+$/ {print $(NF-2)}'; }
FREE_BEFORE=$(free_app_kb) || FREE_BEFORE=""
if [ "$LUCI" = "auto" ]; then   # без ключей: раз страница LuCI уже стоит, она обновляется вместе с программой
    if [ -f /www/luci-static/resources/view/dnevnik/status.js ]; then LUCI=1; else LUCI=0; fi
fi

# 1. Python и нужные модули
say "Проверяю Python…"
PKGS="python3-light python3-openssl python3-urllib python3-email python3-codecs"
if command -v apk >/dev/null 2>&1; then
    MISSING=""
    for p in $PKGS; do apk info -e "$p" >/dev/null 2>&1 || MISSING="$MISSING $p"; done
    if [ -n "$MISSING" ]; then say "Ставлю пакеты:$MISSING"; net_try sh -c 'apk update >/dev/null 2>&1' || true; net_try apk add $MISSING || die "не удалось поставить$MISSING. Если связь с GitHub и репозиторием пакетов закрыта оператором (так бывает у мобильного интернета), а на роутере работает прокси (SSClash/Clash), запустите установку через него: https_proxy=http://127.0.0.1:7890 sh install.sh"; fi
elif command -v opkg >/dev/null 2>&1; then
    MISSING=""
    for p in $PKGS; do opkg list-installed 2>/dev/null | grep -q "^$p " || MISSING="$MISSING $p"; done
    if [ -n "$MISSING" ]; then say "Ставлю пакеты:$MISSING"; net_try sh -c 'opkg update >/dev/null 2>&1' || true; net_try opkg install $MISSING || die "не удалось поставить$MISSING. Если связь с GitHub и репозиторием пакетов закрыта оператором (так бывает у мобильного интернета), а на роутере работает прокси (SSClash/Clash), запустите установку через него: https_proxy=http://127.0.0.1:7890 sh install.sh"; fi
else
    die "не нашёл apk или opkg"
fi
python3 -c "import ssl, hashlib, http.cookiejar, urllib.request, argparse, json" 2>/dev/null || die "в Python не хватает модулей"

# 2. Скачиваю программу
TMP=$(mktemp -d /tmp/dnevnik-install.XXXXXX) || die "не удалось создать временную папку"
if [ -n "$RELEASE_SHA256" ]; then
    printf '%s\n' "$REF" | grep -Eq '^v[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$' || die "неверный тег релиза"
    printf '%s\n' "$RELEASE_SHA256" | grep -Eq '^[0-9a-f]{64}$' || die "неверная контрольная сумма архива"
    URL="https://github.com/$REPO/releases/download/$REF/dnevnik-openwrt-$REF.tar.gz"
    say "Скачиваю архив релиза $REF с GitHub…"
    net_try wget -q -T 45 -O "$TMP/src.tar.gz" "$URL" || die "не удалось скачать архив релиза $REF"
    printf '%s  %s\n' "$RELEASE_SHA256" "$TMP/src.tar.gz" | sha256sum -c - >/dev/null 2>&1 || die "контрольная сумма архива релиза не совпала"
elif [ -n "$SRC_TARBALL" ]; then
    say "Беру архив $SRC_TARBALL"
    cp "$SRC_TARBALL" "$TMP/src.tar.gz"
else
    URL="https://api.github.com/repos/$REPO/tarball/$REF"
    if [ -s "$TOKEN_FILE" ]; then
        say "Скачиваю $REPO ($REF) с GitHub (с токеном)…"
        # токен кладём во временный конфиг (доступ только у root), чтобы он не светился в списке процессов;
        # строгие права действуют только в скобках, на остальные файлы они не влияют
        ( umask 077; printf 'header = Authorization: Bearer %s\nheader = Accept: application/vnd.github+json\n' "$(cat "$TOKEN_FILE")" > "$TMP/wgetrc" )
        WGETRC="$TMP/wgetrc"; export WGETRC
        net_try wget -q -T 30 -O "$TMP/src.tar.gz" "$URL" || die "не скачалось: проверьте токен, имя репозитория ($REPO) и версию ($REF). Если связь с GitHub и репозиторием пакетов закрыта оператором (так бывает у мобильного интернета), а на роутере работает прокси (SSClash/Clash), запустите установку через него: https_proxy=http://127.0.0.1:7890 sh install.sh"
        unset WGETRC; rm -f "$TMP/wgetrc"
    else
        say "Скачиваю $REPO ($REF) с GitHub…"
        net_try wget -q -T 30 -O "$TMP/src.tar.gz" "$URL" || die "не скачалось ($REPO, $REF). Если репозиторий приватный, нужен токен в $TOKEN_FILE; если публичный, проверьте интернет на роутере Если связь с GitHub и репозиторием пакетов закрыта оператором (так бывает у мобильного интернета), а на роутере работает прокси (SSClash/Clash), запустите установку через него: https_proxy=http://127.0.0.1:7890 sh install.sh"
    fi
fi
drop_proxy   # прокси нужен только для загрузки; дальше (служба, проверка) всё идёт как обычно
[ "$(wc -c < "$TMP/src.tar.gz")" -gt 2000 ] || die "архив подозрительно маленький"
tar tzf "$TMP/src.tar.gz" >/dev/null 2>&1 || die "архив повреждён"
mkdir -p "$TMP/x" && tar xzf "$TMP/src.tar.gz" -C "$TMP/x"
SRC=$(find "$TMP/x" -mindepth 1 -maxdepth 1 -type d | head -n 1)
for f in core.py auth.py devices.py notify.py push.py sync.py VERSION web/index.html router/dnevnik.init router/sync.sh router/refresh.cgi router/setup.cgi router/logout.cgi router/auth.cgi router/data.cgi router/push.cgi router/password.py router/doctor.py router/remote.sh router/push.sh router/setname.sh; do
    [ -f "$SRC/$f" ] || die "в архиве нет файла $f"
done
if grep -q 'dnevnik.css' "$SRC/web/index.html"; then
    for f in attachments.py web/dnevnik.css web/dnevnik-app.js web/dnevnik-home.js web/dnevnik-rating.js web/dnevnik-diary.js web/dnevnik-files.js web/dnevnik-events.js; do
        [ -f "$SRC/$f" ] || die "в архиве нет файла $f"
    done
fi
if [ "$LUCI" = "1" ]; then
    for f in luci/rpcd/luci.dnevnik luci/menu.d/luci-app-dnevnik.json luci/acl.d/luci-app-dnevnik.json luci/htdocs/view/dnevnik/status.js router/luci.sh; do
        [ -f "$SRC/$f" ] || die "в архиве нет файла $f (для страницы LuCI нужна версия 0.12.0 или новее)"
    done
fi
NEW=$(cat "$SRC/VERSION")

# 3. Раскладываю (data/ и config.json не трогаю)
KEEP_LUCI=0
if [ "$LUCI" = "1" ] && [ -f "$APP/luci/rpcd/luci.dnevnik" ] &&
        grep -Fxq '# DNEVNIK_LUCI_RELEASES' "$APP/router/install.sh" 2>/dev/null &&
        ! grep -Fxq '# DNEVNIK_LUCI_RELEASES' "$SRC/router/install.sh"; then
    cp -p "$APP/router/install.sh" "$TMP/luci-installer.sh"
    KEEP_LUCI=1
fi
if [ -n "$RELEASE_SHA256" ]; then
    [ "v$NEW" = "$REF" ] || die "версия внутри архива отличается от выбранной"
    set -- VERSION core.py auth.py devices.py notify.py push.py sync.py web router luci
    [ ! -f "$APP/attachments.py" ] || set -- "$@" attachments.py
    tar cf "$TMP/previous.tar" -C "$APP" "$@" || die "не удалось сохранить прежние файлы программы"
    PREVIOUS=1
fi
say "Устанавливаю версию $NEW (была: $OLD)…"
if [ ! -d "$APP/data" ]; then
    mkdir -p "$APP/data"; chmod 700 "$APP/data"
fi
rm -rf "$APP/web" "$APP/router"
cp -r "$SRC/web" "$SRC/router" "$APP/"
if [ "$KEEP_LUCI" = "1" ]; then
    cp -p "$TMP/luci-installer.sh" "$APP/router/install.sh"
else
    rm -rf "$APP/luci"
    [ ! -d "$SRC/luci" ] || cp -r "$SRC/luci" "$APP/"
fi
cp -f "$SRC/core.py" "$SRC/auth.py" "$SRC/devices.py" "$SRC/notify.py" "$SRC/push.py" "$SRC/sync.py" "$SRC/VERSION" "$APP/"
[ ! -f "$SRC/attachments.py" ] || cp -f "$SRC/attachments.py" "$APP/"
[ -f "$APP/config.json" ] || cp "$SRC/config.example.json" "$APP/config.json"
chmod 755 "$APP"/router/*.sh "$APP"/router/*.cgi "$APP"/router/*.py "$APP"/router/dnevnik.init
[ -f "$APP/luci/rpcd/luci.dnevnik" ] && chmod 755 "$APP/luci/rpcd/luci.dnevnik"
rm -f "$APP/.source"   # старые версии установщика запоминали имя репозитория
[ -n "$RELEASE_SHA256" ] || chown -R root:root "$APP"

# 4. Служба и расписание
say "Включаю службу и расписание…"
cp "$APP/router/dnevnik.init" /etc/init.d/dnevnik; chmod 755 /etc/init.d/dnevnik
/etc/init.d/dnevnik enable
grep -q "dnevnik/router/sync.sh" /etc/crontabs/root 2>/dev/null || echo "*/20 6-22 * * * /root/dnevnik/router/sync.sh" >> /etc/crontabs/root
/etc/init.d/cron enable >/dev/null 2>&1 || true
/etc/init.d/cron restart >/dev/null 2>&1 || true
/etc/init.d/dnevnik restart 2>&1 | grep -v "Not found" || true
# 4а. Страница в LuCI (по выбору)
LUCI_MSG=""
if [ "$LUCI" = "1" ]; then
    say "Ставлю страницу «Службы → Дневник» в LuCI…"
    LUCI_MSG=$(sh "$APP/router/luci.sh" install 2>&1) || true
elif [ -f /www/luci-static/resources/view/dnevnik/status.js ]; then
    say "Убираю страницу LuCI…"
    sh "$APP/router/luci.sh" remove >/dev/null 2>&1 || true
fi

# 5. Проверяю, что страница действительно открывается
OK=0
for i in 1 2 3 4 5 6 7 8 9 10; do
    if local_get http://127.0.0.1:8765/index.html; then OK=1; break; fi
    sleep 2
done
[ "$OK" = "1" ] || die "версия установлена, но страница на порту 8765 не отвечает: смотрите logread | tail"
PREVIOUS=0

DOMAIN=$(uci -q get dhcp.@dnsmasq[0].domain 2>/dev/null || true); DOMAIN="${DOMAIN:-lan}"
LANIP=$(lan_ip)
NAME_OK=0
for i in 1 2 3 4 5; do
    name_resolves "dnevnik.$DOMAIN" "$LANIP" && { NAME_OK=1; break; }
    sleep 1
done

say "Готово: версия $NEW."
[ -n "$LUCI_MSG" ] && echo "$LUCI_MSG"
if [ -f "$APP/data/auth.json" ]; then
    echo "    Пароль семьи включён: без него страница не откроется. Забыли пароль: задайте новый в LuCI (Службы → Дневник) или: python3 $APP/router/password.py set 'новый пароль'"
else
    echo "    Пароль семьи не задан: страницу видит любой, у кого есть к ней доступ. Задайте его в «Настройки» → «Пароль для семьи» (обязательно, если открываете страницу вне дома)."
fi
if [ "$NAME_OK" = "1" ]; then
    echo "    Страница: http://dnevnik.$DOMAIN   (запасной адрес: http://$LANIP:8765)"
elif [ -n "$LANIP" ]; then
    echo "    Страница: http://$LANIP:8765   (имя dnevnik.$DOMAIN пока не заработало: выключите на телефоне «Частный DNS»/«Защищённый DNS» или пользуйтесь адресом с цифрами)"
else
    echo "    Страница: откройте адрес роутера с портом 8765, например http://АДРЕС-РОУТЕРА:8765 (адрес роутера виден в LuCI: «Сеть → Интерфейсы»; определить его самостоятельно не удалось, поэтому имя dnevnik.$DOMAIN не проверено)"
fi

# 6. Проверка, что всё работает (только показывает замечания; ничего не меняет)
echo
say "Проверяю, что всё работает…"
python3 "$APP/router/doctor.py" --summary $FIRST_INSTALL || true
FREE_AFTER=$(free_app_kb) || FREE_AFTER=""
if [ -n "$FREE_AFTER" ]; then
    awk -v before="$FREE_BEFORE" -v after="$FREE_AFTER" -v first="$FIRST_INSTALL" 'BEGIN {
        printf "    Свободно на разделе дневника %.1f МиБ.\n", after / 1024
        if (first && before > after)
            printf "    За время установки с учётом зависимостей занято %.1f МиБ.\n", (before - after) / 1024
    }'
fi
echo "    Полная проверка в любой момент: python3 $APP/router/doctor.py   (или кнопка в LuCI: Службы → Дневник)"

# 6а. Уведомления (по желанию, ключ --push)
PUSH_CODE=0
if [ "$PUSH" = "1" ]; then
    echo
    say "Ставлю модуль уведомлений…"
    sh "$APP/router/push.sh" install || PUSH_CODE=$?
fi

# 7. Выход в интернет (по желанию, ключ --remote)
if [ "$REMOTE" = "1" ]; then
    echo
    say "Настраиваю выход в интернет (Tailscale)…"
    sh "$APP/router/remote.sh" install
    exit $?
else
    echo
    echo "    Чтобы дневник открывался не только дома: wget -qO- https://raw.githubusercontent.com/$REPO/$REF/router/install.sh | sh -s -- --remote"
    [ "$PUSH" = "1" ] || echo "    Уведомления о новых оценках и домашке на телефон (по желанию): sh $APP/router/push.sh"
fi
