// script.google.com 에 붙여넣고 "웹 앱"으로 배포하면, 앱이 일정 제목과 날짜만 읽어 갑니다.
// 1) 아래 TOKEN을 본인만 아는 긴 문자열(20자 이상)로 바꾸세요.
const TOKEN = '여기를-긴-암호로-바꾸세요';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (TOKEN.indexOf('여기를') === 0 || p.token !== TOKEN) return reply({ error: 'auth' });
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(p.from) || !day.test(p.to)) return reply({ error: 'range' });

  const from = new Date(p.from + 'T00:00:00+09:00');
  const to = new Date(p.to + 'T23:59:59+09:00');
  const events = {};
  CalendarApp.getAllCalendars()
    .filter((c) => c.isSelected() && !c.isHidden() && c.getId().indexOf('#holiday') < 0)
    .forEach((calendar) => {
      calendar.getEvents(from, to).forEach((ev) => {
        const key = Utilities.formatDate(ev.getStartTime(), 'Asia/Seoul', 'yyyy-MM-dd');
        const list = events[key] || (events[key] = []);
        if (list.indexOf(ev.getTitle()) < 0) list.push(ev.getTitle());
      });
    });
  return reply({ events: events });
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
