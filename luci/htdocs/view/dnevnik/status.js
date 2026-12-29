'use strict';
'require view';
'require rpc';
'require ui';
'require poll';

/* Страница «Службы → Дневник». Серверная часть: /usr/libexec/rpcd/luci.dnevnik */

var call = {
	status: rpc.declare({ object: 'luci.dnevnik', method: 'status' }),
	login_helper: rpc.declare({ object: 'luci.dnevnik', method: 'login_helper' }),
	log: rpc.declare({ object: 'luci.dnevnik', method: 'log', params: [ 'which' ] }),
	refresh: rpc.declare({ object: 'luci.dnevnik', method: 'refresh' }),
	check_update: rpc.declare({ object: 'luci.dnevnik', method: 'check_update' }),
	releases: rpc.declare({ object: 'luci.dnevnik', method: 'releases' }),
	update: rpc.declare({ object: 'luci.dnevnik', method: 'update', params: [ 'version' ] }),
	set_config: rpc.declare({ object: 'luci.dnevnik', method: 'set_config', params: [ 'every', 'from', 'to', 'name' ] }),
	logout_begin: rpc.declare({ object: 'luci.dnevnik', method: 'logout_begin' }),
	logout_confirm: rpc.declare({ object: 'luci.dnevnik', method: 'logout_confirm', params: [ 'token' ] }),
	logout_restore: rpc.declare({ object: 'luci.dnevnik', method: 'logout_restore' }),
	family_set: rpc.declare({ object: 'luci.dnevnik', method: 'family_set', params: [ 'password', 'hint' ] }),
	family_off: rpc.declare({ object: 'luci.dnevnik', method: 'family_off' }),
	remote_info: rpc.declare({ object: 'luci.dnevnik', method: 'remote_info' }),
	doctor: rpc.declare({ object: 'luci.dnevnik', method: 'doctor' }),
	devices_list: rpc.declare({ object: 'luci.dnevnik', method: 'devices_list' }),
	device_remove: rpc.declare({ object: 'luci.dnevnik', method: 'device_remove', params: [ 'id' ] }),
	logins_clear: rpc.declare({ object: 'luci.dnevnik', method: 'logins_clear' })
};

var STYLE =
	'.dn{max-width:1120px;--dn-line:rgba(128,128,128,.35);--dn-soft:rgba(128,128,128,.12);--dn-muted:inherit;--dn-ok:#2e7d32;--dn-warn:#b26a00;--dn-bad:#c62828}' +
	'.dn-card{min-width:0;border:1px solid var(--dn-line);border-radius:12px;padding:16px clamp(12px,2vw,20px);margin-bottom:14px}' +
	'.dn-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}' +
	'.dn-title{font-size:18px;font-weight:600;margin:0}' +
	'.dn-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:0 14px;align-items:start}' +
	'.dn-pill{font-size:12px;padding:3px 10px;border-radius:8px;white-space:nowrap;background:var(--dn-soft)}' +
	'.dn-pill.ok{color:var(--dn-ok)}.dn-pill.warn{color:var(--dn-warn)}.dn-pill.bad{color:var(--dn-bad)}' +
	'.dn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px 20px}' +
	'.dn-k{color:var(--dn-muted);font-size:12px;margin:0}.dn-v{font-size:14px;margin:0;overflow-wrap:anywhere}' +
	'.dn-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}' +
	'.dn-btns>button,.dn-btns>a{height:auto;max-width:100%;white-space:normal}' +
	'.dn-release-controls{align-items:center}.dn-release-controls select{flex:1 1 11rem;min-width:0;max-width:100%}' +
	'.dn-release-details{white-space:pre-line;overflow-wrap:anywhere}' +
	'.dn-note{font-size:13px;padding:10px 12px;border-radius:8px;background:var(--dn-soft);margin:12px 0 0}' +
	'.dn-note.ok{color:var(--dn-ok)}.dn-note.warn{color:var(--dn-warn)}.dn-note.bad{color:var(--dn-bad)}' +
	'.dn-bar{height:10px;border-radius:6px;background:var(--dn-soft);overflow:hidden;margin:12px 0 6px}' +
	'.dn-fill{height:100%;width:0;background:var(--dn-ok);border-radius:6px;transition:width .6s ease}' +
	'.dn-bartext{font-size:13px;margin:0}' +
	'.dn-news{font-size:13px;margin:10px 0 0;padding:8px 12px;border-left:3px solid var(--dn-line)}.dn-news b{display:block;margin:6px 0 2px}.dn-news ul{margin:0 0 4px 18px;padding:0}.dn-news li{margin:2px 0}' +
	'.dn-form{display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr);gap:10px 12px;align-items:center;font-size:14px}' +
	'.dn-form select,.dn-form input{max-width:240px;min-width:0}' +
	'@media(max-width:600px){.dn-form{grid-template-columns:minmax(0,1fr)}.dn-form select,.dn-form input{max-width:none;width:100%}.dn-head{flex-wrap:wrap}}' +
	'.dn-pform{display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr);gap:10px 12px;align-items:center;font-size:14px;margin-top:12px}' +
	'.dn-pform input{max-width:320px;min-width:0}' +
	'@media(max-width:600px){.dn-pform{grid-template-columns:minmax(0,1fr)}.dn-pform input{max-width:none;width:100%}}' +
	'.dn-chk{padding:7px 0;border-top:1px solid var(--dn-line);font-size:13px;overflow-wrap:anywhere}.dn-chk:first-child{border-top:0}' +
	'.dn-chk.ok{color:var(--dn-ok)}.dn-chk.warn{color:var(--dn-warn)}.dn-chk.fail{color:var(--dn-bad)}.dn-chk.info{color:var(--dn-muted)}' +
	'.dn-fix{color:inherit;opacity:.9;margin:2px 0 0 18px;font-size:12px}' +
	'.dn-invite{width:100%;min-height:190px;font-size:13px;margin-top:10px}' +
	'.dn-code{font:12px monospace;background:var(--dn-soft);padding:6px 8px;border-radius:6px;overflow-wrap:anywhere;margin:6px 0 0}' +
	'.dn-hint{color:var(--dn-muted);font-size:12px;margin:8px 0 0}' +
	'.dn-log{max-height:260px;overflow:auto;font:12px monospace;white-space:pre-wrap;background:var(--dn-soft);padding:8px;border-radius:8px;margin:8px 0 0}';

var MONTHS = [ 'января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря' ];
var EVERY = [ 5, 10, 15, 20, 30, 60 ];

function two(n) { return (n < 10 ? '0' : '') + n; }
function clock(d) { return two(d.getHours()) + ':' + two(d.getMinutes()); }
function whenText(iso) {
	if (!iso) return 'ещё не обновлялось';
	var d = new Date(iso);
	if (isNaN(d.getTime())) return '—';
	return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + clock(d);
}
function nextText(st) {
	if (st.nextIn == null) return 'по расписанию ничего не запланировано';
	var d = new Date(Date.now() + st.nextIn * 1000), mins = Math.max(1, Math.round(st.nextIn / 60));
	return 'в ' + clock(d) + (mins < 60 ? ' (через ' + mins + ' мин)' : '');
}
function hourOptions(from, to, selected, suffix) {
	var out = [];
	for (var h = from; h <= to; h++)
		out.push(E('option', Object.assign({ value: h }, h === selected ? { selected: 'selected' } : {}), h + suffix));
	return out;
}

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	load: function() {
		return Promise.all([ call.status(), call.log('sync'), call.remote_info(), call.devices_list() ]);
	},

	inviteText: function(url) {
		return 'Дневник школьника: ' + url + '\n\n' +
			'1. Откройте ссылку в браузере на телефоне или компьютере. Ничего устанавливать не нужно.\n' +
			'2. Введите пароль семьи (его сообщит тот, кто настраивал дневник).\n' +
			'3. Чтобы дневник был как приложение. iPhone: Safari → «Поделиться» → «На экран Домой». Android: Chrome → ⋮ → «Установить приложение» или «Добавить на главный экран».\n\n' +
			'Если страница не открылась, обновите её ещё раз: иногда нужно 2–3 попытки.';
	},

	ago: function(ts, now) {
		var s = Math.max(0, (now || Math.floor(Date.now() / 1000)) - ts);
		if (s < 90) return 'только что';
		if (s < 3600) return Math.round(s / 60) + ' мин назад';
		if (s < 86400) return Math.round(s / 3600) + ' ч назад';
		return whenText(new Date(ts * 1000).toISOString());
	},

	paintDevices: function(d) {
		var self = this, r = this.refs, now = d && d.now;
		this.devs = d || {};
		r.devbox.textContent = '';
		if (!d || !d.ok) { r.devbox.appendChild(E('p', { 'class': 'dn-hint' }, 'Список недоступен. Обновите программу.')); return; }
		var row = function(cls, head, sub, extra) {
			var n = E('div', { 'class': 'dn-chk ' + cls }, [ E('b', {}, head), sub ? E('div', { 'class': 'dn-fix', style: 'margin-left:0' }, sub) : '' ]);
			if (extra) n.appendChild(extra);
			return n;
		};
		var where = { home: 'из дома', internet: 'из интернета', tailscale: 'через Tailscale', unknown: 'откуда — неизвестно' };
		r.devpill.className = 'dn-pill ' + (d.failed24h ? 'warn' : 'ok');
		r.devpill.textContent = d.failed24h ? 'Неверных попыток за сутки: ' + d.failed24h : 'Всё спокойно';
		if (!d.family) r.devbox.appendChild(E('div', { 'class': 'dn-note warn' }, 'Пароль семьи не задан: входы не записываются, различить устройства нельзя.'));
		r.devbox.appendChild(E('p', { 'class': 'dn-k' }, 'Подключены к уведомлениям'));
		if (!(d.subs || []).length) r.devbox.appendChild(E('p', { 'class': 'dn-hint' }, 'Пока ни одного устройства (включается на телефоне: ⚙ → «Уведомления»).'));
		(d.subs || []).forEach(function(s) {
			var btn = E('button', { 'class': 'cbi-button cbi-button-negative', style: 'margin-top:6px', click: function() { return self.doRemoveDevice(s); } }, 'Отключить');
			r.devbox.appendChild(row(s.fail ? 'warn' : 'ok', (s.name || s.label) + (s.name ? ' · ' + s.label : ''),
				s.service + ', подключено ' + whenText(new Date((s.created || 0) * 1000).toISOString()) + (s.pending ? ', в очереди: ' + s.pending : '') + (s.fail ? ', сбоев подряд: ' + s.fail : ''), btn));
		});
		r.devbox.appendChild(E('p', { 'class': 'dn-k', style: 'margin-top:14px' }, 'Кто открывал дневник (с последней перезагрузки роутера)'));
		if (!(d.seen || []).length) r.devbox.appendChild(E('p', { 'class': 'dn-hint' }, 'Пока никого.'));
		(d.seen || []).forEach(function(s) {
			r.devbox.appendChild(row('info', s.dev, where[s.where] + ', последний раз ' + self.ago(s.ts, now)));
		});
		r.devbox.appendChild(E('p', { 'class': 'dn-k', style: 'margin-top:14px' }, 'Журнал входов по паролю семьи'));
		if (!(d.logins || []).length) r.devbox.appendChild(E('p', { 'class': 'dn-hint' }, 'Пока записей нет.'));
		(d.logins || []).forEach(function(e) {
			r.devbox.appendChild(row(e.ok ? 'ok' : 'fail', (e.ok ? '✓ Вошёл: ' : '✗ Неверный пароль' + (e.n > 1 ? ' (×' + e.n + ')' : '') + ': ') + e.dev,
				where[e.where] + ', ' + self.ago(e.ts, now)));
		});
	},

	doDevices: function() {
		var self = this;
		return call.devices_list().then(function(d) { self.paintDevices(d); });
	},

	doRemoveDevice: function(s) {
		var self = this;
		ui.showModal('Отключить устройство?', [
			E('p', 'Устройство «' + (s.name || s.label) + '» перестанет получать уведомления. Включить их снова можно на самом телефоне (⚙ → «Уведомления»).'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', click: ui.hideModal }, 'Отмена'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', click: function() {
					ui.hideModal();
					return call.device_remove(s.id).then(function(res) {
						self.say(self.refs.devnote, res.ok ? 'ok' : 'warn', res.message);
						return self.doDevices();
					});
				} }, 'Отключить')
			])
		]);
	},

	doClearLogins: function() {
		var self = this;
		ui.showModal('Очистить журнал входов?', [
			E('p', 'Журнал входов и список «кто открывал» будут стёрты. Подключённые уведомления это не затронет.'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', click: ui.hideModal }, 'Отмена'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', click: function() {
					ui.hideModal();
					return call.logins_clear().then(function(res) {
						self.say(self.refs.devnote, res.ok ? 'ok' : 'bad', res.message);
						return self.doDevices();
					});
				} }, 'Очистить')
			])
		]);
	},

	paintRemote: function(info) {
		var r = this.refs, on = !!(info && info.funnel), installed = !!(info && info.installed);
		this.remote = info || {};
		r.rpill.className = 'dn-pill ' + (on ? 'ok' : 'warn');
		r.rpill.textContent = on ? 'Доступно из интернета' : (installed ? 'Не включено' : 'Только дома');
		r.rurl.textContent = on ? info.url : '—';
		r.rurl.href = on ? info.url : '#';
		r.rstate.textContent = !installed ? 'Tailscale не установлен' : 'Tailscale: ' + (info.state || 'нет ответа') +
			(info.proxy ? '; через прокси ' + info.proxy + (info.proxyAlive ? '' : ' (прокси не отвечает!)') : '');
		r.rhow.style.display = on ? 'none' : '';
		r.rcmd.textContent = installed ? 'sh ' + (info.command || '/root/dnevnik/router/remote.sh')
			: 'wget -qO- https://raw.githubusercontent.com/Rombaldo/dnevnik-OpenWRT/main/router/install.sh | sh -s -- --remote';
		r.rinvite.disabled = !on;
		if (!on) r.invite.style.display = 'none';
	},

	doInvite: function() {
		var r = this.refs;
		if (!this.remote || !this.remote.funnel) return;
		r.invite.value = this.inviteText(this.remote.url);
		r.invite.style.display = '';
		r.invite.focus();
		r.invite.select();
		try { document.execCommand('copy'); this.say(r.rnote, 'ok', 'Текст приглашения выделен и скопирован: вставьте его в сообщение семье.'); }
		catch (e) { this.say(r.rnote, 'ok', 'Текст приглашения выделен: скопируйте его (Ctrl+C) и вставьте в сообщение семье.'); }
	},

	doDoctor: function() {
		var self = this, r = this.refs;
		r.rdoc.disabled = true;
		self.say(r.rnote, '', 'Проверяю (до 20 секунд)…');
		return call.doctor().then(function(res) {
			r.rdoc.disabled = false;
			r.chk.textContent = '';
			if (!res || !res.ok) return self.say(r.rnote, 'bad', (res && res.message) || 'Проверка не удалась.');
			var mark = { ok: '✓', warn: '!', fail: '✗', info: '·' };
			(res.results || []).forEach(function(c) {
				var row = E('div', { 'class': 'dn-chk ' + c.status }, mark[c.status] + ' ' + c.title + (c.detail ? ': ' + c.detail : ''));
				if (c.fix && (c.status === 'warn' || c.status === 'fail')) row.appendChild(E('div', { 'class': 'dn-fix' }, 'Что делать: ' + c.fix));
				r.chk.appendChild(row);
			});
			var v = res.summary && res.summary.verdict;
			self.say(r.rnote, v === 'ok' ? 'ok' : v === 'notes' ? 'warn' : 'bad',
				v === 'ok' ? 'Всё работает.' : v === 'notes' ? 'Работает, но есть замечания (отмечены «!»).' : 'Есть проблемы (отмечены «✗»): что делать, написано под каждой.');
			return self.refreshRemote();
		});
	},

	refreshRemote: function() {
		var self = this;
		return call.remote_info().then(function(i) { self.paintRemote(i); });
	},

	pill: function(st) {
		if (st.updating) return [ 'warn', 'Обновляется программа…' ];
		if (st.syncing) return [ 'warn', 'Обновляются данные…' ];
		if (st.needLogin) return [ 'bad', 'Нужен вход' ];
		if (st.error) return [ 'warn', 'Не удалось обновить' ];
		return [ 'ok', 'Работает' ];
	},

	// Чем кончилось обновление программы: пишем итог на месте надписи «запущено», иначе она висит вечно.
	// Итог показываем, когда обновление закончилось на наших глазах, и при открытии страницы, если оно закончилось недавно.
	showUpdateResult: function(st, live) {
		var r = this.refs, u = st.updateResult || {};
		if (u.state === 'ok') {
			r.updbtn.style.display = 'none';
			if (this.selectedUpdate) this.say(r.releaseNote, 'ok', 'Установлена версия ' + (u.version || st.version) + '.');
			if (live) return this.finishUpdate(u.version || st.version);
			this.say(r.updnote, 'ok', 'Обновление завершено: установлена версия ' + (u.version || st.version) + '.');
		} else if (u.state === 'failed') {
			r.progress.style.display = 'none';
			r.which.value = 'update';
			if (this.selectedUpdate) this.say(r.releaseNote, 'bad', u.message || 'Не удалось сменить версию.');
			this.say(r.updnote, 'bad', 'Обновление не удалось: ' + (u.message || 'причина неизвестна') + ' Подробности в журнале ниже.');
		} else {
			this.say(r.updnote, 'warn', 'Обновление закончилось, но итог определить не удалось. Смотрите журнал ниже.');
		}
	},

	// Полоса хода обновления: подписи и проценты приходят от роутера (по журналу установщика).
	paintProgress: function(st) {
		var r = this.refs, up = st.updateProgress || {};
		if (st.updating) {
			var pc = Math.max(1, Math.min(99, Number(up.percent) || 3));
			r.progress.style.display = '';
			r.fill.style.width = pc + '%';
			r.bartext.textContent = pc + '% · ' + (up.text || 'Обновляю…');
			this.startFast();
		} else if (!this.finishing) {
			r.progress.style.display = 'none';
		}
	},

	// Пока идёт обновление, опрашиваем состояние чаще обычного, чтобы полоса двигалась.
	startFast: function() {
		var self = this;
		if (this.fastTimer) return;
		this.fastTimer = window.setInterval(function() {
			if (!self.st || !self.st.updating) { window.clearInterval(self.fastTimer); self.fastTimer = null; return; }
			self.poll();
		}, this.fastMs || 1500);
	},

	// Обновление установлено: страница сама качает свежие файлы мимо кэша и выходит из LuCI, чтобы вход подхватил новую версию.
	finishUpdate: function(version) {
		var self = this, r = this.refs;
		this.finishing = true;
		r.progress.style.display = '';
		r.fill.style.width = '100%';
		r.bartext.textContent = '100% · Обновление установлено';
		this.say(r.updnote, 'ok', 'Обновление до версии ' + version + ' установлено. Обновляю файлы страницы…');
		return this.refreshResources().then(function() {
			self.say(r.updnote, 'ok', 'Обновление установлено. Выходим из системы, чтобы применить его: войдите снова.');
			window.setTimeout(function() { self.logoutNow(); }, self.logoutMs || 1500);
		});
	},

	refreshResources: function() {
		if (typeof fetch !== 'function' || typeof L === 'undefined' || !L.resource) return Promise.resolve();
		return fetch(L.resource('view/dnevnik/status.js'), { cache: 'reload', credentials: 'same-origin' }).catch(function() {});
	},

	logoutNow: function() {
		var u = (typeof L !== 'undefined' && L.url) ? L.url('admin/logout') : '';
		if (u) this.goTo(u); else this.reloadPage();
	},
	goTo: function(url) { window.location.href = url; },
	reloadPage: function() { window.location.reload(); },

	renderNews: function(res) {
		var box = this.refs.news;
		while (box.firstChild) box.removeChild(box.firstChild);
		var notes = (res && res.notes) || [];
		if (!res || !res.newer || !notes.length) { box.style.display = 'none'; return; }
		box.appendChild(E('div', { 'class': 'dn-k' }, 'Что нового'));
		notes.forEach(function(n) {
			box.appendChild(E('b', {}, 'Версия ' + n.version + (n.date ? ' · ' + n.date : '')));
			box.appendChild(E('ul', {}, (n.items || []).map(function(t) { return E('li', {}, t); })));
		});
		box.style.display = '';
	},

	paint: function(st) {
		var r = this.refs, p = this.pill(st);
		var u = st.updateResult || {};
		if (this.wasUpdating && !st.updating && !this.finishing) this.showUpdateResult(st, true);
		else if (this.wasUpdating === undefined && !st.updating && u.state && u.age < 1800) this.showUpdateResult(st, false);
		this.wasUpdating = !!st.updating;
		this.paintProgress(st);
		if (r.updbtn.getAttribute('data-latest') && st.version === r.updbtn.getAttribute('data-latest')) r.updbtn.style.display = 'none';   // эта версия уже стоит
		this.st = st;
		this.paintReleaseChoice();
		r.pill.className = 'dn-pill ' + p[0];
		r.pill.textContent = p[1];
		r.version.textContent = st.version || '—';
		r.student.textContent = st.student ? st.student + (st.school ? ' (' + st.school + ')' : '') : '—';
		r.login.textContent = st.needLogin ? 'нужно войти' : st.updatedAt ? 'выполнен' : 'ожидаем данные';
		r.passwordLogin.href = st.url;
		if (!r.loginHelp.hidden) this.paintLoginResult(st, r.loginResult, this.loginBefore);
		r.updated.textContent = whenText(st.updatedAt) + (st.days ? ', дней в расписании: ' + st.days : '');
		r.next.textContent = nextText(st);
		r.link.textContent = st.url;
		r.link.href = st.url;
		r.link2.textContent = st.urlIp;
		r.link2.href = st.urlIp || '#';
		r.link2.style.display = st.urlIp ? '' : 'none';
		r.refresh.disabled = !!st.syncing || !!st.updating;
		r.restore.style.display = st.canRestore ? '' : 'none';
		r.logout.disabled = !!st.needLogin;
		r.fpill.className = 'dn-pill ' + (st.family ? 'ok' : 'warn');
		r.fpill.textContent = st.family ? 'Пароль включён' : 'Пароль не задан';
		r.fstate.textContent = st.family
			? 'Дневник закрыт паролем' + (st.familyChanged ? ' (задан ' + whenText(new Date(st.familyChanged * 1000).toISOString()) + ')' : '') + '.'
			: 'Сейчас дневник открыт всем, кто до него доберётся. Если страницу можно открыть из интернета, обязательно задайте пароль.';
		r.fset.textContent = st.family ? 'Сменить пароль' : 'Задать пароль';
		r.foff.style.display = st.family ? '' : 'none';
		if (!this.hintFilled) { r.fhint.value = st.familyHint || ''; this.hintFilled = true; }       // подсказку подставляем один раз, чтобы не стирать то, что вы печатаете
	},

	poll: function() {
		var self = this;
		return Promise.all([ call.status(), call.log(this.refs.which.value) ]).then(function(res) {
			self.paint(res[0]);
			self.refs.log.textContent = (res[1] && res[1].text) || 'Журнал пока пуст.';
		});
	},

	say: function(node, cls, text) {
		node.className = 'dn-note ' + cls;
		node.textContent = text;
		node.style.display = text ? '' : 'none';
	},

	paintLoginResult: function(st, node, before) {
		var at = Date.parse(st.updatedAt);
		var fresh = Number.isFinite(at) && (before === null || at > before);
		if (st.syncing) return this.say(node, '', 'Роутер загружает данные…');
		if (fresh && !st.needLogin && !st.error)
			return this.say(node, 'ok', 'Вход подтверждён, дневник обновлён.');
		if (st.needLogin)
			return this.say(node, 'warn', 'Роутер ждёт входа через Госуслуги.');
		this.say(node, '', 'Ждём свежих данных.');
	},

	loadLoginCode: function() {
		var self = this, r = this.refs;
		if (r.loginCode.value) return;
		this.say(r.loginDownloadNote, '', 'Получаем код подключения…');
		return call.login_helper().then(function(result) {
			if (!result || !result.ok || !/^[A-Za-z0-9_-]{20,8192}$/.test(result.code || ''))
				return self.say(r.loginDownloadNote, 'warn', (result && result.message) || 'Код подключения недоступен.');
			r.loginCode.value = result.code;
			r.loginCodeBox.hidden = false;
			self.say(r.loginDownloadNote, '', '');
		}).catch(function() {
			self.say(r.loginDownloadNote, 'warn', 'Не удалось получить код подключения.');
		});
	},

	doRefresh: function() {
		var self = this;
		return call.refresh().then(function(r) {
			self.say(self.refs.note, r.started ? 'ok' : 'warn', r.message);
			return self.poll();
		});
	},

	doCheck: function() {
		var self = this, r = this.refs;
		self.say(r.updnote, '', 'Проверяю…');
		self.renderNews(null);
		return call.check_update().then(function(res) {
			r.updbtn.style.display = 'none';
			if (!res.ok) return self.say(r.updnote, 'warn', res.message);
			if (!res.newer) return self.say(r.updnote, 'ok', 'Установлена последняя версия: ' + res.current + '.');
			self.say(r.updnote, 'warn', 'Есть новая версия ' + res.latest + ' (у вас ' + res.current + ').');
			r.updbtn.textContent = 'Обновить до ' + res.latest;
			r.updbtn.setAttribute('data-latest', res.latest);
			r.updbtn.style.display = '';
			self.renderNews(res);
		});
	},

	loadReleases: function() {
		var self = this, r = this.refs;
		r.releaseLoad.disabled = true;
		var selected = r.releaseSelect.value;
		this.paintReleaseChoice();
		this.say(r.releaseNote, '', 'Получаю список GitHub Releases…');
		return call.releases().then(function(res) {
			if (!res.ok) return self.say(r.releaseNote, 'warn', res.message);
			self.releases = res.versions || [];
			r.releaseSelect.replaceChildren(E('option', { value: '' }, 'Выберите версию'));
			self.releases.forEach(function(item) {
				var option = E('option', { value: item.tag }, item.tag + (item.tag === 'v' + res.current ? ' · установлена' :
					!item.compatible ? ' · ' + item.reason : ''));
				option.disabled = !item.compatible;
				r.releaseSelect.appendChild(option);
			});
			var preferred = selected || 'v' + res.current;
			if (self.releases.some(function(item) { return item.tag === preferred && item.compatible; }))
				r.releaseSelect.value = preferred;
			self.say(r.releaseNote, '', self.releases.length ? '' : 'Опубликованных версий пока нет.');
		}).catch(function() {
			self.say(r.releaseNote, 'warn', 'Не удалось получить список GitHub Releases.');
		}).finally(function() {
			r.releaseLoad.disabled = false;
			self.paintReleaseChoice();
		});
	},

	releaseAction: function(tag) {
		var chosen = tag.slice(1).split('.').map(Number);
		var current = ((this.st && this.st.version) || '').split('.').map(Number);
		for (var i = 0; i < 3; i++) {
			if (chosen[i] < current[i]) return 'Откатиться';
			if (chosen[i] > current[i]) return 'Обновиться';
		}
		return 'Установить';
	},

	paintReleaseChoice: function() {
		var r = this.refs, selected = r.releaseSelect.value;
		var item = (this.releases || []).find(function(release) { return release.tag === selected; });
		var current = this.st && this.st.version, busy = r.releaseLoad.disabled || !!(this.st && this.st.updating);
		r.releaseSelect.disabled = busy || !(this.releases || []).length;
		r.releaseApply.disabled = busy || !item || !item.compatible || selected === 'v' + current;
		r.releaseApply.textContent = item && selected !== 'v' + current ? this.releaseAction(selected) + ' до ' + selected : 'Установить версию';
		r.releaseDetails.textContent = item ? item.notes || '' : '';
	},

	doUpdate: function(version) {
		var self = this;
		var action = version ? this.releaseAction(version) : 'Обновить';
		ui.showModal(version ? action + ' до ' + version + '?' : 'Обновить программу?', [
			E('p', 'Роутер скачает ' + (version || 'новую версию') + ' с GitHub. Данные, вход в Дневник.ру, семейный пароль и настройки сохраняются. После установки вы выйдете из LuCI. Войдите снова, чтобы открыть обновлённую страницу управления.'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', click: ui.hideModal }, 'Отмена'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-action', click: function() {
					ui.hideModal();
					return (version ? call.update(version) : call.update()).then(function(r) {
						self.say(self.refs.updnote, r.ok ? 'ok' : 'bad', r.message);
						if (version) self.say(self.refs.releaseNote, r.ok ? 'ok' : 'bad', r.message);
						if (r.ok) {
							self.selectedUpdate = version;
							self.refs.which.value = 'update'; self.wasUpdating = true; self.finishing = false;   // даже если закончится до первого опроса, итог покажем
							self.refs.progress.style.display = ''; self.refs.fill.style.width = '3%'; self.refs.bartext.textContent = '3% · Запускаю обновление…';
							self.refs.releaseApply.disabled = true;
						}
						return self.poll();
					});
				} }, action)
			])
		]);
	},

	doSave: function() {
		var self = this, r = this.refs;
		return call.set_config(Number(r.every.value), Number(r.from.value), Number(r.to.value), r.name.value).then(function(res) {
			self.say(r.savenote, res.ok ? 'ok' : 'bad', res.message);
			return self.poll();
		});
	},

	doLogout: function() {
		var self = this;
		ui.showModal('Выйти из аккаунта?', [
			E('p', 'Дневник перестанет показываться на телефонах, придётся войти заново. Прежний вход сохранится на сутки, его можно будет вернуть. Выйти?'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', click: ui.hideModal }, 'Отмена'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', click: function() {
					return call.logout_begin().then(function(b) {
						if (!b || !b.token) { ui.hideModal(); return self.say(self.refs.note, 'bad', 'Не получилось начать выход.'); }
						self.logoutStep2(b.token);
					});
				} }, 'Да, выйти')
			])
		]);
	},

	logoutStep2: function(token) {
		var self = this, go = E('button', { 'class': 'cbi-button cbi-button-negative', disabled: 'disabled', click: function() {
			return call.logout_confirm(token).then(function(r) {
				ui.hideModal();
				self.say(self.refs.note, r.ok ? 'ok' : 'bad', r.message);
				return self.poll();
			});
		} }, 'Да, выйти из аккаунта');
		setTimeout(function() { go.disabled = false; }, 3000);
		ui.showModal('Вы точно хотите выйти из этого аккаунта?', [
			E('p', 'Показывать дневник перестанет. Войти заново можно только по логину и паролю Дневник.ру (вход через Госуслуги делается на компьютере). Если нажали случайно, выберите «Нет, оставить как есть».'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button cbi-button-action', click: ui.hideModal }, 'Нет, оставить как есть'), ' ', go
			])
		]);
	},

	doFamilySet: function() {
		var self = this, r = this.refs, pw = r.fpw.value, again = r.fpw2.value;
		if (!pw.trim()) return self.say(r.fnote, 'bad', 'Введите пароль.');
		if (pw !== again) return self.say(r.fnote, 'bad', 'Пароли не совпадают.');
		return call.family_set(pw, r.fhint.value).then(function(res) {
			self.say(r.fnote, res.ok ? 'ok' : 'bad', res.message);
			if (res.ok) { r.fpw.value = ''; r.fpw2.value = ''; }
			return self.poll();
		});
	},

	doFamilyOff: function() {
		var self = this;
		ui.showModal('Отключить пароль?', [
			E('p', 'Дневник станет открыт всем, кто увидит страницу. Если она доступна из интернета, отключать пароль не стоит.'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'cbi-button', click: ui.hideModal }, 'Отмена'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', click: function() {
					ui.hideModal();
					return call.family_off().then(function(res) {
						self.say(self.refs.fnote, res.ok ? 'ok' : 'bad', res.message);
						return self.poll();
					});
				} }, 'Отключить пароль')
			])
		]);
	},

	doRestore: function() {
		var self = this;
		return call.logout_restore().then(function(r) {
			self.say(self.refs.note, r.ok ? 'ok' : 'bad', r.message);
			return self.poll();
		});
	},

	versionCard: function() {
		var self = this, r = this.refs;
		r.updnote = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.news = E('div', { 'class': 'dn-news', style: 'display:none' });
		r.fill = E('div', { 'class': 'dn-fill' });
		r.bartext = E('p', { 'class': 'dn-bartext' });
		r.progress = E('div', { style: 'display:none' }, [ E('div', { 'class': 'dn-bar' }, [ r.fill ]), r.bartext ]);
		r.check = E('button', { 'class': 'cbi-button', click: function() { return self.doCheck(); } }, 'Проверить новую версию');
		r.updbtn = E('button', { 'class': 'cbi-button cbi-button-apply', style: 'display:none', click: function() { return self.doUpdate(); } }, 'Обновить');
		r.releaseNote = E('div', { 'class': 'dn-note', role: 'status', style: 'display:none' });
		r.releaseLoad = E('button', { 'class': 'cbi-button', type: 'button', click: function() { return self.loadReleases(); } }, 'Загрузить версии с GitHub');
		r.releaseSelect = E('select', { 'class': 'cbi-input-select', 'aria-label': 'Версия GitHub', change: function() { self.paintReleaseChoice(); } },
			[ E('option', { value: '' }, 'Загрузите список версий') ]);
		r.releaseApply = E('button', { 'class': 'cbi-button cbi-button-apply', type: 'button', disabled: true,
			click: function() { if (!r.releaseApply.disabled) return self.doUpdate(r.releaseSelect.value); } }, 'Установить версию');
		r.releaseDetails = E('p', { 'class': 'dn-hint dn-release-details', 'aria-live': 'polite' });
		return E('section', { 'class': 'dn-card', 'aria-labelledby': 'dn-versions-title' }, [
			E('h3', { id: 'dn-versions-title', 'class': 'dn-title' }, 'Версии из GitHub Releases'),
			E('p', { 'class': 'dn-hint' }, 'Можно обновиться или откатиться с сохранением данных и настроек.'),
			E('div', { 'class': 'dn-btns dn-release-controls' }, [ r.releaseSelect, r.releaseLoad, r.releaseApply ]),
			r.releaseDetails, r.releaseNote,
			E('div', { 'class': 'dn-btns' }, [ r.check, r.updbtn ]),
			r.updnote, r.news, r.progress
		]);
	},

	loginCard: function(st) {
		var self = this, r = this.refs;
		r.logout = E('button', { 'class': 'cbi-button cbi-button-negative', click: function() { return self.doLogout(); } }, 'Выйти из аккаунта');
		r.restore = E('button', { 'class': 'cbi-button', style: 'display:none', click: function() { return self.doRestore(); } }, 'Вернуть прежний вход');
		r.loginResult = E('p', { 'class': 'dn-note', role: 'status' });
		r.loginDownloadNote = E('p', { 'class': 'dn-note', role: 'status', style: 'display:none' });
		r.loginCode = E('input', { 'class': 'cbi-input-text', readonly: 'readonly', 'aria-label': 'Код подключения',
			spellcheck: 'false', style: 'width:100%;margin-top:8px' });
		var copy = E('button', { type: 'button', 'class': 'cbi-button', click: async function() {
			r.loginCode.focus();
			r.loginCode.select();
			try {
				if (navigator.clipboard) await navigator.clipboard.writeText(r.loginCode.value);
				else if (!document.execCommand('copy')) throw new Error();
				self.say(r.loginDownloadNote, 'ok', 'Код скопирован.');
			} catch (error) {
				self.say(r.loginDownloadNote, '', 'Код выделен. Скопируйте его с клавиатуры.');
			}
		} }, 'Скопировать код подключения');
		r.loginCodeBox = E('div', {}, [ r.loginCode, copy ]);
		r.loginCodeBox.hidden = true;
		r.passwordLogin = E('a', { target: '_blank', rel: 'noopener', href: st.url }, 'Открыть страницу дневника');
		var loginStart = E('button', { type: 'button', 'class': 'cbi-button', 'aria-expanded': 'false', 'aria-controls': 'dn-computer-login',
			click: function() {
				r.loginHelp.hidden = !r.loginHelp.hidden;
				loginStart.setAttribute('aria-expanded', String(!r.loginHelp.hidden));
				if (r.loginHelp.hidden) return;
				var before = Date.parse(self.st.updatedAt);
				self.loginBefore = Number.isFinite(before) ? before : null;
				self.paintLoginResult(self.st, r.loginResult, self.loginBefore);
				return self.loadLoginCode();
			} }, 'Войти через Госуслуги с компьютера');
		var loginMac = E('a', { 'class': 'cbi-button cbi-button-action', href: 'dnevnik-router-login://login',
			click: function() { if (r.loginHelp.hidden) loginStart.click(); } }, 'Открыть помощник на Mac');
		var launcherHint = E('p', { 'class': 'dn-hint' });
		var helperArchive = E('a', { 'class': 'cbi-button cbi-button-action',
			href: 'https://github.com/Rombaldo/dz-OpenWRT/releases/download/v0.30.3/dnevnik-login-helper.zip' });
		var launcherFiles = { 'macOS': 'Откройте start-macos.command.',
			'Windows': 'Откройте start-windows.cmd.', 'Linux': 'Выполните sh start-linux.sh.' };
		var system = E('select', { 'class': 'cbi-input-select', 'aria-label': 'Система компьютера',
			change: function() { showLauncher(system.value); } },
			Object.keys(launcherFiles).map(function(name) { return E('option', { value: name }, name); }));
		function showLauncher(name) {
			helperArchive.textContent = 'Скачать помощник для ' + name;
			launcherHint.textContent = 'Распакуйте ZIP. ' + launcherFiles[name] +
				' Вставьте код подключения из этого раздела и войдите в открывшемся браузере.';
		}
		showLauncher(system.value);
		r.loginHelp = E('div', { id: 'dn-computer-login' }, [
			E('div', { 'class': 'dn-btns' }, [ system, helperArchive ]),
			launcherHint,
			E('p', { 'class': 'dn-hint' }, 'На компьютере нужны Python 3 и доступ к роутеру по SSH. Код копируйте только из своей LuCI в доверенной сети.'),
			r.loginCodeBox, r.loginDownloadNote,
			r.loginResult
		]);
		r.loginHelp.hidden = true;
		return E('section', { 'class': 'dn-card', 'aria-labelledby': 'dn-login-title' }, [
			E('h3', { id: 'dn-login-title', 'class': 'dn-title' }, 'Вход в Дневник.ру'),
			E('div', { 'class': 'dn-btns' }, [ loginMac, loginStart ]),
			r.loginHelp,
			E('details', { 'class': 'dn-hint' }, [
				E('summary', {}, 'Логин и пароль Дневник.ру'),
				E('p', {}, [ 'Для профилей, у которых работает отдельный пароль Дневник.ру. ', r.passwordLogin ])
			]),
			E('div', { 'class': 'dn-btns' }, [ r.logout, r.restore ])
		]);
	},

	render: function(data) {
		var self = this, st = data[0], text = (data[1] && data[1].text) || 'Журнал пока пуст.', r = this.refs = {};
		var kv = function(key, node) { return E('div', {}, [ E('p', { 'class': 'dn-k' }, key), node ]); };
		var val = function(name) { return (r[name] = E('p', { 'class': 'dn-v' }, '—')); };

		r.pill = E('span', { 'class': 'dn-pill' }, '…');
		r.link = E('a', { href: '#', target: '_blank', rel: 'noopener' }, '');
		r.link2 = E('a', { href: '#', target: '_blank', rel: 'noopener' }, '');
		r.note = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.savenote = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.refresh = E('button', { 'class': 'cbi-button cbi-button-action', click: function() { return self.doRefresh(); } }, 'Обновить сейчас');
		r.open = E('a', { 'class': 'cbi-button cbi-button-action', href: st.url, target: '_blank', rel: 'noopener' }, 'Открыть дневник');
		r.fpill = E('span', { 'class': 'dn-pill' }, '…');
		r.fstate = E('p', { 'class': 'dn-v' }, '');
		r.fnote = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.fpw = E('input', { 'class': 'cbi-input-password', type: 'password', autocomplete: 'new-password', maxlength: 128 });
		r.fpw2 = E('input', { 'class': 'cbi-input-password', type: 'password', autocomplete: 'new-password', maxlength: 128 });
		r.fhint = E('input', { 'class': 'cbi-input-text', type: 'text', maxlength: 100, placeholder: 'например: имя собаки и год' });
		r.devpill = E('span', { 'class': 'dn-pill' }, '…');
		r.devbox = E('div', {});
		r.devnote = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.rpill = E('span', { 'class': 'dn-pill' }, '…');
		r.rurl = E('a', { href: '#', target: '_blank', rel: 'noopener' }, '—');
		r.rstate = E('p', { 'class': 'dn-v' }, '');
		r.rnote = E('div', { 'class': 'dn-note', style: 'display:none' });
		r.chk = E('div', { 'class': 'dn-chks' });
		r.rcmd = E('div', { 'class': 'dn-code' }, '');
		r.rhow = E('div', {}, [
			E('p', { 'class': 'dn-hint' }, 'Чтобы дневник открывался не только дома, выполните на роутере по SSH (нужен пароль семьи и бесплатный аккаунт Tailscale; команда сама скажет, что нажать в браузере):'),
			r.rcmd
		]);
		r.invite = E('textarea', { 'class': 'dn-invite cbi-input-textarea', readonly: 'readonly', style: 'display:none' });
		r.rdoc = E('button', { 'class': 'cbi-button cbi-button-action', click: function() { return self.doDoctor(); } }, 'Проверить всё');
		r.rinvite = E('button', { 'class': 'cbi-button', click: function() { return self.doInvite(); } }, 'Приглашение для семьи');
		r.fset = E('button', { 'class': 'cbi-button cbi-button-action', click: function() { return self.doFamilySet(); } }, 'Задать пароль');
		r.foff = E('button', { 'class': 'cbi-button cbi-button-negative', style: 'display:none', click: function() { return self.doFamilyOff(); } }, 'Отключить пароль');

		var linkBox = E('p', { 'class': 'dn-v' }, [ r.link, E('br'), r.link2 ]);

		r.every = E('select', { 'class': 'cbi-input-select' }, EVERY.map(function(n) {
			return E('option', Object.assign({ value: n }, n === st.every ? { selected: 'selected' } : {}), n === 60 ? 'раз в час' : 'каждые ' + n + ' минут');
		}));
		r.from = E('select', { 'class': 'cbi-input-select' }, hourOptions(0, 23, st.from, ':00'));
		r.to = E('select', { 'class': 'cbi-input-select' }, hourOptions(1, 24, st.to, ':00'));
		r.name = E('input', { 'class': 'cbi-input-text', type: 'text', maxlength: 40, value: st.name || '', placeholder: 'как на сайте' });
		r.which = E('select', { 'class': 'cbi-input-select', change: function() { return self.poll(); } }, [
			E('option', { value: 'sync' }, 'Данные с сайта'), E('option', { value: 'update' }, 'Обновление программы')
		]);
		r.log = E('pre', { 'class': 'dn-log' }, text);

		var node = E('div', { 'class': 'dn' }, [
			E('style', STYLE),
			E('h2', { name: 'content' }, 'Дневник'),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Состояние'), r.pill ]),
				E('div', { 'class': 'dn-grid' }, [
					kv('Версия программы', val('version')), kv('Ученик', val('student')), kv('Вход в Дневник.ру', val('login')),
					kv('Последнее обновление', val('updated')), kv('Следующее обновление', val('next')), kv('Адрес страницы', linkBox)
				]),
				E('div', { 'class': 'dn-btns' }, [ r.open, r.refresh ]),
				r.note
			]),
			E('div', { 'class': 'dn-tools' }, [ this.versionCard(), this.loginCard(st) ]),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Пароль семьи'), r.fpill ]),
				r.fstate,
				E('p', { 'class': 'dn-hint' }, 'Один общий пароль на всю семью. Каждое устройство вводит его один раз и запоминает на полгода. Старый пароль знать не нужно: забыли — просто задайте новый здесь, и все устройства войдут заново.'),
				E('div', { 'class': 'dn-pform' }, [
					E('label', {}, 'Новый пароль'), r.fpw,
					E('label', {}, 'Повторите пароль'), r.fpw2,
					E('label', {}, 'Подсказка (по желанию)'), r.fhint
				]),
				E('p', { 'class': 'dn-hint' }, 'Пароль может быть любым, даже из одного символа, но короткий легко подобрать, особенно если дневник открыт из интернета: лучше фраза из нескольких слов. Подсказку видит каждый на экране входа, поэтому сам пароль в ней писать нельзя.'),
				E('div', { 'class': 'dn-btns' }, [ r.fset, r.foff ]),
				r.fnote
			]),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Устройства и входы'), r.devpill ]),
				r.devbox,
				E('div', { 'class': 'dn-btns' }, [
					E('button', { 'class': 'cbi-button', click: function() { return self.doDevices(); } }, 'Обновить список'),
					E('button', { 'class': 'cbi-button cbi-button-negative', click: function() { return self.doClearLogins(); } }, 'Очистить журнал')
				]),
				r.devnote,
				E('p', { 'class': 'dn-hint' }, 'Устройства различаются по типу и браузеру (имя можно задать при включении уведомлений). Адреса не записываются; из интернета роутер видит только «из интернета», а не чей именно адрес.')
			]),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Доступ из интернета и проверка'), r.rpill ]),
				E('div', { 'class': 'dn-grid' }, [ kv('Адрес для семьи', E('p', { 'class': 'dn-v' }, [ r.rurl ])), kv('Состояние', r.rstate) ]),
				r.rhow,
				E('div', { 'class': 'dn-btns' }, [ r.rdoc, r.rinvite ]),
				r.rnote, r.invite, r.chk
			]),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Настройки') ]),
				E('div', { 'class': 'dn-form' }, [
					E('label', {}, 'Обновлять'), r.every,
					E('label', {}, 'Работать с'), r.from,
					E('label', {}, 'До'), r.to,
					E('label', {}, 'Имя в шапке'), r.name
				]),
				E('p', { 'class': 'dn-hint' }, 'Ночью на сайт не ходим. Чаще раза в 10 минут не стоит: сайт может начать ограничивать вход. Имя в шапке можно оставить пустым, тогда берётся имя ученика с сайта.'),
				E('div', { 'class': 'dn-btns' }, [ E('button', { 'class': 'cbi-button cbi-button-save', click: function() { return self.doSave(); } }, 'Сохранить') ]),
				r.savenote
			]),
			E('div', { 'class': 'dn-card' }, [
				E('div', { 'class': 'dn-head' }, [ E('p', { 'class': 'dn-title' }, 'Журнал'), r.which ]),
				r.log
			])
		]);

		this.paint(st);
		this.paintRemote(data[2]);
		this.paintDevices(data[3]);
		poll.add(function() { return self.poll(); }, 5);
		return node;
	}
});
