import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const periods = [{ start: '2027-01-01' }];
const empty = () => ({ entries: [], periods: [], weights: {}, steps: {}, inbody: [], shots: [], events: {}, profile: {}, settings: { workRules: '센터, 120, 0, 0, 40, 센터 강의' } });

test('단계: 1/7은 탄수 줄이기 17h, 1/28은 편한 식사', () => {
  const a = L.phaseFor(periods, '2027-01-07');
  assert.deepEqual([a.diet, a.fasting, a.exercise, a.startDate, a.endDate], ['탄수 줄이기', '17h', '운동 집중', '2027-01-01', '2027-01-10']);
  const b = L.phaseFor(periods, '2027-01-28');
  assert.deepEqual([b.diet, b.fasting, b.endDate], ['편한 식사', '단식 X', null]);
  assert.equal(L.phaseFor([], '2027-01-07'), null);
});

test('단계 경계', () => {
  const f = (d) => L.phaseFor(periods, d).key;
  assert.deepEqual(['2027-01-10', '2027-01-11', '2027-01-16', '2027-01-19', '2027-01-20'].map(f), ['p1', 'm', 'p2', 'p2', 'n']);
});

test('예정일 표시는 넓은 기간 전날부터', () => {
  const p = L.predict([{ start: '2026-11-01' }, { start: '2026-11-27' }, { start: '2026-12-29' }]); // 26일, 32일
  assert.deepEqual([p.wideStart, p.likely], ['2027-01-24', '2027-01-27']);
  assert.equal(L.periodNotice(p, '2027-01-22'), null);
  assert.equal(L.periodNotice(p, '2027-01-23'), '예정일 4일 전');
  assert.equal(L.periodNotice(p, '2027-01-26'), '내일 예정일');
  assert.equal(L.periodNotice(p, '2027-01-29'), '예정일 +2일');
});

test('걸음수와 걷기 기록은 겹쳐 세지 않는다', () => {
  const d = empty();
  d.profile.weight = 60;
  d.entries.push({ date: '2027-01-07', type: 'treadmill', kcal: 277 });
  d.steps['2027-01-07'] = 8000; // 216kcal < 277
  assert.equal(L.daySummary(d, '2027-01-07').active, 277);
  d.steps['2027-01-07'] = 15000; // 405kcal
  assert.equal(L.daySummary(d, '2027-01-07').active, 405);
});

test('쉬는 날은 부족, 강의 날은 활동이 더해진다', () => {
  const d = empty();
  d.profile.weight = 60;
  assert.equal(L.daySummary(d, '2027-01-07').status, 'bad');
  d.events['2027-01-07'] = ['○○센터'];
  const s = L.daySummary(d, '2027-01-07');
  assert.ok(s.work && s.active > 250);
  d.events['2027-01-07'] = ['치과'];
  assert.equal(L.daySummary(d, '2027-01-07').active, 0);
});

test('운동 필요는 저녁 이후에만', () => {
  const bad = { status: 'bad', meals: [] };
  assert.equal(L.needsExercise(bad, 12), false);
  assert.equal(L.needsExercise(bad, 19), true);
  assert.equal(L.needsExercise({ status: 'bad', meals: [{ slot: '저녁' }] }, 18), true);
  assert.equal(L.needsExercise({ status: 'good', meals: [] }, 21), false);
});

test('위고비 버튼은 주사 요일에, 기록 전까지', () => {
  const d = empty();
  d.profile.wegovyDay = '4'; // 목
  assert.equal(L.wegovyDue(d, '2027-01-07'), true);
  assert.equal(L.wegovyDue(d, '2027-01-08'), false);
  d.shots.push({ date: '2027-01-07' });
  assert.equal(L.wegovyDue(d, '2027-01-07'), false);
});

test('글 입력: 체중·걸음', () => {
  assert.deepEqual(L.parseQuickText('체중 60.5'), { type: 'weight', value: 60.5 });
  assert.deepEqual(L.parseQuickText('걸음 8,200보'), { type: 'steps', value: 8200 });
  assert.equal(L.parseQuickText('김치찌개 한 그릇'), null);
});

test('인바디: 날짜순 정렬, 같은 검사는 한 번만, 기초대사량 사용', () => {
  let list = L.upsertInbody([], { datetime: '2027-03-01 09:00', bmr: 1400 });
  list = L.upsertInbody(list, { datetime: '2027-01-01 09:00', bmr: 1300 });
  list = L.upsertInbody(list, { datetime: '2027-03-01 09:00', bmr: 1420 });
  assert.deepEqual(list.map((r) => r.bmr), [1300, 1420]);
  assert.equal(L.bmrFor({ ...empty(), inbody: list }, '2027-04-01'), 1420);
});
