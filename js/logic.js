// 계산 로직 (화면·저장과 분리, node 테스트 가능)
const DAY = 86400000;
const toMs = (d) => Date.parse(d + 'T12:00:00Z');
export const addDays = (d, n) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((toMs(a) - toMs(b)) / DAY);
export const localDate = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const weekday = (d) => new Date(toMs(d)).getUTCDay();
export const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

// ---------- 생리 주기 ----------
export const PERIOD_DAYS = 5;

export function cycleStats(periods, fallback) {
  const starts = periods.map((p) => p.start).sort();
  const lengths = starts.slice(1).map((s, i) => diffDays(s, starts[i])).filter((n) => n >= 18 && n <= 60).slice(-6);
  const base = Number(fallback) || 28;
  if (!lengths.length) return { avg: base, min: base - 3, max: base + 3 };
  const avg = Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length);
  if (lengths.length < 2) return { avg, min: avg - 3, max: avg + 3 };
  return { avg, min: Math.min(...lengths), max: Math.max(...lengths) };
}

export function predict(periods, fallback) {
  if (!periods.length) return null;
  const last = periods.map((p) => p.start).sort().at(-1);
  const { avg, min, max } = cycleStats(periods, fallback);
  const likely = addDays(last, avg);
  return {
    last,
    likely,
    likelyEnd: addDays(likely, PERIOD_DAYS - 1),
    wideStart: addDays(last, min),
    wideEnd: addDays(last, max + PERIOD_DAYS - 1),
    ovulation: addDays(likely, -14),
  };
}

// 넓은 예정 기간이 시작되기 전날부터 표시
export function periodNotice(pred, today) {
  if (!pred || diffDays(today, pred.wideStart) < -1) return null;
  const left = diffDays(pred.likely, today);
  if (left > 1) return `예정일 ${left}일 전`;
  if (left === 1) return '내일 예정일';
  if (left === 0) return '오늘 예정일';
  return `예정일 +${-left}일`;
}

// ---------- 『Fast Like a Girl』 단계 (2차 자료 기준 임시값. 책 확인 후 여기만 고치면 됨) ----------
export const PHASES = [
  { key: 'p1', from: 1, to: 10, diet: '탄수 줄이기', exercise: '운동 집중', carbMax: 50, protein: 75 },
  { key: 'm', from: 11, to: 15, diet: '탄수 OK', exercise: '보통 운동', carbMax: 150, protein: 50 },
  { key: 'p2', from: 16, to: 19, diet: '탄수 줄이기', exercise: '운동 집중', carbMax: 50, protein: 75 },
  { key: 'n', from: 20, to: 60, diet: '편한 식사', exercise: '가벼운 운동', carbMax: 150, protein: 50 },
];
export function fastingFor(day) {
  if (day <= 4) return '13h';
  if (day === 5) return '15h';
  if (day <= 10) return '17h';
  if (day <= 15) return '15h 이하';
  if (day <= 19) return '15h';
  return '단식 X';
}

export function phaseFor(periods, date) {
  const start = periods.map((p) => p.start).filter((s) => s <= date).sort().at(-1);
  if (!start) return null;
  const day = diffDays(date, start) + 1;
  const phase = PHASES.find((p) => day >= p.from && day <= p.to);
  if (!phase) return null;
  return {
    ...phase,
    day,
    fasting: fastingFor(day),
    startDate: addDays(start, phase.from - 1),
    endDate: phase.key === 'n' ? null : addDays(start, phase.to - 1),
  };
}

// ---------- 활동량 ----------
export const HOUSEWORK = {
  '설거지': { min: 20, met: 2.5 },
  '빨래 돌리기': { min: 10, met: 2.0 },
  '빨래 개기': { min: 15, met: 2.0 },
  '청소기 돌리기': { min: 25, met: 3.3 },
  '화장실 청소': { min: 20, met: 3.5 },
  '재활용 버리기': { min: 10, met: 3.0 },
};
const CUSTOM_HOUSE = { min: 15, met: 2.5 };
export const STEP_KCAL = 0.00045; // 1보·체중 1kg당 순소모
export const GOOD_KCAL = 350;
export const WARN_KCAL = 200;

// 안정 시 소모(1 MET)를 뺀 순소모
export const netKcal = (met, kg, minutes) => Math.max(0, (met - 1) * kg * (minutes / 60));

// 근무 규칙은 기기에만 저장한다. 한 줄: 제목 단어, 서서(분), 앉기·이동(분), 운전(분), 걷기(분), 표시 이름(선택)
export function parseWorkRules(text) {
  return String(text || '').split('\n').map((line) => line.split(',').map((v) => v.trim()))
    .filter((v) => v[0] && !v[0].startsWith('#'))
    .map(([key, stand, sit, drive, walk, label]) => ({
      key, stand: Number(stand) || 0, sit: Number(sit) || 0, drive: Number(drive) || 0, walk: Number(walk) || 0, label: label || '',
    }));
}
const LECTURE = { stand: 120, sit: 0, drive: 0, walk: 0 };

export function findRule(title, rules = []) {
  return rules.find((r) => String(title).includes(r.key)) || (/강의|특강|수업|교육/.test(title) ? LECTURE : null);
}

export function eventLoad(title, kg, rules) {
  const r = findRule(title, rules);
  if (!r) return { work: false, stand: 0, walk: 0 };
  return {
    work: true,
    stand: netKcal(2.5, kg, r.stand) + netKcal(1.8, kg, r.sit) + netKcal(1.8, kg, r.drive),
    walk: netKcal(3.5, kg, r.walk),
  };
}

export function houseEstimate(name, kg, minutes = {}) {
  const h = HOUSEWORK[name] || CUSTOM_HOUSE;
  const min = Number(minutes[name]) || h.min;
  return { min, kcal: Math.round(netKcal(h.met, kg, min)) };
}

export function strengthKcal(part, dumbbell, minutes, kg) {
  const base = part === '하체' ? 5.0 : 3.8;
  const load = part === '복근' ? 0 : Math.min(Number(dumbbell) || 0, 20) * 0.05;
  return Math.round(netKcal(base + load, kg, minutes));
}

export function cardioEstimate(kind, pace, minutes, kg) {
  const speed = 60 / pace; // km/h
  const met = kind === '러닝' ? Math.max(6, speed) : speed < 4 ? 2.8 : speed < 5 ? 3.3 : speed < 6 ? 4.3 : 5.0;
  return { km: Math.round((speed * minutes / 60) * 10) / 10, kcal: Math.round(netKcal(met, kg, minutes)) };
}

export function currentWeight(data, date) {
  const points = [
    ...Object.entries(data.weights).map(([d, w]) => [d, w]),
    ...data.inbody.filter((r) => r.weight).map((r) => [r.datetime.slice(0, 10), r.weight]),
  ].filter(([d]) => d <= date).sort((a, b) => a[0].localeCompare(b[0]));
  return Number(points.at(-1)?.[1]) || Number(data.profile.weight) || 60;
}

export function bmrFor(data, date) {
  const ib = data.inbody.filter((r) => r.bmr && r.datetime.slice(0, 10) <= date)
    .sort((a, b) => a.datetime.localeCompare(b.datetime)).at(-1);
  if (ib) return ib.bmr;
  const { age, height } = data.profile;
  if (age && height) return Math.round(10 * currentWeight(data, date) + 6.25 * height - 5 * age - 161);
  return 1300;
}

export function daySummary(data, date) {
  const kg = currentWeight(data, date);
  const entries = data.entries.filter((e) => e.date === date);
  const rules = parseWorkRules(data.settings?.workRules);
  const events = (data.events[date] || []).map((t) => eventLoad(t, kg, rules));
  const sum = (list, f) => list.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const stand = sum(events, (e) => e.stand);
  const walk = sum(events, (e) => e.walk) + sum(entries.filter((e) => e.type === 'cardio' || e.type === 'treadmill'), (e) => e.kcal);
  const steps = Number(data.steps[date]) || 0;
  const movement = Math.max(walk, steps * kg * STEP_KCAL); // 걸음수와 걷기 기록은 큰 값 하나만
  const other = sum(entries.filter((e) => e.type === 'strength' || e.type === 'house'), (e) => e.kcal);
  const active = Math.round(stand + movement + other);
  const bmr = bmrFor(data, date);
  const burn = Math.round(bmr * 1.2 + active);
  const meals = entries.filter((e) => e.type === 'meal');
  const intake = Math.round(sum(meals, (e) => e.kcal));
  return {
    entries, meals, steps, active, bmr, burn, intake,
    protein: Math.round(sum(meals, (e) => e.protein)),
    carb: Math.round(sum(meals, (e) => e.carb)),
    status: active >= GOOD_KCAL ? 'good' : active >= WARN_KCAL ? 'warn' : 'bad',
    work: events.some((e) => e.work),
  };
}

export function needsExercise(summary, hour) {
  return summary.status !== 'good' && (hour >= 19 || summary.meals.some((m) => m.slot === '저녁'));
}

export const mealSlot = (hour) => (hour < 11 ? '아침' : hour < 16 ? '점심' : hour < 22 ? '저녁' : '간식');

export function wegovyDue(data, date) {
  const day = data.profile.wegovyDay;
  if (day === '' || day === undefined || day === null) return false;
  return weekday(date) === Number(day) && !data.shots.some((s) => s.date === date);
}

export function parseQuickText(text) {
  const t = text.trim();
  let m = t.match(/^(?:체중|몸무게)\s*([0-9]+(?:\.[0-9]+)?)\s*(?:kg)?$/i);
  if (m) return { type: 'weight', value: Number(m[1]) };
  m = t.match(/^(?:걸음수?|만보기)\s*([0-9][0-9,]*)\s*(?:보)?$/);
  if (m) return { type: 'steps', value: Number(m[1].replace(/,/g, '')) };
  return null;
}

// ---------- 운동 통계 ----------
const EXERCISE = new Set(['strength', 'cardio', 'treadmill']);

export function weekStreak(entries, today) {
  const weekStart = (d) => addDays(d, -((weekday(d) + 6) % 7));
  const weeks = new Set(entries.filter((e) => EXERCISE.has(e.type)).map((e) => weekStart(e.date)));
  let cursor = weekStart(today);
  if (!weeks.has(cursor)) cursor = addDays(cursor, -7);
  let n = 0;
  while (weeks.has(cursor)) { n += 1; cursor = addDays(cursor, -7); }
  return n;
}

export function progression(entries) {
  const sorted = [...entries].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const out = [];
  for (const part of ['하체', '상체']) {
    const list = sorted.filter((e) => e.type === 'strength' && e.part === part && e.dumbbell);
    if (list.length) out.push({ label: `${part} 아령`, from: list[0].dumbbell, to: list.at(-1).dumbbell, unit: 'kg' });
  }
  const abs = sorted.filter((e) => e.type === 'strength' && e.part === '복근');
  if (abs.length) out.push({ label: '복근 시간', from: abs[0].minutes, to: abs.at(-1).minutes, unit: '분' });
  const speeds = sorted.filter((e) => e.type === 'treadmill' && e.km && e.minutes).map((e) => Math.round((e.km / e.minutes) * 600) / 10);
  if (speeds.length) out.push({ label: '러닝머신 속도', from: speeds[0], to: speeds.at(-1), unit: 'km/h' });
  return out;
}

// ---------- 인바디 ----------
// good: 좋아지는 방향 (1 증가, -1 감소, 0 중립)
export const INBODY_FIELDS = [
  ['weight', '체중', 'kg', -1], ['smm', '골격근량', 'kg', 1], ['bfm', '체지방량', 'kg', -1], ['pbf', '체지방률', '%', -1],
  ['bmi', 'BMI', '', -1], ['visceral', '내장지방', '', -1], ['whr', '복부지방률', '', -1], ['bmr', '기초대사량', 'kcal', 1],
  ['tbw', '체수분', 'L', 0], ['protein', '단백질', 'kg', 1], ['minerals', '무기질', 'kg', 0], ['score', '점수', '점', 1],
];
export const INBODY_SEGMENTS = [
  ['leanLA', '근육 왼팔'], ['leanRA', '근육 오른팔'], ['leanTR', '근육 몸통'], ['leanLL', '근육 왼다리'], ['leanRL', '근육 오른다리'],
  ['fatLA', '지방 왼팔'], ['fatRA', '지방 오른팔'], ['fatTR', '지방 몸통'], ['fatLL', '지방 왼다리'], ['fatRL', '지방 오른다리'],
];

export function upsertInbody(list, record) {
  return [...list.filter((r) => r.datetime !== record.datetime), record].sort((a, b) => a.datetime.localeCompare(b.datetime));
}

export function analyzeInbody(data, prev, cur) {
  const from = prev.datetime.slice(0, 10);
  const to = cur.datetime.slice(0, 10);
  const days = Math.max(1, diffDays(to, from));
  const entries = data.entries.filter((e) => e.date > from && e.date <= to);
  const perWeek = (type) => Math.round((new Set(entries.filter((e) => type.includes(e.type)).map((e) => e.date)).size / days) * 70) / 10;
  const meals = entries.filter((e) => e.type === 'meal');
  const mealDays = new Set(meals.map((e) => e.date)).size;
  const tags = [
    { text: `근력 주 ${perWeek(['strength'])}회`, warn: perWeek(['strength']) < 2 },
    { text: `유산소 주 ${perWeek(['cardio', 'treadmill'])}회`, warn: perWeek(['cardio', 'treadmill']) < 2 },
  ];
  if (mealDays < 3) tags.push({ text: '식단 기록 부족', warn: true });
  else {
    const avg = (key) => Math.round(meals.reduce((a, m) => a + (Number(m[key]) || 0), 0) / mealDays);
    tags.push({ text: `섭취 ${avg('kcal')}`, warn: avg('kcal') < 1000 });
    tags.push({ text: `단백질 ${avg('protein')}g`, warn: avg('protein') < 60 });
  }
  return tags;
}
