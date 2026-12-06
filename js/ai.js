// Gemini API(무료 등급)로 사진·글 분석, Apps Script로 캘린더 읽기
const API = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-flash-latest';

const PROMPT = `You read one photo or one Korean text note for a personal health diary. Reply with JSON only.
Choose "type": "treadmill" (treadmill result screen), "inbody" (InBody body composition sheet), "meal" (food or drink, or a text describing food), or "other".
Never output names, phone numbers, member IDs or place names. Use null for anything you cannot read. Do not guess InBody or treadmill numbers.
treadmill: {"type":"treadmill","minutes":number,"km":number,"speed":number,"kcal":number,"hrAvg":number,"hrMax":number}
inbody: {"type":"inbody","datetime":"YYYY-MM-DD HH:mm","weight","smm","bfm","pbf","bmi","visceral","whr","bmr","tbw","protein","minerals","score",
 "leanLA","leanRA","leanTR","leanLL","leanRL","fatLA","fatRA","fatTR","fatLL","fatRL"} (all numbers; the left side of the sheet is the left limb L)
meal: {"type":"meal","items":[{"name":"Korean food name with amount","kcal":number,"carb":grams,"protein":grams,"fat":grams}]} (estimate Korean portions)
other: {"type":"other"}`;

async function pickModel(key) {
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!res.ok) throw new Error('API 키 확인');
  const { models = [] } = await res.json();
  const flash = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace('models/', ''))
    .filter((n) => /^gemini-[\d.]+-flash(-lite)?$/.test(n))
    .sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1]) || a.length - b.length);
  if (!flash.length) throw new Error('사용 가능한 모델 없음');
  return flash[0];
}

async function call(settings, parts, model) {
  return fetch(`${API}/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiKey },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
    }),
  });
}

export async function analyze(settings, { image, text }) {
  if (!settings.geminiKey) throw new Error('설정에서 API 키 입력');
  const parts = [{ text: PROMPT }];
  if (image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: image.split(',')[1] } });
  if (text) parts.push({ text: `Note: ${text}` });

  let model = settings.model || DEFAULT_MODEL;
  let res = await call(settings, parts, model);
  if (res.status === 404) {
    model = await pickModel(settings.geminiKey);
    res = await call(settings, parts, model);
  }
  if (res.status === 429) throw new Error('무료 사용량 초과 · 잠시 후');
  if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'API 키 확인' : `분석 실패 (${res.status})`);
  const body = await res.json();
  const answer = body.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return { model, result: parseResult(answer) };
}

export function parseResult(answer) {
  const json = JSON.parse(answer.replace(/^```(?:json)?|```$/g, '').trim());
  const result = Array.isArray(json) ? json[0] : json;
  if (!['treadmill', 'inbody', 'meal', 'other'].includes(result?.type)) throw new Error('인식 실패');
  return result;
}

// 사진을 줄이고, 필요하면 위쪽(전화번호 등)을 가린다. 원본은 어디에도 저장하지 않는다.
export async function prepareImage(file, maskTop) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  if (maskTop) {
    ctx.fillStyle = '#000';
    // 회원번호 줄까지 가리고, 검사일시는 남도록 왼쪽 60%만 가린다
    ctx.fillRect(0, 0, canvas.width, canvas.height * 0.06);
    ctx.fillRect(0, canvas.height * 0.06, canvas.width * 0.3, canvas.height * 0.055);
    ctx.fillRect(canvas.width * 0.65, 0, canvas.width * 0.35, canvas.height * 0.09);
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}

export async function fetchCalendar(settings, from, to) {
  const url = new URL(settings.calendarUrl);
  if (url.hostname !== 'script.google.com') throw new Error('script.google.com 주소 필요');
  url.search = new URLSearchParams({ token: settings.calendarToken, from, to });
  const res = await fetch(url);
  const body = await res.json();
  if (!body.events) throw new Error('캘린더 암호 확인');
  return body.events;
}
