import * as L from './logic.js';
import * as S from './store.js';
import * as AI from './ai.js';

let data = S.load();
const app = document.getElementById('app');
const picker = document.getElementById('picker');
const ui = { view: 'home', toast: '' };

// ---------- 도우미 ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => L.localDate();
const nowTime = () => new Date().toTimeString().slice(0, 5);
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
const WEEK = '일월화수목금토';
const STATUS = { good: '운동 충분', warn: '보통', bad: '운동 부족' };

const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  drop: '<path d="M12 3C12 3 5.5 10.5 5.5 15a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3 12 3z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shot: '<path d="M18 2l4 4M17 7l3-3M19 9l-9 9-4-4 9-9M9 13l2 2M12 10l2 2M6 18l-4 4M5 13l6 6"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
const btn = (label, act, arg = '', cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
const seg = (act, options, selected, cls = '') =>
  `<div class="seg ${cls}">${options.map((o) => {
    const [value, label] = Array.isArray(o) ? o : [o, o];
    const on = Array.isArray(selected) ? selected.includes(value) : String(selected) === String(value);
    return `<button type="button" class="btn ${on ? 'on' : ''}" aria-pressed="${on}" data-act="${act}" data-arg="${esc(value)}">${esc(label)}</button>`;
  }).join('')}</div>`;
const card = (inner, cls = '') => `<div class="card ${cls}">${inner}</div>`;
const row = (a, b) => `<div class="row"><span class="mute">${a}</span><b>${b}</b></div>`;
const chip = (text, cls = '') => `<span class="chip ${cls}">${text}</span>`;
const head = (title, back = 'home') => `<header class="row"><h1>${title}</h1>${btn('닫기', 'go', back, 'small')}</header>`;
const label = (t) => `<div class="label">${t}</div>`;
const field = (name, text, value, type = 'number', placeholder = '') =>
  `<label class="field"><span>${text}</span><input name="${name}" type="${type}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></label>`;
const values = () => Object.fromEntries([...app.querySelectorAll('input[name], select[name], textarea[name]')].map((i) => [i.name, i.value.trim()]));

function persist() {
  try { S.save(data); } catch { toast('저장 공간 부족'); }
}
function toast(text) {
  ui.toast = text;
  render();
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { ui.toast = ''; document.querySelector('.toast')?.remove(); }, 2500);
}
function go(view, extra = {}) {
  Object.assign(ui, extra, { view });
  render();
  window.scrollTo(0, 0);
}
function addEntry(entry) {
  data.entries.push({ id: uid(), date: today(), time: nowTime(), ...entry });
  persist();
}

// ---------- 홈 ----------
function banner() {
  const ph = L.phaseFor(data.periods, today());
  if (!ph) return btn('생리 시작일 입력', 'go', 'period', 'wide');
  const range = ph.endDate ? `${L.md(ph.startDate)}~${L.md(ph.endDate)}` : `${L.md(ph.startDate)}~`;
  return `<div class="banner phase-${ph.key}">${chip(ph.diet)}${chip(ph.fasting)}${chip(ph.exercise)}<span class="range">${range}</span></div>`;
}

function entryLine(e) {
  const text = {
    meal: () => [`${e.slot} ${e.time}`, `${fmt(e.kcal)} · 단백 ${fmt(e.protein)}g`],
    treadmill: () => [`러닝+걷기 ${Math.round(e.minutes)}분`, `${e.km ?? '-'}km · ${fmt(e.kcal)}`],
    cardio: () => [`${e.kind} ${e.minutes}분`, `${e.km}km · ${fmt(e.kcal)}`],
    strength: () => [`근력 ${e.part}`, `${e.dumbbell ? `${e.dumbbell}kg · ` : ''}${e.minutes}분`],
    house: () => [e.name, `약 ${e.minutes}분 · ${fmt(e.kcal)}`],
    note: () => ['메모', e.text],
  }[e.type]();
  return `<button type="button" class="entry" data-act="remove" data-arg="${e.id}" aria-label="${esc(text.join(' '))} 삭제"><span>${esc(text[0])}</span><b>${esc(text[1])}</b></button>`;
}

function homeView() {
  const date = today();
  const sum = L.daySummary(data, date);
  const hour = new Date().getHours();
  const notice = L.periodNotice(L.predict(data.periods, data.profile.cycle), date);
  const due = L.wegovyDue(data, date);
  const need = L.needsExercise(sum, hour);
  const has = sum.entries.length > 0 || sum.steps > 0;
  const events = data.events[date] || [];

  const status = has || need
    ? `<button type="button" class="btn flex status-${sum.status}" data-act="go" data-arg="stats">${need && sum.status !== 'good' ? '운동 필요' : STATUS[sum.status]}</button>` : '';
  const summary = has ? `
    <div class="stats">
      <button type="button" class="card" data-act="go" data-arg="stats"><small>섭취</small><b>${fmt(sum.intake)}</b></button>
      <button type="button" class="card" data-act="go" data-arg="stats"><small>소모</small><b>${fmt(sum.burn)}</b></button>
      <button type="button" class="card" data-act="go" data-arg="stats"><small>차이</small><b>${sum.intake - sum.burn > 0 ? '+' : ''}${fmt(sum.intake - sum.burn)}</b></button>
    </div>
    ${sum.entries.length ? card(sum.entries.map(entryLine).join('')) : ''}` : '';

  return `
    <header class="row"><h1>${L.md(date)} ${WEEK[L.weekday(date)]}</h1>${btn('설정', 'go', 'settings', 'small')}</header>
    ${banner()}
    ${notice ? `<div>${chip(notice, 'pink')}</div>` : ''}
    ${summary}
    ${status || due ? `<div class="line">${status}${due ? btn(`${icon('shot')}주사`, 'go', 'wegovy', 'flex outline') : ''}</div>` : ''}
    <form class="inputbar" data-form="quick">
      <input name="quick" aria-label="사진 또는 글 입력" placeholder="사진 · 글" autocomplete="off" enterkeyhint="send">
      <button type="button" class="plus" data-act="plus" aria-label="사진 추가">${icon('plus')}</button>
    </form>
    <div class="line">${['근력', '유산소', '집안일'].map((t) => btn(t, 'exercise', t, 'flex tall')).join('')}</div>
    <div class="line">${btn(`${icon('drop', 'pinkfill')}생리`, 'go', 'period', 'flex')}${btn(`${icon('chart')}인바디`, 'go', 'inbody', 'flex')}</div>
    ${label('오늘 일정')}
    ${events.length ? events.map((t) => card(`<b>${esc(L.findRule(t, L.parseWorkRules(data.settings.workRules))?.label || t)}</b>`)).join('')
    : card(`<span class="mute">${data.settings.calendarUrl ? '일정 없음' : '캘린더 미연결'}</span>`)}`;
}

// ---------- 운동 ----------
function openExercise(tab) {
  go('exercise', {
    ex: { tab, part: '하체', dumbbell: 3, strengthMin: 20, kind: '걷기', pace: 10, cardioMin: 30, house: [] },
  });
}

function exerciseView() {
  const x = ui.ex;
  const kg = L.currentWeight(data, today());
  let body = '';
  if (x.tab === '근력') {
    const last = data.entries.filter((e) => e.type === 'strength' && e.part === x.part).at(-1);
    body = `${label('부위')}${seg('exPart', ['하체', '상체', '복근'], x.part, 'sub')}
      ${x.part !== '복근' ? `${label('아령 kg')}${seg('exDumbbell', [1, 2, 3, 4, 5, 6, 8, 10, 12, 15], x.dumbbell, 'sub grid5')}` : ''}
      ${label('시간 (분)')}${seg('exStrengthMin', [10, 20, 30, 40, 60], x.strengthMin, 'sub')}
      ${last ? card(row(`지난 ${x.part} ${L.md(last.date)}`, `${last.dumbbell ? `${last.dumbbell}kg · ` : ''}${last.minutes}분`)) : ''}`;
  } else if (x.tab === '유산소') {
    const est = L.cardioEstimate(x.kind, x.pace, x.cardioMin, kg);
    body = `${label('종류')}${seg('exKind', ['러닝', '걷기'], x.kind, 'sub')}
      ${label('페이스 (분/km)')}${seg('exPace', x.kind === '러닝' ? [5, 6, 7, 8, 9] : [9, 10, 11, 13, 15], x.pace, 'sub')}
      ${label('시간 (분)')}${seg('exCardioMin', [10, 20, 30, 45, 60], x.cardioMin, 'sub')}
      ${card(row('예상 거리', `${est.km} km`) + row('예상 소모', `약 ${est.kcal}`))}`;
  } else {
    const names = Object.keys(L.HOUSEWORK);
    const custom = x.house.filter((n) => !names.includes(n));
    body = `<div class="grid2">${[...names, ...custom].map((n) =>
      `<button type="button" class="btn tall ${x.house.includes(n) ? 'sel' : ''}" aria-pressed="${x.house.includes(n)}" data-act="exHouse" data-arg="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <form class="line" data-form="house"><input class="text" name="house" placeholder="직접 입력" aria-label="집안일 직접 입력" autocomplete="off"><button class="btn">추가</button></form>
      ${x.house.length ? card(x.house.map((n) => {
        const e = L.houseEstimate(n, kg, data.settings.houseMin);
        return row(esc(n), `약 ${e.min}분 · ${e.kcal}`);
      }).join('')) : ''}`;
  }
  return `${head('운동')}${seg('exTab', ['근력', '유산소', '집안일'], x.tab)}${body}${btn('저장', 'exSave', '', 'primary bottom')}`;
}

function saveExercise() {
  const x = ui.ex;
  const kg = L.currentWeight(data, today());
  if (x.tab === '근력') {
    const dumbbell = x.part === '복근' ? null : x.dumbbell;
    addEntry({ type: 'strength', part: x.part, dumbbell, minutes: x.strengthMin, kcal: L.strengthKcal(x.part, dumbbell, x.strengthMin, kg) });
  } else if (x.tab === '유산소') {
    const est = L.cardioEstimate(x.kind, x.pace, x.cardioMin, kg);
    addEntry({ type: 'cardio', kind: x.kind, pace: x.pace, minutes: x.cardioMin, ...est });
  } else {
    if (!x.house.length) return toast('집안일 선택');
    for (const name of x.house) {
      const e = L.houseEstimate(name, kg, data.settings.houseMin);
      addEntry({ type: 'house', name, minutes: e.min, kcal: e.kcal });
    }
  }
  go('home');
}

// ---------- 사진 · 글 분석 ----------
function pickPhotos(forInbody = false) {
  ui.forInbody = forInbody;
  picker.value = '';
  picker.click();
}
picker.addEventListener('change', () => {
  const files = [...picker.files];
  if (!files.length) return;
  releasePreview();
  go('preview', { files, preview: URL.createObjectURL(files[0]), masked: '' });
  if (ui.forInbody) showMask();
});
// 가린 결과를 눈으로 확인한 뒤 보낸다
async function showMask() {
  try {
    ui.masked = await AI.prepareImage(ui.files[0], true);
    if (ui.view === 'preview') render();
  } catch {
    toast('사진을 열 수 없음');
  }
}
function releasePreview() {
  if (ui.preview) URL.revokeObjectURL(ui.preview);
  ui.preview = null;
}

function previewView() {
  return `${head('사진')}
    <img class="photo" src="${ui.masked || ui.preview}" alt="선택한 사진 미리보기">
    <div class="line wrap">${ui.files.length > 1 ? chip(`${ui.files.length}장 · 첫 장 미리보기`) : ''}${ui.masked ? chip('번호·이름이 보이면 닫기', 'pink') : ''}</div>
    <div class="bottom col">
      ${ui.masked
    ? `${btn('가린 사진으로 분석', 'analyze', 'mask', 'primary')}${btn('가리지 않기', 'unmask')}`
    : `${btn('분석', 'analyze', '', 'primary')}${btn('상단 가리기 (인바디)', 'mask')}`}
    </div>`;
}

async function runAnalysis(mask) {
  const files = ui.files;
  releasePreview();
  const queue = [];
  let failed = 0;
  let lastError = '';
  for (let i = 0; i < files.length; i += 1) {
    go('busy', { progress: `${i + 1} / ${files.length}` });
    try {
      const image = await AI.prepareImage(files[i], mask);
      const { result, model } = await AI.analyze(data.settings, { image });
      data.settings.model = model;
      if (result.type === 'other') failed += 1;
      else queue.push(result);
    } catch (error) {
      failed += 1;
      lastError = error.message;
    }
  }
  ui.files = [];
  persist();
  nextResult(queue);
  if (failed) toast(lastError || `인식 못 함 ${failed}장`);
}

async function submitText(text) {
  const quick = L.parseQuickText(text);
  if (quick?.type === 'weight') {
    data.weights[today()] = quick.value;
    persist();
    return toast(`체중 ${quick.value}kg 저장`);
  }
  if (quick?.type === 'steps') {
    data.steps[today()] = quick.value;
    persist();
    return toast(`걸음 ${fmt(quick.value)} 저장`);
  }
  if (!data.settings.geminiKey) {
    addEntry({ type: 'note', text });
    return toast('메모 저장 · API 키 없음');
  }
  go('busy', { progress: '' });
  try {
    const { result, model } = await AI.analyze(data.settings, { text });
    data.settings.model = model;
    if (result.type === 'meal') return nextResult([result]);
    addEntry({ type: 'note', text });
    go('home');
  } catch (error) {
    addEntry({ type: 'note', text });
    go('home');
    toast(`${error.message} · 메모 저장`);
  }
}

function nextResult(queue) {
  if (!queue.length) return go('home');
  const [result, ...rest] = queue;
  if (result.type === 'meal') result.slot = L.mealSlot(new Date().getHours());
  go('result', { result, queue: rest });
}

function resultView() {
  const r = ui.result;
  let body = '';
  if (r.type === 'treadmill') {
    body = `<div>${chip('러닝머신', 'sel')}</div>${card(
      field('minutes', '시간 (분)', r.minutes) + field('km', '거리 km', r.km) + field('speed', '평균 km/h', r.speed) +
      field('kcal', '칼로리', r.kcal) + field('hrAvg', '심박 평균', r.hrAvg) + field('hrMax', '심박 최대', r.hrMax))}
      ${card(field('runMinutes', '러닝 시간 (선택)', r.runMinutes))}`;
  } else if (r.type === 'inbody') {
    body = `<div>${chip('인바디', 'sel')}</div>${card(
      field('datetime', '검사일시', r.datetime, 'text', '2027-01-01 09:00') +
      L.INBODY_FIELDS.map(([k, name, unit]) => field(k, `${name} ${unit}`, r[k])).join(''))}
      <details class="card"><summary>부위별</summary>${L.INBODY_SEGMENTS.map(([k, name]) => field(k, `${name} kg`, r[k])).join('')}</details>`;
  } else {
    const items = r.items || [];
    const total = (k) => items.reduce((a, it) => a + (Number(it[k]) || 0), 0);
    const ph = L.phaseFor(data.periods, today());
    const eaten = L.daySummary(data, today());
    const carbNow = eaten.carb + total('carb');
    body = `<div class="line">${chip('식사', 'sel')}</div>${seg('mealSlot', ['아침', '점심', '저녁', '간식'], r.slot, 'sub')}
      ${card(items.map((it, i) => field(`kcal${i}`, esc(it.name), it.kcal)).join('') || '<span class="mute">음식 없음</span>')}
      ${card(row('합계 (추정)', fmt(total('kcal'))) +
        `<div class="line wrap">${chip(`탄 ${fmt(total('carb'))}g`)}${chip(`단 ${fmt(total('protein'))}g`)}${chip(`지 ${fmt(total('fat'))}g`)}</div>` +
        (ph ? `<div class="line wrap">${chip(carbNow <= ph.carbMax ? '탄수 OK' : '탄수 초과', carbNow <= ph.carbMax ? 'status-good' : 'status-bad')}${chip(`오늘 탄수 ${fmt(carbNow)}/${ph.carbMax}g`)}</div>` : ''))}`;
  }
  return `${head('인식 결과')}${body}<div class="line bottom">${btn('버리기', 'discard', '', 'flex')}${btn('확인 · 저장', 'confirm', '', 'primary flex2')}</div>`;
}

function confirmResult() {
  const r = ui.result;
  const v = values();
  if (r.type === 'treadmill') {
    if (!num(v.minutes)) return toast('시간 확인');
    addEntry({ type: 'treadmill', ...Object.fromEntries(['minutes', 'km', 'speed', 'kcal', 'hrAvg', 'hrMax', 'runMinutes'].map((k) => [k, num(v[k])])) });
  } else if (r.type === 'inbody') {
    if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(v.datetime)) return toast('검사일시 확인');
    const record = { datetime: v.datetime };
    for (const [k] of [...L.INBODY_FIELDS, ...L.INBODY_SEGMENTS]) record[k] = num(v[k]);
    data.inbody = L.upsertInbody(data.inbody, record);
    persist();
    ui.inbodyNew = record.datetime;
    if (!ui.queue.length) return go('inbody', { ibTab: '직전', ibMore: '' });
  } else {
    const items = (r.items || []).map((it, i) => ({ ...it, kcal: num(v[`kcal${i}`]) || 0 }));
    const total = (k) => Math.round(items.reduce((a, it) => a + (Number(it[k]) || 0), 0));
    addEntry({ type: 'meal', slot: r.slot, items: items.map((it) => String(it.name)), kcal: total('kcal'), carb: total('carb'), protein: total('protein'), fat: total('fat') });
  }
  nextResult(ui.queue);
}

// ---------- 그래프 ----------
function lineChart(points, name) {
  if (points.length < 2) return '';
  const lo = Math.min(...points);
  const span = Math.max(...points) - lo || 1;
  const xy = points.map((p, i) => [8 + (i * 324) / (points.length - 1), 40 - ((p - lo) / span) * 32]);
  return `<svg class="chart" viewBox="0 0 340 48" role="img" aria-label="${esc(name)} 변화"><polyline points="${xy.map((p) => p.join(',')).join(' ')}"/>${xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join('')}</svg>`;
}

// ---------- 인바디 ----------
function inbodyView() {
  const list = data.inbody;
  const add = btn('결과지 올리기', 'inbodyAdd', '', 'primary bottom');
  if (!list.length) return `${head('인바디')}${card('<span class="mute">기록 없음</span>')}${add}`;
  const cur = list.at(-1);
  const base = ui.ibTab === '처음' ? list[0] : list.at(-2);
  const delta = (k, good) => {
    if (!base || base === cur || base[k] == null || cur[k] == null) return '';
    const d = Math.round((cur[k] - base[k]) * 100) / 100;
    if (!d) return chip('－');
    const cls = !good ? '' : Math.sign(d) === good ? 'status-good' : 'status-warn';
    return chip(`${d > 0 ? '▲' : '▼'}${Math.abs(d)}`, cls);
  };
  let body;
  if (ui.ibMore === '부위별') {
    body = card(L.INBODY_SEGMENTS.map(([k, name]) => row(name, `${cur[k] ?? '-'} ${delta(k, k.startsWith('lean') ? 1 : -1)}`)).join(''));
  } else if (ui.ibMore === '표') {
    body = card(`<div class="scroll"><table><tr><th>검사일</th>${L.INBODY_FIELDS.map((f) => `<th>${f[1]}</th>`).join('')}<th></th></tr>${[...list].reverse().map((r) =>
      `<tr><td>${esc(r.datetime.slice(2, 10))}</td>${L.INBODY_FIELDS.map(([k]) => `<td>${r[k] ?? '-'}</td>`).join('')}<td>${btn('삭제', 'inbodyDelete', r.datetime, 'small')}</td></tr>`).join('')}</table></div>`);
  } else {
    const keys = ui.ibMore === '전체' ? L.INBODY_FIELDS : L.INBODY_FIELDS.filter(([k]) => ['weight', 'smm', 'bfm', 'pbf', 'visceral'].includes(k));
    body = keys.map(([k, name, unit, good]) => card(
      `<div class="row"><span class="mute">${name} ${unit}</span><span class="line center"><b class="big">${cur[k] ?? '-'}</b>${delta(k, good)}</span></div>${lineChart(list.map((r) => r[k]).filter((x) => x != null), name)}`, 'tight')).join('');
    if (list.length > 1) {
      body += card(`${label('영향 (추정)')}<div class="line wrap">${L.analyzeInbody(data, list.at(-2), cur).map((t) => chip(esc(t.text), t.warn ? 'status-warn' : '')).join('')}</div>`);
    }
  }
  const phase = L.phaseFor(data.periods, cur.datetime.slice(0, 10));
  return `${head('인바디')}
    <div class="line wrap">${chip(L.md(cur.datetime))}${phase ? chip(`주기 ${phase.day}일`) : ''}</div>
    ${list.length > 1 ? seg('ibTab', [['직전', '직전 대비'], ['처음', '처음 대비']], ui.ibTab || '직전') : ''}
    ${seg('ibMore', [['', '주요'], ['전체', '전체'], ['부위별', '부위별'], ['표', '표']], ui.ibMore || '', 'sub')}
    ${body}${add}`;
}

// ---------- 생리 ----------
function monthGrid(month, pred) {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array(L.weekday(`${month}-01`)).fill('<span></span>');
  for (let d = 1; d <= days; d += 1) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const cls = ['day'];
    const period = data.periods.find((p) => date >= p.start && date <= p.end);
    if (period) cls.push('period');
    else if (pred && date >= pred.wideStart && date <= pred.wideEnd) {
      cls.push('predicted');
      if (date >= pred.likely && date <= pred.likelyEnd) cls.push('likely');
    }
    if (pred && date === pred.ovulation) cls.push('ovulation');
    if (date === today()) cls.push('today');
    if (date === ui.pick) cls.push('picked');
    // 식단 막대: 기록된 주기 + 다음 예정일 전까지
    const ph = !pred || date < pred.likely ? L.phaseFor(data.periods, date) : null;
    let bar = '<span class="bar"></span>';
    if (ph) {
      const next = L.addDays(date, 1);
      const isStart = date === ph.startDate;
      const isEnd = date === ph.endDate || data.periods.some((p) => p.start === next) || (pred && next === pred.likely);
      bar = `<span class="bar phase-${ph.key} ${isStart ? 'bar-start' : ''} ${isEnd ? 'bar-end' : ''}"></span>`;
    }
    cells.push(`<button type="button" class="${cls.join(' ')}" data-act="pick" data-arg="${date}" aria-label="${m}월 ${d}일"><span class="num">${d}</span>${bar}</button>`);
  }
  return `<h2 id="m-${month}">${y !== new Date().getFullYear() ? `${y}년 ` : ''}${m}월</h2><div class="cal">${cells.join('')}</div>`;
}

const monthShift = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const dow = `<div class="cal dow">${[...WEEK].map((d) => `<span>${d}</span>`).join('')}</div>`;

function periodView() {
  const pred = L.predict(data.periods, data.profile.cycle);
  const now = today();
  const ph = L.phaseFor(data.periods, now);
  const notice = L.periodNotice(pred, now);
  const thisMonth = now.slice(0, 7);
  const first = data.periods.map((p) => p.start.slice(0, 7)).sort()[0] || thisMonth;
  const months = [];
  let cursor = [first, monthShift(thisMonth, -3)].sort()[0];
  while (cursor <= monthShift(thisMonth, 3)) { months.push(cursor); cursor = monthShift(cursor, 1); }

  const pick = ui.pick || now;
  const hit = data.periods.find((p) => pick >= p.start && pick <= p.end);
  const nearBefore = data.periods.find((p) => pick > p.end && L.diffDays(pick, p.start) < 10);
  let action = pick > now ? '<span class="mute">미래 날짜</span>' : btn(`${icon('drop')}생리 시작 ${L.md(pick)}`, 'periodStart', pick, 'pinkbtn wide');
  if (hit) action = `<div class="line">${btn(`${L.md(pick)} 종료`, 'periodEnd', pick, 'flex')}${btn('이 기록 삭제', 'periodDelete', hit.start, 'flex')}</div>`;
  else if (nearBefore && pick <= now) action = `<div class="line">${btn(`${L.md(pick)} 종료`, 'periodEnd', pick, 'flex')}${btn('생리 시작', 'periodStart', pick, 'flex pinkbtn')}</div>`;

  return `${head('생리 주기')}
    ${card(`<div class="row"><b class="big">${ph ? `주기 ${ph.day}일째` : '시작일을 눌러 입력'}</b>${notice ? chip(notice, 'pink') : ''}</div>`)}
    ${dow}
    ${months.map((m) => monthGrid(m, pred)).join('')}
    <div class="dock">
      <div class="legend"><span class="k period">생리</span><span class="k predicted">예정</span><span class="k ovulation">배란</span><span class="k phase-p1">탄수↓</span><span class="k phase-m">탄수OK</span><span class="k phase-n">편한 식사</span></div>
      ${action}
    </div>`;
}

// ---------- 통계 · 활동 달력 ----------
function statsView() {
  const now = today();
  const span = ui.range === '월' ? 28 : 7;
  const days = Array.from({ length: span }, (_, i) => L.addDays(now, i - span + 1));
  const sums = days.map((d) => L.daySummary(data, d));
  const recorded = sums.filter((s) => s.entries.length || s.steps || (data.events[s.date] || []).length || s.work);
  const mealDays = sums.filter((s) => s.meals.length);
  const avg = (list, k) => (list.length ? list.reduce((a, s) => a + s[k], 0) / list.length : 0);
  const max = Math.max(500, ...sums.map((s) => s.active));
  const count = (st) => sums.filter((s) => s.status === st).length;
  const prog = L.progression(data.entries);
  return `${head('통계')}${seg('range', ['주', '월'], ui.range || '주')}${btn('활동 달력', 'go', 'activity')}
    ${card(`<div class="row"><b>활동</b><span class="mute">근무 ${sums.filter((s) => s.work).length}일</span></div>
      <div class="bars">${sums.map((s, i) => `<div><span class="status-${s.status}" style="height:${Math.max(4, (s.active / max) * 80)}px"></span>${span === 7 ? `<small>${WEEK[L.weekday(days[i])]}</small>` : ''}</div>`).join('')}</div>
      <div class="line wrap">${chip(`충분 ${count('good')}`, 'status-good')}${chip(`보통 ${count('warn')}`, 'status-warn')}${chip(`부족 ${count('bad')}`, 'status-bad')}</div>`)}
    ${card(`<b>섭취 vs 소모 (하루 평균)</b>${mealDays.length ? row('섭취', fmt(avg(mealDays, 'intake'))) + row('기초 + 일상 + 운동', fmt(avg(mealDays, 'burn'))) +
      `<div>${chip(`${avg(mealDays, 'intake') > avg(mealDays, 'burn') ? '+' : ''}${fmt(avg(mealDays, 'intake') - avg(mealDays, 'burn'))}`, avg(mealDays, 'intake') > avg(mealDays, 'burn') ? 'status-warn' : 'status-good')}</div>` : '<span class="mute">식사 기록 없음</span>'}`)}
    ${card(`<b>발전</b>${prog.map((p) => row(p.label, `${p.from} → ${p.to}${p.unit} ${p.to > p.from ? '▲' : p.to < p.from ? '▼' : ''}`)).join('')}${row('연속 기록', `${L.weekStreak(data.entries, now)}주`)}${recorded.length ? '' : '<span class="mute">기록 없음</span>'}`)}`;
}

function activityView() {
  const now = today();
  const month = ui.month || now.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pick = ui.actPick || now;
  const cells = Array(L.weekday(`${month}-01`)).fill('<span></span>');
  const hasData = (d) => data.steps[d] || data.entries.some((e) => e.date === d && e.type !== 'meal' && e.type !== 'note') || (data.events[d] || []).length;
  for (let i = 1; i <= days; i += 1) {
    const date = `${month}-${String(i).padStart(2, '0')}`;
    const status = date <= now && hasData(date) ? `status-${L.daySummary(data, date).status}` : '';
    const steps = data.steps[date];
    cells.push(`<button type="button" class="day ${date === pick ? 'picked' : ''}" data-act="actPick" data-arg="${date}" aria-label="${m}월 ${i}일 ${status ? STATUS[status.slice(7)] : ''}"><span class="num ${status}">${i}</span><small>${steps ? `${(steps / 1000).toFixed(1)}k` : ''}</small></button>`);
  }
  const sum = L.daySummary(data, pick);
  const done = sum.entries.filter((e) => e.type !== 'meal' && e.type !== 'note').map((e) => e.name || (e.part ? `근력 ${e.part}` : e.kind || '러닝+걷기'));
  const recent = Array.from({ length: 14 }, (_, i) => data.steps[L.addDays(now, i - 13)]).filter(Boolean);
  return `${head('활동 달력', 'stats')}
    <div class="line center">${btn('‹', 'month', '-1', 'small')}<h2 class="flex">${y}년 ${m}월</h2>${btn('›', 'month', '1', 'small')}</div>
    ${dow}<div class="cal">${cells.join('')}</div>
    ${card(`<div class="row"><b>${L.md(pick)}</b>${chip(STATUS[sum.status], `status-${sum.status}`)}</div>${row('걸음', sum.steps ? fmt(sum.steps) : '-')}${row('기록 운동', esc(done.join(' · ') || '-'))}
      <form class="line" data-form="steps"><input class="text" name="steps" type="number" inputmode="numeric" placeholder="걸음수" aria-label="걸음수"><button class="btn">저장</button>${btn('붙여넣기', 'pasteSteps')}</form>`)}
    ${recent.length > 1 ? card(`${label('최근 2주 걸음')}${lineChart(recent, '걸음수')}`) : ''}`;
}

function setSteps(value) {
  const n = Number(String(value).replace(/[^\d]/g, ''));
  if (!n || n > 100000) return toast('걸음수 확인');
  data.steps[ui.actPick || today()] = n;
  persist();
  render();
}

// ---------- 위고비 ----------
function wegovyView() {
  const w = ui.shot;
  const last = data.shots.at(-1);
  return `${head('위고비')}
    ${label('용량 mg')}${seg('shotDose', ['0.25', '0.5', '1.0', '1.7', '2.4'], w.dose, 'sub')}
    ${label('부위')}${seg('shotSite', ['복부', '허벅지', '팔'], w.site, 'sub')}
    ${label('몸 상태 (선택)')}${seg('shotSymptom', ['메스꺼움', '구토', '변비', '설사', '두통', '피로'], w.symptoms, 'sub grid3')}
    ${label('식욕')}${seg('shotAppetite', ['적음', '보통', '많음'], w.appetite, 'sub')}
    ${last ? card(row('지난 주사', `${L.md(last.date)} · ${esc(last.dose)}mg · ${esc(last.site)}`)) : ''}
    ${data.shots.length ? `<details class="card"><summary>기록 ${data.shots.length}</summary>${[...data.shots].reverse().map((s) => row(`${L.md(s.date)} ${esc(s.dose)}mg ${esc(s.site)}`, esc(s.symptoms.join(' · ') || '-'))).join('')}</details>` : ''}
    ${btn('주사 완료', 'shotSave', '', 'primary bottom')}`;
}
function openWegovy() {
  const last = data.shots.at(-1);
  go('wegovy', { shot: { dose: last?.dose || '0.25', site: '복부', symptoms: [], appetite: '보통' } });
}

// ---------- 설정 · 내 정보 ----------
function settingsView() {
  const s = data.settings;
  return `${head('설정')}
    ${card(`${label('화면 모드')}${seg('mode', ['라이트', '다크'], s.mode)}`)}
    ${card(`<div class="row"><b>내 정보</b>${btn('열기', 'go', 'profile', 'small')}</div>
      <div class="row"><b>위고비 기록</b>${btn('열기', 'wegovy', '', 'small')}</div>
      <div class="row"><b>집안일 시간</b>${btn('열기', 'go', 'house', 'small')}</div>`)}
    ${card(`<b>사진·글 분석 (Gemini)</b>${field('geminiKey', 'API 키', s.geminiKey, 'password')}
      <small class="mute">무료 등급은 보낸 내용이 Google 서비스 개선에 쓰이고 사람이 검토할 수 있음</small>
      <b>구글 캘린더</b>${field('calendarUrl', '스크립트 주소', s.calendarUrl, 'url')}${field('calendarToken', '암호', s.calendarToken, 'password')}
      <div class="line">${btn('저장', 'saveKeys', '', 'primary flex')}${btn('일정 가져오기', 'sync', '', 'flex')}</div>`)}
    ${card(`<b>근무 일정 규칙</b><small class="mute">한 줄에: 제목 단어, 서서(분), 앉기·이동(분), 운전(분), 걷기(분), 표시 이름</small>
      <textarea name="workRules" rows="5" aria-label="근무 일정 규칙" placeholder="학교, 90, 120, 60, 20, 학교 근무">${esc(s.workRules)}</textarea>
      ${btn('규칙 저장', 'saveKeys')}`)}
    ${card(`<b>백업</b><div class="line">${btn('내보내기', 'export', '', 'flex')}${btn('가져오기', 'import', '', 'flex')}</div><input type="file" id="backup" accept="application/json" hidden>`)}
    ${card(`${row('분석 후 사진', '저장 안 함')}${row('알람', '없음')}`)}`;
}

function profileView() {
  const p = data.profile;
  return `${head('내 정보', 'settings')}
    ${card(field('age', '나이', p.age) + field('height', '키 cm', p.height) + field('weight', '현재 체중 kg', p.weight) + field('goalWeight', '목표 체중 kg', p.goalWeight) + field('cycle', '평균 주기 (일)', p.cycle, 'number', '28') +
      `<label class="field"><span>위고비 요일</span><select name="wegovyDay"><option value="">선택</option>${[...WEEK].map((d, i) => `<option value="${i}" ${String(p.wegovyDay) === String(i) ? 'selected' : ''}>${d}요일</option>`).join('')}</select></label>`)}
    ${p.goalWeight ? card(row('목표까지', `${Math.round((L.currentWeight(data, today()) - p.goalWeight) * 10) / 10} kg`)) : ''}
    ${btn('저장', 'saveProfile', '', 'primary bottom')}`;
}

function houseView() {
  return `${head('집안일 시간', 'settings')}
    ${card(Object.entries(L.HOUSEWORK).map(([name, h]) => field(name, `${name} (분)`, data.settings.houseMin[name] ?? h.min)).join(''))}
    ${btn('저장', 'saveHouse', '', 'primary bottom')}`;
}

async function syncCalendar(quiet) {
  const s = data.settings;
  if (!s.calendarUrl) return quiet ? null : toast('스크립트 주소 입력');
  try {
    const from = L.addDays(today(), -35);
    const to = L.addDays(today(), 14);
    const events = await AI.fetchCalendar(s, from, to);
    for (let d = from; d <= to; d = L.addDays(d, 1)) delete data.events[d];
    Object.assign(data.events, events);
    s.calendarAt = new Date().toISOString();
    persist();
    if (ui.view === 'home' && !app.querySelector('[name=quick]')?.value) render();
    if (!quiet) toast('일정 가져옴');
  } catch (error) {
    if (!quiet) toast(error.message.includes('fetch') ? '캘린더 연결 실패' : error.message);
  }
}

// ---------- 동작 ----------
const actions = {
  go: (view) => {
    if (view === 'home') releasePreview();
    if (view === 'wegovy') return openWegovy();
    go(view, view === 'period' ? { pick: today() } : view === 'inbody' ? { ibTab: '직전', ibMore: '' } : {});
    if (view === 'period') document.getElementById(`m-${today().slice(0, 7)}`)?.scrollIntoView();
  },
  wegovy: openWegovy,
  remove: (id) => { if (confirm('삭제할까요?')) { data.entries = data.entries.filter((e) => e.id !== id); persist(); render(); } },
  plus: () => pickPhotos(),
  inbodyAdd: () => pickPhotos(true),
  analyze: (mask) => runAnalysis(mask === 'mask'),
  mask: showMask,
  unmask: () => { ui.masked = ''; render(); },
  discard: () => nextResult(ui.queue),
  confirm: confirmResult,
  mealSlot: (v) => { const typed = values(); ui.result.items?.forEach((it, i) => { it.kcal = num(typed[`kcal${i}`]) || 0; }); ui.result.slot = v; render(); },
  exercise: openExercise,
  exTab: (v) => { ui.ex.tab = v; render(); },
  exPart: (v) => { ui.ex.part = v; render(); },
  exDumbbell: (v) => { ui.ex.dumbbell = Number(v); render(); },
  exStrengthMin: (v) => { ui.ex.strengthMin = Number(v); render(); },
  exKind: (v) => { ui.ex.kind = v; ui.ex.pace = v === '러닝' ? 7 : 10; render(); },
  exPace: (v) => { ui.ex.pace = Number(v); render(); },
  exCardioMin: (v) => { ui.ex.cardioMin = Number(v); render(); },
  exHouse: (v) => { const h = ui.ex.house; ui.ex.house = h.includes(v) ? h.filter((n) => n !== v) : [...h, v]; render(); },
  exSave: saveExercise,
  ibTab: (v) => { ui.ibTab = v; render(); },
  ibMore: (v) => { ui.ibMore = v; render(); },
  inbodyDelete: (v) => { if (confirm(`${v} 기록을 삭제할까요?`)) { data.inbody = data.inbody.filter((r) => r.datetime !== v); persist(); render(); } },
  pick: (v) => { ui.pick = v; const y = window.scrollY; render(); window.scrollTo(0, y); },
  periodStart: (v) => {
    if (data.periods.some((p) => Math.abs(L.diffDays(v, p.start)) < 10)) return toast('가까운 기록 있음');
    data.periods.push({ start: v, end: L.addDays(v, L.PERIOD_DAYS - 1) });
    data.periods.sort((a, b) => a.start.localeCompare(b.start));
    persist();
    const y = window.scrollY; render(); window.scrollTo(0, y);
  },
  periodEnd: (v) => {
    const p = [...data.periods].reverse().find((x) => x.start <= v);
    p.end = v;
    persist();
    const y = window.scrollY; render(); window.scrollTo(0, y);
  },
  periodDelete: (v) => { if (confirm('생리 기록을 삭제할까요?')) { data.periods = data.periods.filter((p) => p.start !== v); persist(); render(); } },
  range: (v) => { ui.range = v; render(); },
  month: (v) => { ui.month = monthShift(ui.month || today().slice(0, 7), Number(v)); render(); },
  actPick: (v) => { ui.actPick = v; render(); },
  pasteSteps: async () => {
    try { setSteps(await navigator.clipboard.readText()); } catch { toast('붙여넣기 불가'); }
  },
  shotDose: (v) => { ui.shot.dose = v; render(); },
  shotSite: (v) => { ui.shot.site = v; render(); },
  shotSymptom: (v) => { const s = ui.shot.symptoms; ui.shot.symptoms = s.includes(v) ? s.filter((x) => x !== v) : [...s, v]; render(); },
  shotAppetite: (v) => { ui.shot.appetite = v; render(); },
  shotSave: () => {
    data.shots = [...data.shots.filter((s) => s.date !== today()), { date: today(), ...ui.shot }];
    persist();
    go('home');
  },
  mode: (v) => { const typed = values(); data.settings.mode = v; Object.assign(data.settings, typed); persist(); render(); },
  saveKeys: () => {
    const v = values();
    if (v.geminiKey !== data.settings.geminiKey) data.settings.model = '';
    Object.assign(data.settings, v);
    persist();
    toast('저장');
  },
  sync: () => { Object.assign(data.settings, values()); persist(); syncCalendar(false); },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([S.exportJson(data)], { type: 'application/json' }));
    a.download = `건강기록-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  import: () => document.getElementById('backup').click(),
  saveProfile: () => {
    const v = values();
    data.profile = { ...data.profile, ...v };
    if (num(v.weight) && !data.weights[today()]) data.weights[today()] = num(v.weight);
    persist();
    go('settings');
  },
  saveHouse: () => {
    data.settings.houseMin = Object.fromEntries(Object.entries(values()).map(([k, v]) => [k, num(v)]).filter(([, v]) => v > 0));
    persist();
    go('settings');
  },
};

app.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (el) actions[el.dataset.act]?.(el.dataset.arg);
});
app.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const value = form.querySelector('input').value.trim();
  if (!value) return;
  if (form.dataset.form === 'quick') submitText(value);
  if (form.dataset.form === 'steps') setSteps(value);
  if (form.dataset.form === 'house' && !ui.ex.house.includes(value)) { ui.ex.house.push(value.slice(0, 20)); render(); }
});
app.addEventListener('change', async (event) => {
  if (event.target.id !== 'backup' || !event.target.files[0]) return;
  try {
    const next = S.importJson(await event.target.files[0].text(), data);
    if (!confirm('현재 기록을 백업 파일로 바꿀까요?')) return;
    data = next;
    persist();
    toast('가져옴');
  } catch (error) {
    toast(error.message);
  }
});

const views = {
  home: homeView, exercise: exerciseView, preview: previewView, result: resultView, inbody: inbodyView, period: periodView,
  stats: statsView, activity: activityView, wegovy: wegovyView, settings: settingsView, profile: profileView, house: houseView,
  busy: () => `<div class="busy"><b>분석 중</b><span class="mute">${esc(ui.progress)}</span></div>`,
};

function render() {
  const light = data.settings.mode === '라이트';
  document.documentElement.dataset.mode = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]').content = light ? '#F7F8FA' : '#06232B';
  app.innerHTML = views[ui.view]() + (ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : '');
}

// 단축어에서 ?steps=1234 로 열 수 있다
const params = new URLSearchParams(location.search);
if (params.has('steps')) {
  const n = Number(params.get('steps'));
  if (n > 0 && n <= 100000) { data.steps[today()] = Math.round(n); persist(); }
  history.replaceState(null, '', location.pathname);
}

render();
syncCalendar(true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (ui.view === 'home' && !app.querySelector('[name=quick]')?.value) render();
  syncCalendar(true);
});
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
