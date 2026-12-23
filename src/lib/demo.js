/**
 * 첫 화면의 예시 전산. 상태·동작·그리기가 모두 여기 있습니다.
 *
 * 고객사의 실제 화면을 보여 줄 수 없어, 지어낸 회사로 작은 전산을 만들었습니다.
 * 빌드할 때(DemoSystem.astro)와 브라우저에서 같은 render() 를 부르므로, 자바스크립트가
 * 꺼져 있어도 첫 상태가 그대로 보이고 두 화면이 어긋나지 않습니다.
 *
 * 문구와 자료는 content/demo.yml 에 있습니다. 아무 값도 밖으로 보내거나 저장하지 않습니다.
 */

export const PANELS = ['entry', 'requests', 'closing', 'log'];
export const MAX_QTY = 999;

const esc = (value) =>
	String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (template, values) =>
	template.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? values[key] : whole));

/** 처음 상태. 시각은 실제 시계가 아니라 정해 둔 값에서 1분씩 흐릅니다. */
export function initialState(data) {
	const state = {
		panel: 'entry',
		clients: data.clients.map((client) => ({ ...client })),
		rows: data.rows.map((row) => ({ ...row })),
		requests: data.requestList.map((request) => ({ ...request, status: 'waiting' })),
		draft: { client: data.clients[0].id, item: data.items[0].id, qty: 10 },
		closed: false,
		reason: 0,
		clock: 14 * 60 + 5,
		log: [],
		// 한 번이라도 만졌는지. 만지기 전에는 추가 버튼이 눈에 띄게 깜빡입니다.
		touched: false,
		changed: null,
	};
	state.log = data.rows
		.map((row, i) => ({ time: 13 * 60 + 20 + i * 14, who: 'field', text: rowText(state, data, row) }))
		.reverse();
	return state;
}

const nameOf = (list, id) => list.find((entry) => entry.id === id);
const priceOf = (data, row) => nameOf(data.items, row.item).price * row.qty;

function rowText(state, data, row) {
	return fill(data.log.add, {
		client: nameOf(state.clients, row.client).name,
		item: nameOf(data.items, row.item).name,
		n: row.qty,
	});
}

function record(state, who, text) {
	state.clock += 1;
	state.log.unshift({ time: state.clock, who, text });
}

const openRequests = (state) => state.requests.filter((r) => r.status !== 'approved').length;

/** 사용자의 동작 하나를 상태에 적용합니다. 받아들일 수 없는 동작이면 아무것도 바꾸지 않습니다. */
export function act(state, data, action, value) {
	state.changed = null;
	state.touched = true;
	if (action === 'panel') {
		if (PANELS.includes(value)) state.panel = value;
		return;
	}
	if (action === 'reset') {
		const panel = state.panel;
		Object.assign(state, initialState(data), { panel });
		return;
	}
	if (action === 'add') {
		const qty = Math.floor(Number(state.draft.qty));
		if (state.closed || !(qty >= 1 && qty <= MAX_QTY)) return;
		const row = { client: state.draft.client, item: state.draft.item, qty };
		state.rows.push(row);
		state.changed = row.client;
		record(state, 'field', rowText(state, data, row));
		return;
	}
	if (action === 'approve' || action === 'return' || action === 'undo') {
		const request = state.requests.find((r) => r.id === value);
		if (!request || state.closed) return;
		request.status = { approve: 'approved', return: 'returned', undo: 'waiting' }[action];
		if (action === 'approve' && request.effect === 'addClient') state.clients.push({ ...data.newClient });
		record(state, 'office', fill(data.log[action], { name: request.name }));
		return;
	}
	if (action === 'close' && !state.closed && openRequests(state) === 0) {
		state.closed = true;
		record(state, 'office', data.log.close);
		return;
	}
	if (action === 'reopen' && state.closed) {
		state.closed = false;
		record(state, 'office', fill(data.log.reopen, { name: data.closing.reasons[state.reason] }));
	}
}

/* ── 그리기 ── */

const number = (n) => n.toLocaleString('en-US');
const clock = (minutes) =>
	`${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const icon = (path) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
const LOCK = icon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const button = (action, label, { value = '', kind = '' } = {}) =>
	`<button type="button" class="demo-btn ${kind}" data-act="${action}" data-value="${esc(value)}" data-key="${action}:${esc(value)}">${esc(label)}</button>`;
const options = (list, selected) =>
	list
		.map((o) => `<option value="${esc(o.id)}"${o.id === selected ? ' selected' : ''}>${esc(o.name)}</option>`)
		.join('');

function totals(state, data) {
	const today = state.rows.reduce((sum, row) => sum + priceOf(data, row), 0);
	const boxes = state.rows.reduce((sum, row) => sum + row.qty, 0);
	const perClient = state.clients
		.map((client) => ({
			...client,
			sum:
				client.base +
				state.rows.filter((r) => r.client === client.id).reduce((s, r) => s + priceOf(data, r), 0),
		}))
		// 거래가 아직 없는 새 거래처는 명세서에 올리지 않습니다.
		.filter((client) => client.sum > 0);
	return {
		today,
		boxes,
		perClient,
		month: perClient.reduce((sum, client) => sum + client.sum, 0),
		count: data.baseCount + state.rows.length,
	};
}

const views = {
	entry(state, data) {
		const { entry } = data;
		const money = (n) => esc(fill(data.money, { n: number(n) }));
		const sum = totals(state, data);
		const mark = (on) => (on ? ' class="is-changed"' : '');
		const form = state.closed
			? `<div class="demo-locked"><span class="demo-state is-locked">${LOCK}${esc(entry.locked)}</span>${button('panel', data.menu.closing, { value: 'closing' })}</div>`
			: `<form class="demo-form" data-form="add">
				<label><span>${esc(entry.client)}</span><select data-draft="client" data-key="client">${options(state.clients, state.draft.client)}</select></label>
				<label><span>${esc(entry.item)}</span><select data-draft="item" data-key="item">${options(data.items, state.draft.item)}</select></label>
				<label class="demo-form__qty"><span>${esc(entry.qty)}</span><input type="number" inputmode="numeric" min="1" max="${MAX_QTY}" step="1" required value="${esc(state.draft.qty)}" data-draft="qty" data-key="qty"></label>
				<button type="submit" class="demo-btn is-main${state.touched ? '' : ' is-hint'}" data-key="add">${esc(entry.add)}</button>
			</form>`;
		const rows = state.rows
			.map(
				(row, i) => `<tr${mark(state.changed && i === state.rows.length - 1)}><td>${esc(nameOf(state.clients, row.client).name)}</td><td>${esc(nameOf(data.items, row.item).name)}</td><td class="num">${number(row.qty)}</td><td class="num">${money(priceOf(data, row))}</td></tr>`
			)
			.join('');
		return `<div class="demo-entry">
			<div class="demo-entry__work">${form}
				<div class="demo-scroll" tabindex="0" role="group" aria-label="${esc(data.menu.entry)}"><table class="demo-table"><thead><tr><th scope="col">${esc(entry.client)}</th><th scope="col">${esc(entry.item)}</th><th scope="col" class="num">${esc(entry.qty)}</th><th scope="col" class="num">${esc(entry.amount)}</th></tr></thead><tbody>${rows}</tbody></table></div>
			</div>
			<div class="demo-papers">
				<section class="demo-paper"><h3>${esc(entry.daily)}</h3><dl>
					<div${mark(state.changed)}><dt>${esc(entry.count)}</dt><dd>${number(state.rows.length)}</dd></div>
					<div${mark(state.changed)}><dt>${esc(entry.boxes)}</dt><dd>${number(sum.boxes)}</dd></div>
					<div class="demo-paper__sum${state.changed ? ' is-changed' : ''}"><dt>${esc(entry.total)}</dt><dd>${money(sum.today)}</dd></div>
				</dl></section>
				<section class="demo-paper"><h3>${esc(entry.statement)} <small>${esc(entry.month)}</small></h3><dl>
					${sum.perClient.map((c) => `<div${mark(state.changed === c.id)}><dt>${esc(c.name)}</dt><dd>${money(c.sum)}</dd></div>`).join('')}
				</dl></section>
			</div>
		</div>`;
	},

	requests(state, data) {
		const t = data.requests;
		return `<ul class="demo-list">${state.requests
			.map((r) => {
				const actions = state.closed
					? ''
					: r.status === 'waiting'
						? button('return', t.return, { value: r.id }) + button('approve', t.approve, { value: r.id, kind: 'is-main' })
						: r.status === 'returned'
							? button('undo', t.undo, { value: r.id })
							: '';
				return `<li><div class="demo-list__text"><strong>${esc(r.name)}</strong><span>${esc(r.detail)}</span></div><span class="demo-state is-${r.status}">${esc(t[r.status])}</span><div class="demo-list__actions">${actions}</div></li>`;
			})
			.join('')}</ul>`;
	},

	closing(state, data) {
		const t = data.closing;
		const sum = totals(state, data);
		const open = openRequests(state);
		const foot = state.closed
			? `<label><span>${esc(t.reason)}</span><select data-reason data-key="reason">${t.reasons.map((r, i) => `<option value="${i}"${i === state.reason ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></label>${button('reopen', t.reopen)}`
			: `<button type="button" class="demo-btn is-main" data-act="close" data-value="" data-key="close:"${open > 0 ? ' disabled' : ''}>${open > 0 ? LOCK : ''}${esc(t.close)}</button>`;
		return `<dl class="demo-figures">
				<div><dt>${esc(t.entries)}</dt><dd>${number(sum.count)}</dd></div>
				<div><dt>${esc(t.open)}</dt><dd>${open > 0 ? button('panel', `${open} →`, { value: 'requests', kind: 'is-alert' }) : '0'}</dd></div>
				<div><dt>${esc(t.amount)}</dt><dd>${esc(fill(data.money, { n: number(sum.month) }))}</dd></div>
			</dl>
			<div class="demo-close">${foot}</div>`;
	},

	log(state, data) {
		return `<ol class="demo-log" tabindex="0" aria-label="${esc(data.menu.log)}">${state.log
			.map((l) => `<li><time>${clock(l.time)}</time><span class="demo-log__who">${esc(data.roles[l.who])}</span><span>${esc(l.text)}</span></li>`)
			.join('')}</ol>`;
	},
};

/** 지금 열린 화면의 HTML */
export function renderPanel(state, data) {
	return views[state.panel](state, data);
}

/** 메뉴 옆 숫자 (처리하지 않은 신청) */
export { openRequests };
