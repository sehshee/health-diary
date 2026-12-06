// 기록은 이 기기(localStorage)에만 저장한다. 사진은 저장하지 않는다.
const KEY = 'health-diary-v1';

export const defaults = () => ({
  entries: [], periods: [], weights: {}, steps: {}, inbody: [], shots: [], events: {},
  profile: { age: '', height: '', weight: '', goalWeight: '', wegovyDay: '', cycle: '' },
  settings: { mode: '다크', geminiKey: '', model: '', calendarUrl: '', calendarToken: '', houseMin: {}, calendarAt: '', workRules: '' },
});

export function normalize(raw) {
  const base = defaults();
  const data = { ...base, ...(raw || {}) };
  data.profile = { ...base.profile, ...(raw?.profile || {}) };
  data.settings = { ...base.settings, ...(raw?.settings || {}) };
  return data;
}

export function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}

export function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

// 백업 파일에는 API 키와 캘린더 암호를 넣지 않는다.
export function exportJson(data) {
  const settings = { ...data.settings, geminiKey: '', calendarToken: '' };
  return JSON.stringify({ ...data, settings }, null, 2);
}

export function importJson(text, current) {
  const raw = JSON.parse(text);
  if (!raw || !Array.isArray(raw.entries) || !Array.isArray(raw.inbody)) throw new Error('백업 파일이 아닙니다');
  const data = normalize(raw);
  data.settings.geminiKey = current.settings.geminiKey;
  // 주소가 달라지면 암호를 보내지 않도록 비운다
  data.settings.calendarToken = data.settings.calendarUrl === current.settings.calendarUrl ? current.settings.calendarToken : '';
  return data;
}
