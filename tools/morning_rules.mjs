/* THE CONTENT RULES OF THE MORNING ROUTINE (type "morning"), from the approved design of 12/08/2026.
   tools/check_content.mjs runs them on every morning sheet AS IT IS RUN on each of its days (the type's "prepare"
   makes the day's sheet), and tests/content_rules.mjs breaks the data rule by rule and expects every break found.

     check(sheet)       a sheet as it is run on one day, with a class list of made-up names: what is wrong with it
     checkRaw(sheet)    the sheet's file itself: no name of a person, a schedule for each of its days

   This file holds no name of a real person and no list of real names. */
import { countChoices, orderPlan } from '../js/types/morning.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const STANDINS = ['Ana', 'Ben', 'Kai', 'Lee', 'Max', 'Sam', 'Zoe'];      // the made-up class of the tests. Real first names are only ever on his iPad
const CLASS_SIZE = 8;                                                             // the student and 7 classmates
const ROLL_ASK = 'Is {who} here today?';
const ACTIVITIES = ['FAST', 'Art', 'Snack', 'CBI', 'Lunch', 'Guitar', 'Cooking', 'Speech'];
const KEY = 'FAST = Functional Academic Skills';
const MAX_ORDER_PICKS = 3, MAX_PROBLEMS_A_PAGE = 5, CARDS_A_PAGE = [3, 5];

/* a time of the school day in minutes: 8:30 to 12:59 are as written, 1:00 to 7:59 are after noon */
const mins = t => { const [h, m] = String(t).split(':').map(Number); return (h < 8 ? h + 12 : h) * 60 + m; };
const isProblem = x => !x.guided && x.scored !== false;
const word = (text, w) => new RegExp('(^|[^A-Za-z0-9])' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Za-z0-9])', 'i').test(String(text));
export function check(sheet) {
  const out = [], bad = (rule, text) => out.push(rule + ': ' + text);
  const m = sheet.morning || {}, items = sheet.items || [], parts = sheet.parts || [];
    const on = screen => { const k = parts.findIndex(p => p.screen === screen); return k < 0 ? [] : items.filter(i => i.part === k); };
  const q = it => '"' + it.ask + '"';

  /* ---- the sheet as a whole ---- */
  const unscored = items.filter(i => i.scored === false), guided = items.filter(i => i.guided);
  /* V3: no sign-in card anywhere; only an attendance mark may be "not scored" */
  items.forEach(it => { if (/^Sign in\b/i.test(it.ask || '') || it.answer === '{fullname}' || JSON.stringify(it).includes('{fullname}')) bad('NO SIGN-IN', 'the sheet has no sign-in card and no name line (found ' + q(it) + ')');
    if (it.scored === false && it.kind !== 'mark') bad('NO SIGN-IN', q(it) + ' is marked scored: false; only an attendance mark may be'); });
  /* 12/08: the first question of EVERY page is "Do it together" (the pointer), and only that one */
  parts.forEach((p, k) => { const mine = items.filter(i => i.part === k), g = mine.filter(i => i.guided);
    if (g.length !== 1 || mine[0] !== g[0]) bad('DO IT TOGETHER', 'page "' + p.name + '": its first question (and only that one) is guided'); });
  /* a card = an item; the seven classmates of the class sheet are ONE card (it stays open while the person changes) */
  const cardsOf = mine => mine.filter((x, k) => !(x.kind === 'mark' && x.group === 'roll' && k && mine[k - 1].group === 'roll')).length;
  parts.forEach((p, k) => {
    const mine = items.filter(i => i.part === k), probs = mine.filter(isProblem), n = cardsOf(mine), att = p.screen === 'attendance';
    if (n < (p.screen === 'report' ? 2 : CARDS_A_PAGE[0]) || n > CARDS_A_PAGE[1]) bad('PAGE', p.name + ' has ' + n + ' cards (3 to 5)');
    if (probs.length > MAX_PROBLEMS_A_PAGE) bad('PAGE', p.name + ' has ' + probs.length + ' scored problems (5 at the most)');
    if (probs.length < (att || p.screen === 'report' ? 1 : 2)) bad('PAGE', p.name + ' has ' + probs.length + ' scored problems (' + (att ? '1' : '2') + ' or more)');
  });
  items.forEach((it, k) => {
    if (it.count && (it.choices || it.answer != null)) bad('COUNT', q(it) + ' has a fixed answer or fixed choices: both are made from his own marks');
    if (it.choices) {
      const texts = it.choices.map(c => c.text);
      const nums = texts.map(t => /^\d+°?$/.test(t) ? parseInt(t, 10) : null);
      if (nums.every(n => n != null) && nums.join() !== nums.slice().sort((x, y) => x - y).join()) bad('CHOICES', q(it) + ': number choices stand in counting order');
      if (texts.length < 3) bad('CHOICES', q(it) + ' has ' + texts.length + ' choices (3 or more)');
      if (new Set(texts).size !== texts.length) bad('CHOICES', q(it) + ' has the same choice twice');
      if (texts.filter(t => t === it.answer).length !== 1) bad('CHOICES', q(it) + ': the answer is among the choices exactly once');
    }
    /* nothing gives the answer away: not the question itself, not the words kept for the Next card, not the way's ring */
    const a = String(it.answer == null ? '' : it.answer), plain = a.startsWith('thermo:') ? null : a.replace('°', '');
    if (it.kind !== 'order' && it.kind !== 'mark' && plain && word(it.ask, plain)) bad('GIVES AWAY', q(it) + ' holds its own answer (' + a + ')');
    const nx = items[k + 1];
    if (nx && nx.part === it.part && nx.preview && plain && word(nx.preview, plain)) bad('GIVES AWAY', 'the Next words "' + nx.preview + '" hold the answer of ' + q(it));
    if (it.kind === 'panel' && it.point) {
      const key = /^\d+$/.test(a) ? 'date:' + a : SHORT.includes(a) ? 'day:' + a : a.includes(':') ? a : 'card:' + a;
      if (it.point === key) bad('GIVES AWAY', 'the way of ' + q(it) + ' rings the answer itself (' + it.point + ')');
    }
  });

  /* ---- V3: the class sheet (page 1) ---- */
  const A = m.attendance;
  if (A) {
    const mine = on('attendance'), marks = mine.filter(i => i.kind === 'mark'), counts = mine.filter(i => i.count), me = marks[0], rollItems = marks.slice(1);
    if (A.roster !== 'device') bad('ROSTER', 'the classmates\' names come from the iPad only (attendance.roster: "device")');
    if (A.absent || A.note || A.seats) bad('ATTENDANCE', 'the content knows no absence, has no office note and no seating: the iPad cannot know who is in the room');
    if (items.some(i => i.shows === 'note')) bad('ATTENDANCE', 'a question shows an office note; there is none any more');
    if (A.girls || (A.mates || []).some(p => !STANDINS.includes(p && p.name))) bad('ROSTER', 'the content holds a class list: a name is never in the content');
    if (marks.length !== CLASS_SIZE) bad('ATTENDANCE', CLASS_SIZE + ' marks: the student and ' + (CLASS_SIZE - 1) + ' classmates (found ' + marks.length + ')');
    if (!(me && mine[0] === me && me.guided && me.who === 'me' && me.answer === 'present' && me.point === 'seat:me')) bad('ATTENDANCE', 'the first card is his own row: Do it together, the pointer shows Present');
    rollItems.forEach((r, k) => {
      if (r.guided || r.scored !== false) bad('ATTENDANCE', 'the mark of classmate ' + (k + 1) + ' is not scored (scored: false) and not guided');
      if (r.answer != null) bad('ATTENDANCE', 'the mark of classmate ' + (k + 1) + ' has a right answer; there is none (he looks around the room)');
      if (r.who !== k || r.group !== 'roll') bad('ATTENDANCE', 'the classmates come in the order of the roster (A to Z), in one card (group: roll)');
      if (r.ask !== ROLL_ASK) bad('ROSTER', 'the question of a mark is "' + ROLL_ASK + '", word for word: the name comes from the roster');
      if (r.voice !== 'device') bad('VOICE', 'the question of classmate ' + (k + 1) + ' is read once by the iPad\'s own voice (voice: "device"): a name is never a recorded clip');
      if (!r.rollSay || /\{who\}/.test(r.rollSay)) bad('ROSTER', 'the roll has one spoken line (rollSay), and it names nobody');
    });
    if (marks.length && mine.findIndex(i => i.count) < mine.lastIndexOf(marks[marks.length - 1])) bad('COUNT', 'the count comes after the last mark');
    if (!counts.length) bad('COUNT', 'the page has a count problem that is answered from his own marks');
    counts.forEach(c => { if (!['present', 'absent'].includes(c.count) || c.kind !== 'cards' || !isProblem(c)) bad('COUNT', q(c) + ' counts the Present or the Absent marks, as a scored pick of three'); });
    items.forEach(it => { if (it.voice === 'device' && !(it.kind === 'mark' && it.group === 'roll') && !['weekday','neighbor','offset','high','unique-high','clothes'].includes(it.dynamic)) bad('VOICE', q(it) + ': only dynamic questions and the roll are read by the iPad\'s own voice; everything else is a recorded line'); });
    /* no name is fixed in anything this page says or shows */
    mine.forEach(it => { const texts = [it.ask, it.groupAsk, it.way, it.preview, it.praise, it.rollSay, it.hint].filter(Boolean).join(' | ');
      STANDINS.forEach(n => { if (word(texts, n)) bad('ROSTER', q(it) + ' holds the name ' + n + ': every name on this page comes from the roster'); }); });
    /* the count rule: three different numbers, the answer among them, in counting order, for every possible sheet */
    for (let n = 0; n <= CLASS_SIZE; n++) { const c = countChoices(n, CLASS_SIZE - n, CLASS_SIZE);
      if (c.length !== 3 || new Set(c).size !== 3 || !c.includes(n) || c.some(x => x < 0 || x > CLASS_SIZE) || c.join() !== c.slice().sort((x, y) => x - y).join()) bad('COUNT', 'the three choices for a count of ' + n + ' are not three different numbers in order: ' + c.join(', ')); }
  }

  /* ---- calendar ---- */
  const mo = m.month;
  if (mo) {
    const monthName = mo.name.split(' ')[0];
    on('calendar').forEach(it => {
      let r;
      if ((r = /^Today is (\w+) (\d+)\. What day of the week is it\?$/.exec(it.ask))) {
        if (+r[2] !== mo.today || r[1] !== monthName) bad('CALENDAR', q(it) + ': today is ' + monthName + ' ' + mo.today);
        const wd = WEEKDAYS[(mo.start + mo.today - 1) % 7];
        if (it.answer !== wd) bad('CALENDAR', q(it) + ' is ' + wd);
        if (sheet.day && sheet.day !== wd) bad('CALENDAR', 'the sheet says ' + sheet.day + ', the calendar says ' + wd);
      } else if (/^What is tomorrow's date\?/.test(it.ask)) {
        if (it.answer !== String(mo.today + 1) || mo.today + 1 > mo.days) bad('CALENDAR', q(it) + ' is ' + (mo.today + 1) + ', inside this month');
      } else if (/^What was yesterday's date\?/.test(it.ask)) {
        if (mo.today !== mo.days || it.answer !== String(mo.today - 1)) bad('CALENDAR', 'yesterday is used only at month end');
      } else if ((r = /^What is the date (\d+) (days?|weeks?) (after|before) today\?$/.exec(it.ask))) {
        const d = mo.today + (r[3] === 'before' ? -1 : 1) * r[1] * (r[2].startsWith('week') ? 7 : 1);
        if (d < 1 || d > mo.days || it.answer !== monthName + ' ' + d) bad('CALENDAR', q(it) + ' is ' + monthName + ' ' + d + ', inside this month');
      } else bad('CALENDAR', 'a question this check does not know: ' + q(it));
    });
  }

  /* ---- the real week in the TV ---- */
  const F = m.forecast;
  if (F && on('report').length) {
    const mine = on('report'), order = mine.filter(i => i.kind === 'order'), plan = orderPlan(F);
    const fair = plan.map((p, k) => p.asked ? k : -1).filter(k => k >= 0), want = fair.slice(0, MAX_ORDER_PICKS);
    /* a question about one day of the week: never today's own tile (it is marked TODAY and stands out); "will be"
       for a day after today, "was" for a day before it */
    const when = (it, day, future) => { const d = F.findIndex(x => x.day === day), t = F.findIndex(x => x.day === m.today);
      if (d === t) bad('TODAY', q(it) + ' asks for the tile marked TODAY: it stands out, and it is not a day that "will be"');
      else if ((d > t) !== future) bad('TODAY', q(it) + ': ' + day + ' is ' + (d > t ? 'after' : 'before') + ' today, so the question says "' + (d > t ? 'will' : 'was') + '"'); };
    mine.filter(i => i.kind !== 'order').forEach(it => {
      let r;
      if (/^What is the weather today\?$/.test(it.ask)) { const f = F.find(x => x.day === m.today); if (!f || it.answer !== f.weather) bad('WEATHER', q(it) + ' is ' + (f && f.weather)); }
      else if ((r = /^How warm (will it be|was it) on (\w+)\?$/.exec(it.ask))) { const f = F.find(x => WEEKDAYS[SHORT.indexOf(x.day)] === r[2]); if (!f || it.answer !== f.temp + '°') bad('WEATHER', q(it) + ' is ' + (f && f.temp) + '°'); if (f) when(it, f.day, r[1] === 'will it be'); }
      else if ((r = /^Which day (will be|was) (\d+)°\?$/.exec(it.ask))) { const same = F.filter(x => x.temp === +r[2]); if (same.length !== 1) bad('TIE', q(it) + ' has ' + same.length + ' right answers (' + same.map(x => x.day).join(', ') + '): ask it only in a week where one day has this high'); else { if (it.answer !== same[0].day) bad('WEATHER', q(it) + ' is ' + same[0].day); when(it, same[0].day, r[1] === 'will be'); } }
      else bad('WEATHER', 'a question this check does not know: ' + q(it));
    });
    /* coldest to warmest: the problems are the first fair places, three at the most; a tied place is never a problem */
    order.forEach(it => { const p = plan[it.slot]; if (!p) return bad('ORDER', 'no place ' + it.slot + ' in the row');
      if (!p.asked) { const same = F.filter(x => x.temp === p.temp).map(x => x.day); bad('TIE', 'place ' + (it.slot + 1) + ' of the row is not fair to ask: ' + (same.length > 1 ? same.join(' and ') + ' are both ' + p.temp + '°' : 'it is the last day left') + '. The sheet puts it in by itself'); }
      if (it.answer !== p.temp) bad('ORDER', 'place ' + (it.slot + 1) + ' takes ' + p.temp + '°, the data says ' + it.answer + '°');
      if (it.pick != null && it.pick !== p.day) bad('ORDER', 'place ' + (it.slot + 1) + ' is ' + p.day + ', the mock-up picks ' + it.pick); });
    /* a page that has the row at all (form B asks "Which day will be 73°?" in its place) */
    const have = order.map(i => i.slot);
    if (have.length && (have.join() !== want.slice(0, have.length).join())) bad('ORDER', 'the problems of the row are the first fair places, in order (one or more of places ' + (want.map(k => k + 1).join(', ') || 'none (fewer than 2 fair places: no order card this week)') + '); the data has ' + have.map(k => k + 1).join(', '));
  }

  /* ---- the pretend week ---- */
  const P = m.pretend;
  if (P) {
    if (P.some(d => 'temp' in d)) bad('PRETEND', 'the pretend week has no temperatures');
    on('pretend').forEach(it => {
      let r;
      if (!/^In the pretend week, /.test(it.ask)) bad('PRETEND', q(it) + ' says which week it asks about ("In the pretend week, ...")');
      if ((r = /what is the weather on (\w+)\?$/.exec(it.ask))) { const d = P.find(x => WEEKDAYS[SHORT.indexOf(x.day)] === r[1]); if (!d || it.answer !== d.weather) bad('PRETEND', q(it) + ' is ' + (d && d.weather)); }
      else if ((r = /when will it be (\w+)\?$/.exec(it.ask))) { const same = P.filter(x => x.weather === r[1]); if (same.length !== 1) bad('TIE', q(it) + ' has ' + same.length + ' right answers (' + same.map(x => x.day).join(', ') + ')'); else if (it.answer !== same[0].day) bad('PRETEND', q(it) + ' is ' + same[0].day); }
      else bad('PRETEND', 'a question this check does not know: ' + q(it));
      if (it.says) {
        if (!it.saysNote) bad('REPORTER', 'a line over the reporter says that the reporter is wrong (saysNote)');
        if (word(it.says, it.answer)) bad('REPORTER', 'the reporter says the right answer; the reporter makes a mistake');
        if (!it.choices.some(c => c.text !== it.answer && word(it.says, c.text))) bad('REPORTER', 'what the reporter says is one of the wrong choices');
      }
    });
  }

  /* ---- thermometers ---- */
  if (m.thermo && on('thermometer').length) {
    if (m.thermo.value % 10) bad('THERMOMETER', 'the line stops on a 10');
    on('thermometer').filter(i => /^Count by 10s up to the top of the line/.test(i.ask)).forEach(it => { if (it.answer !== m.thermo.value + '°') bad('THERMOMETER', q(it) + ' is ' + m.thermo.value + '°'); });
    /* V3.1: only 0, 50 and 100 are written on the scale, so a count is never read off a label; a second count goes to a star */
    const LABELS = [0, 50, 100], st = m.thermo.star;
    if (LABELS.includes(m.thermo.value)) bad('THERMOMETER', 'the line stops on a 10 that is not written on the scale (not 0, 50 or 100)');
    if (st != null && (st % 10 || st === m.thermo.value || LABELS.includes(st) || st < 0 || st > 100)) bad('THERMOMETER', 'the star sits on a 10 of its own that is not written on the scale and is not the line');
    on('thermometer').forEach(it => {
      if (/^Count by 10s up to the star/.test(it.ask)) { if (st == null || it.answer !== st + '°') bad('THERMOMETER', q(it) + ' is ' + st + '° (the star)'); }
      else if (/Where does \d+ go/.test(it.ask)) bad('THERMOMETER', q(it) + ': "between two 10s" is not a goal part; a second count takes its place');
      else if (!/^Count by 10s up to the top of the line/.test(it.ask) && !it.guided) bad('THERMOMETER', 'a question this check does not know: ' + q(it)); });
  }
  const T3 = m.thermo3;
  if (T3) {
    if (T3.some(t => t.value % 10) || new Set(T3.map(t => t.value)).size !== T3.length) bad('THERMOMETER', 'three thermometers, each on its own 10');
    on('thermo3').forEach(it => {
      let r;
      if ((r = /Which thermometer shows (\d+)°\?$/.exec(it.ask))) { const same = T3.filter(t => t.value === +r[1]); if (same.length !== 1 || it.answer !== 'thermo:' + same[0].tag) bad('TIE', q(it) + ': one thermometer shows it, and it is the answer'); }
      else if ((r = /^Count by 10s on thermometer (\w)\./.exec(it.ask))) { const t = T3.find(x => x.tag === r[1]); if (!t || it.answer !== t.value + '°') bad('THERMOMETER', q(it) + ' is ' + (t && t.value) + '°'); }
      else if (/^Which thermometer shows the coldest day\?$/.test(it.ask)) { const min = Math.min(...T3.map(t => t.value)), same = T3.filter(t => t.value === min); if (same.length !== 1 || it.answer !== 'thermo:' + same[0].tag) bad('TIE', q(it) + ': one thermometer is the lowest, and it is the answer'); }
      else bad('THERMOMETER', 'a question this check does not know: ' + q(it));
    });
  }

  /* ---- the day's schedule ---- */
  const S = m.schedule;
  if (S && on('schedule').length) {
    const cards = S.cards, mine = on('schedule'), count = n => cards.filter(c => c.name === n).length, at = n => cards.findIndex(c => c.name === n);
    if (/^Wednesday/.test(S.day)) bad('WEDNESDAY', 'no schedule page on a Wednesday until the late-start times are given');
    if (cards.length < 5 || cards.length > 9) bad('SCHEDULE', cards.length + ' cards (5 to 9 fit the line)');
    cards.forEach((c, k) => {
      const extra = Object.keys(c).filter(x => !['name', 'time', 'picture'].includes(x));
      if (extra.length) bad('PUBLIC', 'a schedule card holds a name, a start time and a picture, nothing else (found: ' + extra.join(', ') + ')');
      if (!ACTIVITIES.includes(c.name)) bad('PUBLIC', '"' + c.name + '" is not one of the activity names of the schedule');
      if (c.name.length > 7) bad('SCHEDULE', '"' + c.name + '" is longer than 7 letters: check that it fits its card');
      if (!/^\d{1,2}:\d\d$/.test(c.time)) bad('SCHEDULE', 'a start time is written like 9:33 (found "' + c.time + '")');
      if (k && mins(c.time) <= mins(cards[k - 1].time)) bad('SCHEDULE', c.name + ' at ' + c.time + ' does not come after ' + cards[k - 1].time);
    });
    if (cards.some(c => c.name === 'FAST') !== (S.key === KEY)) bad('SCHEDULE', 'the key line under the time line says "' + KEY + '" on a day with FAST');
    const now = mins(S.now), nx = cards.find(c => mins(c.time) > now);
    if (now % 5) bad('CLOCK', S.now + ' is not on a 5-minute mark');
    if (cards.some(c => c.time === S.now)) bad('CLOCK', S.now + ' is a start time: the clock shows a time between two starts');
    if (!(now > mins(cards[0].time) && now < mins(cards[cards.length - 1].time))) bad('CLOCK', S.now + ' lies after the first start and before the last');
    if (!S.pretend && cards[1] && now >= mins(cards[1].time)) bad('CLOCK', 'a clock later than the first period does not show the real time of the routine: mark the day pretend');
    if (mine.length !== 4) bad('SCHEDULE', 'the schedule page has 4 questions (found ' + mine.length + ')');
    const [clock, next, start, fourth] = mine;
    if (clock) {
      if (clock.answer !== S.now || clock.point !== 'clock') bad('CLOCK', 'question 1 reads the clock: the answer is ' + S.now);
      if (/^Pretend it is later\./.test(clock.ask) !== !!S.pretend) bad('CLOCK', 'the clock question says "Pretend it is later." on a pretend day, and only then');
      (clock.choices || []).forEach(c => { if (c.text !== S.now && cards.some(x => x.time === c.text)) bad('CLOCK', 'the choice ' + c.text + ' is a start time of the line'); });
    }
    if (mine.filter(i => i.flag === 'now').length !== 1 || !next || next.flag !== 'now') bad('NOW FLAG', 'the Now flag belongs to question 2, "What comes next?" (flag: now), and to no other');
    if (next && nx) {
      if (next.kind !== 'panel' || next.answer !== nx.name) bad('NEXT', 'what comes next after ' + S.now + ' is ' + nx.name);
      if (count(nx.name) !== 1) bad('NEXT', nx.name + ' comes more than once in the day: it cannot be the answer');
    }
    if (start && nx) {
      const r = /^When does (\w+) start\?$/.exec(start.ask);
      if (!r || r[1] !== nx.name || start.answer !== nx.time) bad('START', 'question 3 asks when ' + nx.name + ' starts: ' + nx.time);
      (start.choices || []).forEach(c => { if (!cards.some(x => x.time === c.text)) bad('START', 'the choice ' + c.text + ' is not a time of the line'); });
      if (!start.preview) bad('GIVES AWAY', 'question 3 names the answer of question 2: it needs Next words of its own (preview)');
    }
    if (fourth) {
      let r, ans = null;
      if ((r = /What starts at (\d+:\d\d)\?$/.exec(fourth.ask))) { const same = cards.filter(c => c.time === r[1]); ans = same.length === 1 ? same[0].name : null; }
      else if ((r = /What do we do after (\w+)\?$/.exec(fourth.ask))) { ans = count(r[1]) === 1 && cards[at(r[1]) + 1] ? cards[at(r[1]) + 1].name : null; }
      else if ((r = /What do we do just before (\w+)\?$/.exec(fourth.ask))) { ans = count(r[1]) === 1 && at(r[1]) > 0 ? cards[at(r[1]) - 1].name : null; }
      else bad('SCHEDULE', 'a question this check does not know: ' + q(fourth));
      if (r && (ans == null || fourth.answer !== ans)) bad('SCHEDULE', q(fourth) + ' is ' + ans);
      if (r && !new RegExp('^Today is ' + S.day.split("'")[0] + '\\. ').test(fourth.ask)) bad('SCHEDULE', q(fourth) + ' begins with the day ("Today is ' + S.day.split("'")[0] + '.")');
    }
    /* a name that comes more than once in the day (FAST) is never asked about, never an answer, never what a way rings */
    const twice = [...new Set(cards.map(c => c.name))].filter(n => count(n) > 1);
    mine.forEach(it => twice.forEach(n => {
      if (it.answer === n) bad('REPEATED NAME', n + ' is the answer of ' + q(it));
      if (word(it.ask, n)) bad('REPEATED NAME', q(it) + ' asks about ' + n);
      if (it.point === 'card:' + n) bad('REPEATED NAME', 'the way of ' + q(it) + ' rings ' + n);
      (it.choices || []).forEach(c => { if (c.text === n) bad('REPEATED NAME', n + ' is a choice of ' + q(it)); });
    }));
  }

  /* ---- public content: nothing of the school but activity names and times; no person but the made-up classmates ---- */
  const strings = [];
  (function walk(v, key) { if (typeof v === 'string') strings.push([key, v]); else if (Array.isArray(v)) v.forEach(x => walk(x, key)); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k)); })({ morning: m, items, parts }, '');
  strings.forEach(([key, s]) => {
    if (/\b(Mr|Mrs|Ms|Miss|Dr|Prof)\b\.?\s+[A-Z]/.test(s)) bad('PUBLIC', 'a title before a name: "' + s + '"');
    if (/\b(Room|Rm|Period|Per\.|Teacher|Aide|Para)\b/i.test(s)) bad('PUBLIC', 'a word about the school\'s rooms, periods or staff: "' + s + '"');
    if (/\d{4,}/.test(s.replace(/\b20\d\d\b/g, ''))) bad('PUBLIC', 'a long number (a course code or a student number?): "' + s + '"');
    if (/@|https?:/.test(s)) bad('PUBLIC', 'an address: "' + s + '"');
    if (/\{(?!who\}|name\})/.test(s)) bad('PUBLIC', 'an unknown placeholder: "' + s + '"');
  });
  return out;
}

/* the sheet's file itself */
export function checkRaw(sheet) {
  const out = [], bad = (rule, text) => out.push(rule + ': ' + text);
  const m = sheet.morning || {}, items = sheet.items || [], parts = sheet.parts || [];
  const A = m.attendance, sp = parts.findIndex(p => p.screen === 'schedule');
  if (A) {
    if (A.roster !== 'device') bad('ROSTER', 'the classmates\' names come from the iPad only (attendance.roster: "device")');
    if (A.mates || A.girls || A.names) bad('ROSTER', 'the content holds a class list: a name is never in the content');
    if (A.me !== '{name}') bad('ROSTER', 'his own tile takes his name from the iPad (attendance.me: "{name}")');
    const extra = Object.keys(A).filter(k => !['title', 'roster', 'me'].includes(k));
    if (extra.length) bad('ATTENDANCE', 'attendance holds a title, roster and me, nothing else (found: ' + extra.join(', ') + ')');
  }
  if (m.schedule) bad('SCHEDULE', 'one schedule for each weekday of the form (morning.schedules), not one fixed schedule');
  const S = m.schedules || {}, days = Object.keys(S), none = m.scheduleNone || [];
  if (sp >= 0) {
    if (!days.length) bad('SCHEDULE', 'the schedule page needs a schedule for each of its days (morning.schedules)');
    days.forEach(d => {
      if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(d)) bad('SCHEDULE', '"' + d + '" is not a school day (Mon to Fri)');
      if (none.includes(d)) bad('WEDNESDAY', d + ' has a schedule and is named as a day without one');
      if (S[d].day !== WEEKDAYS[SHORT.indexOf(d)] + "'s schedule") bad('SCHEDULE', 'the schedule of ' + d + ' is titled "' + S[d].day + '"');
    });
    if (S.Wed) bad('WEDNESDAY', 'no schedule page on a Wednesday until the late-start times are given');
    items.filter(i => i.part === sp).forEach(i => { if (!days.includes(i.day)) bad('SCHEDULE', '"' + i.ask + '" does not say which day\'s schedule it is for (day)'); });
    items.filter(i => i.part !== sp && i.day).forEach(i => bad('SCHEDULE', '"' + i.ask + '" is not on the schedule page and has a day'));
  }
  return out;
}
