# How the engine is built

This is a worksheet engine, not one set of worksheets. Three things are kept apart so each can grow on its own:

| Part | Where | What it is |
|---|---|---|
| **Engine** | `js/engine/`, `css/engine.css` | Picking (hover or click), the response and reward rules, scores, the menu, the Scores page, sounds, the voice. The same for every sheet and every student. |
| **Sheet types** | `js/types/<name>.js`, `css/types/<name>.css`, shared drawn parts in `js/parts/` | One plug-in per kind of activity (count bills, fill a grid, find the sentence). A type draws a problem and says which things can be picked. |
| **Content** | `content/sheets/*.json`, `content/packets/*.json` | Worksheets as data. A new form of a sheet is a new data file, no code. See `docs/CONTENT.md`. |

It is a static page with no build step. Open `index.html` through any web server.

```
python3 -m http.server 8765 --bind 127.0.0.1      # then open http://127.0.0.1:8765/
```

## Folder map

```
index.html              the one page
css/ff-engine.css       the Fun Friday look, an exact copy (do not edit: see "The Fun Friday copy")
css/engine.css          this engine's own styles
css/parts.css           styles of the shared parts (bill, picture)   css/parts-time.css  (clock, timeline)
css/types/<name>.css    one file per sheet type
js/ff-engine.js         the Fun Friday sounds and effects, an exact copy
js/winfx-astra.js       the end-of-sheet win show, an exact copy
js/engine/main.js       start-up: reads the link, loads the packet, opens the home page
js/engine/runner.js     runs one sheet; THE RESPONSE AND REWARD RULES live here
js/engine/access.js     hover and click picking
js/engine/audio.js      sounds          js/engine/speech.js   the voice
js/engine/hear.js       writing that is picked to hear it
js/engine/store.js      settings, the student's name, the scores (on the device), CSV and share link
js/engine/ui.js         score strip, stamps, coach line
js/engine/phrases.js    every line the engine itself says
js/engine/words.js      numbers, money and clock times as spoken words
js/engine/screens/      home, result, menu, scores
js/types/index.js       the list of sheet types
js/types/say-sentence-facts.js   which card fits a Mata Mart moment (the type say-sentence and the content check share it)
js/parts/               bill.js, picture.js, clock.js, timeline.js
content/                sheets and packets
voice/lines.json        every line the app can say        voice/clips.json + voice/clips/   the recorded voice
assets/                 fonts, star, pictures: copies from the shared art library (assets.lock.json)
tools/                  check.sh (run before every publish), privacy_scan.sh (its privacy step), voice_lines.mjs,
                        calc_rules.mjs (the content rules of the calculator sheets, run by check_content.mjs),
                        voice_build.py, ff_engine.py
tests/                  robot.mjs (plays one sheet), all.mjs (every sheet, every way), voice.mjs (the voice rule),
                        pay.mjs (Pay at Mata Mart: a response in steps), total-type.mjs (Total the Bills Part A: the number pad), finish-sentence.mjs (Where and When?: the answer sentence), grid-stop.mjs (Fill In the Grid: the stop between the parts), together.mjs (the "Do it together" cue right after the directions), schedule.mjs (What's Going On Now?: no
                        cue before the first pick, the way, the fit), calc-story.mjs (the calculator sheets with times
                        and divide; M0146-B as before), calc_rules.mjs (each calculator content rule finds its break),
                        packet.mjs (the packet a sheet is in: a test opens a sheet of another packet with its packet), say-sentence.mjs (What Do You Say at Mata Mart?: the
                        fit, the voice, the two-field order slip with one score, the record, the order of the cards), screens.mjs (pictures of the pages),
                        serve.mjs (the tests' own web server), privacy_scan.test.sh (the privacy step on made-up
                        names and words)
docs/                   this file, CONTENT.md, DESIGN.md
```

## What happens when the page opens

1. `main.js` reads the link. After `#`: `p=` the packet, `n=` the student's first name (saved on the device; the part after
   `#` is never sent to the server), `scores=` a Share scores link. After `?`: test switches (below).
   The link's name is taken when it is new for this device. After that a name typed in the Menu stays, until the
   link itself carries another name.
2. It loads the sheet types (`js/types/index.js`), the packet and its sheets, and the list of voice clips.
3. The opening page waits for Start. A real click or tap wakes the sound (a browser stays silent until then).
   Holding the pointer on Start also goes on; a small note asks for one tap for sound.
4. Home shows one tile per sheet with the last score. A tile starts `runSheet(sheet)`.
5. `runner.js` runs the problems, saves the score record after every response, and ends on the result page.
6. The Scores page (Menu > Scores) shows every session kept on the device.

Test switches: `?sheet=M0121-G` straight into a sheet, `&item=3` start at a problem, `&seed=7` the same order every
time, `&test=1` no voice and tiny waits (for the robot), `&hover=0|1`, `&dwell=600`, `&screen=scores`,
`&marks=1` the robot's answer marks at normal speed with the real voice (what `robot.mjs --real` uses),
`&says=count|problem|none` what the voice says by itself (the Menu's "Voice by itself").
`hover`, `dwell`, `marks` and `says` hold for this visit only. They are never saved, so a test link cannot change a
student's settings. `item` works only together with `test=1` or `marks=1`: a sheet started in the middle is a
part of a sheet, so it is never saved as finished, never meets a goal and never gets the party. Every record
made with `test=1` or `marks=1` carries the support "test mode", so a test can never pass for a student's score.

## Picking: `js/engine/access.js`

A sheet type never listens to the mouse. It gives its targets to the engine and gets one call back per pick.

- A click, a tap or the keyboard picks at once.
- With Hover on, holding a mouse-type pointer still on a target fills a ring and picks it with no click.
  Hold time is a setting (1, 1.5, 2 or 3 s). A touch on the screen never starts a hold.
- A near miss still counts (14 px outside the edge). A short slip off the target pauses the hold (220 ms).
- When new targets appear, the pointer must move 9 px before a hold can start, so nothing is picked just because the
  pointer was resting there.
- A target that appeared right where the pointer was resting needs 1.6 times the hold (`UNDER`) until the pointer
  has left it once. The next problem's cards often appear where the last pick was made: a toe that only shifts
  where it rests should not pick the card under it.
- After any pick, clicks are ignored for 450 ms (a system "dwell click" cannot pick twice).
- When the page is left or comes back (another app, the screen slept), a hold stops, and the pointer must move again
  before a new one can start.
- The Menu button needs a longer hold: twice the hold time that is set, and at least 2.6 s.
- Inside the Menu the same long hold guards the buttons a student could not undo by himself or that change the
  score record: "Click only" (it turns hover off), "Skip this problem", "End sheet" and, in a sheet, "Scores"
  (it ends the sheet). A click or a tap on them works at once.

`arm(el, onPick, {dwellMs, tone, gate, keep, hover, quiet, once, still})` makes one element pickable and returns a
function that takes it back (`dwellMs` is a number, or a function that gives it while the hold runs).
`hover: false` is a target that only a click or a tap picks. The last three are for writing that is picked to
hear it: `quiet` (no tick, no press and no lock-in sound), `once` (after a pick, and when it was armed right under
the resting pointer, the pointer has to leave before a hold on it can start) and `still` (the hold counts only
while the pointer stays within 32 px, `STILL`: a pointer that moves along the words starts the hold over).
To leave a `once` target is to be farther from it than a near miss (14 px) for longer than a slip (220 ms). Being
nearer to another target is not enough: where two targets lie closer together than two near misses, every point
of the gap is near both, and a resting pointer that drifts into it, or jerks across it and straight back, has
not left the one it rests on.
`pickOne(targets)` waits for one pick among several; a target that carries `once: true` is armed with it (a step
that a resting pointer must not pick twice: "A response in steps", below). `setScope(el)` lets a layer on top (the
menu) take the pointer.

Writing that can be picked to hear it is armed by `js/engine/hear.js`: `hearable(node, lines, {onHeard, each, end,
hover})`. A sheet type does not call it; it hands its writing to the runner with `ctx.hear` (below), and the runner
makes it hearable while the student is asked to do something (a look step, the open answers), together with the
line at the bottom. A pick reads the lines aloud and does nothing else. One thing is read at a time; a new line, a
picked answer or the Menu stops it, and so does picking the writing again. Nothing is hearable while the voice or
the sounds are off.

## A sheet type

`js/types/<name>.js` exports one object:

```js
export default {
  id: 'bills-total',                 // the same as "type" in the sheet's data
  name: 'Count bills, pick the total',
  count(item) { return 1; },         // optional: how many scored responses a problem has (a grid: its blanks)
  practice: false,                   // optional: false = missed problems do not come back as practice
  lines(item) { return [...]; },     // EVERY line the type can say for this problem (the voice is recorded from it)
  async run(ctx, item) { ... }       // draw the problem into ctx.stage and ask for the response(s)
};
```

Three more hooks, all optional (the Morning Routine uses them):

- `prepare(sheet, {day, roster, fresh})` gives the sheet as it is run today, made from the sheet's data (`main.js`
  calls it when a sheet is started; the tests and the content check call it with a day and a made-up class list).
- `today(sheet, day)` says whether this form is the one for that weekday. Sheets with the same `code` share one
  tile on the home page: the form of the day (`loadPacket` in `main.js`).
- `teacher(item, sheet)` gives tools for the Teacher menu while this problem is open: `[{label, open(done)}]`.
  `open` puts up a dialog of its own and calls `done` when it is closed. A tool is for a tap or a click only.

In `ctx.ask(spec)`: `neutral: true` is a pick with no right or wrong (an attendance mark): no check, no X, a soft
tick, nothing in the record, and `after(target)` gives the line that is then written (`written: true`: not read
aloud). With `scored: false` the response has no stamp and is not counted in the sheet's score. `sayDevice` /
`ctx.hear(..., {device: true})` reads a line with the device's own on-device voice and never with a recorded
clip (a line with a classmate's name in it); with no such voice the line is not read.

The class list is in `store.js` (`roster`, `parseRoster`, `saveRoster`, `takeLinkRoster`; storage key `iw1.roster`,
apart from the profile and the scores). The marks of the attendance page are kept in the tab only
(`sessionStorage`, `iw1.roll.<sheet>`: by place on the list, no names) until the count is answered.

`count(item)` is how many scores a problem has; with no `count` it is 1. A problem with one score may still ask
several times (`more: true` on every scored response but the last): every response is written in the record, and the
problem gets its one score when its last response is done, by the worst thing that happened in it (skipped or shown,
then fixed, then with help, then first try).

`run` builds the problem with plain DOM, then calls `ctx.ask(spec)` once per response and awaits it:

| `spec` field | Meaning |
|---|---|
| `targets` | `[{el, correct, label}]` the things that can be picked. `label` is written in the teacher's record. |
| `say` | this problem's own line, read once before the answers open. At the first problem of a sheet the directions are read instead, because the two usually say the same (`sayAlways: true` reads the line after the directions too, for a line that is not in them: a story problem, a question; `writeAlways: true` writes it there without the voice, for a line that names something the directions do not: a price; `sayRole: 'text'` when it is only to be written) |
| `look` | async function: the look step, usually `ctx.touchAll(nodes, {onTouch})` (hover only; skipped for click; it ends when the aide switches it off in the Menu) |
| `model` | async function: show the way. A count in it is said (`ctx.sayEach`), its other lines are written. End it on the line that teaches: the last line stays at the bottom while he picks, and can be picked to hear it. Used for "Do it together", after a first miss, in practice and by Help |
| `helped` | function: `true` when the look step has given him the answer (a support, like "Count aloud"). The response then counts as "with help", never as a star. The same holds, with nothing to write here, when he picks writing to hear that the type handed over with `ctx.hear(node, lines, {help: 'name'})` while the response is open |
| `reveal` | async function: after a second miss, show the way to the answer and write it in one short line ("It is $30."). The engine keeps that line and adds "Pick it to go on.", until he picks |
| `praise` | words for a first-try right answer. Name what was done right ("$15. You counted by 5s.") |
| `onRight` | async function `(target, outcome)`: the type's own effect when the right answer is picked |
| `light` | `true` for many small responses in a row (a grid, calculator keys): quick feedback, no confetti |
| `more` | `true` when the same problem has another scored response after this one |
| `scored` | `false` for a response that never counts |
| `what` | a few words for the record when a problem has several responses ("key 2") |
| `pickIt` | this type's own words for "Pick it to go on." after a second miss, where "it" would name nothing on the page ("Pick Pay to go on.") |

**A response in steps** (Pay at Mata Mart: he touches each bill, then picks Pay). The response is still one
`ctx.ask` with one score; some of its targets are steps, and one is the answer. A target may carry:

| Target field | Meaning |
|---|---|
| `step` | function `(how)`: picking this target is a step, not an answer. No try, no score, nothing is said. The type marks what was touched at once, and the same answers stay open: they do not fade, the sound of the answers opening is not played again, Help does not blink, and the response time keeps running |
| `state` | function, asked every time the answers open and after every step: `'open'` (it can be picked), `'wait'` (it looks like the others but cannot be picked now: a bill that is not the next one) or `'locked'` (faded: Pay, while no bill is touched). A target without it is open |
| `again` | `true` for an answer that stays after a wrong pick (there is one Pay card: it has to be picked again). Its wrong mark goes when the answers open again. A wrong answer without it leaves, as on every other sheet |
| `once` | `true` (a getter) while a pointer that is resting on the target must not pick it by a hold: it has to leave the target first. The bill that was just touched, and the bill that was just put back. A click or a tap still picks it |
| `mark` | function, test links only: `'ok'`, `'x'` or `''` for the test robot, asked like `state` (what is right changes with every touch) |
| `correct`, `label` | may change with the steps (getters). Both are read once, at the moment of the pick. What the first pick was, right or wrong, is kept from that moment: the record's list of missed problems, a record written by "End sheet" in the middle of a correction, and the fast-guess check all use what was kept, never the target's `correct` of a later moment |

After a second miss only the right answer stays open, so a type's `reveal` has to leave its steps in the state
that makes its answer right (the bills up to the price touched, then Pay). A step is counted in the session's
`holds` or `clicks`; the response's own `picks` list names only its answers ("Pay with 2 bills ($10)").

`ctx` also gives: `stage` (the element to draw in), `item`, `sheet`, `settings`, `practice`, `hover`, `el(tag, cls, html)`,
`order(list, keep, right)` (a new order each session unless the sheet says `fixedOrder`; name the right one, or a test for it, as `right` and it is never in the same place more than twice in a row), `say(text, {role})`, `sayEach(words, fn, gap, {role})`
(a count), `hear(node, lines, {each, end, hover, help, helpFrom})` (writing he can pick to hear; `help: 'sample count heard'`
marks writing whose reading gives him the way to the answer, a whole count with the missing number in it: he may
hear it, a scored response that is open when the reading reaches line `helpFrom` (the first number) counts as "with
help" on a first pick, such writing is handed over with `hover: false` so that only a click or a tap reads it, and
the record's supports carry that
name), `coach(text, kind, still)` (the
written line at the bottom; `still` puts new words there with no bounce), `snd` (the sounds), `wait(ms)`,
`note(key)` (count something in the score record), `confetti(el)`, `reads` (true when the voice can read anything
right now: the voice and the sounds are on in the Menu). `hover` and `reads` are asked each time they are used, so
a change in the Menu in the middle of a sheet holds from then on.

**What a line is** (THE VOICE at the top of `runner.js`). Every line a type says with `ctx.say` is written at the
bottom. Whether the voice also says it by itself depends on its role and on the Menu's "Voice by itself":

| role | What it is | Said by itself |
|---|---|---|
| `'problem'` | the directions, a problem's own line (`spec.say` has this role) | once; not at the level "Nothing by itself", and not when the problem comes back in practice |
| `'count'` | a number of a count that shows the way (every `ctx.sayEach`, unless it is given `{role: 'text'}`) | at the default level only |
| `'asked'` | he or the aide asked for it (a speaker button, "Count aloud") | always |
| none | everything else: praise, "Count with me.", "Press 5.", "It is $30." | never: written only |

A line that is not said stays up long enough for a slow reader to read it, with its sounds (`readTime` in
`speech.js`: 0.6 s and 0.1 s for each letter, about 100 words a minute; `docs/DESIGN.md`, "The voice", has the
sources). Two kinds of line wait only as long as saying them would take (`sayTime`), because nobody has to read
them in that time: a line whose words were handed over with `ctx.hear` (a problem's own line that stands on the
page; the engine sees that by itself), and a line said with `ctx.say(text, {stays: true})` because it stays up
over what follows it ("Count with me." over its count).
Lines that pass cannot be picked to hear them, so the line that teaches must be one that stays: the last
line of a model, the line of a reveal. `ctx.hear(node, lines)` hands over a piece of the page's writing with the recorded lines
that read it (`each(k)` runs as line k starts, `end()` when the reading is over; `hover: false` for writing the
pointer follows while he reads, which then takes a click). Hand over the question, a story problem, a printed
reminder, a label. Never hand over an answer, or anything whose reading is what the sheet scores (a clock).

`ctx.ask` resolves with `{out, tries, rt}`; `out` is `first`, `help`, `fixed`, `shown`, `skip` or `guided`.

The aide's **Skip this problem** works at once, wherever the problem is (a line being said, the look step, a model,
the answers), and covers every response the problem still has. `ctx.say`, `ctx.wait`, `ctx.sayEach` and
`ctx.touchAll` end at once, and every `ctx.ask` of that problem resolves with `{out: 'skip'}` at once and is written
in the record as skipped. A type has nothing to do for it: when `run` returns early after a skip, the engine writes
the scores that are left. A response with nothing that could be picked (no targets, or no right answer left to show)
also resolves with `skip`, so a mistake in a sheet's data cannot hang a sheet. `ctx.touchAll` gives `true` only when
every thing was touched (`false` for click only, an empty list or a skip).

Rules for a type:

- Do not score, reward or say "right" or "wrong". Hand the engine the targets and it does the rest, so every sheet
  behaves the same way.
- Everything said must be in `lines(item)`, and so must every line handed to `ctx.hear`. `node tests/all.mjs` fails
  when the page says a line that is not listed, and when the voice says by itself what is not a problem or a count.
- Give a line a role only when it is the problem or a count. A new kind of spoken line is a change of the voice
  rule: it is the teacher's to decide.
- Sizes in `u` (1u = 1/100 of the stage height on an iPad): `calc(var(--u) * 6)`. Targets at least 9u high.
- Give every class a prefix of its own (`bt-`, `gf-`). These names belong to the engine or to the Fun Friday copy and
  must not be used: `open pick yes no soft rest show live locked tgt fill hop house spot again till paid hint cheer
  name top bottom nav tool stamp done now land fly in dot touchme touched dwelling key`.
- No student names, no network calls, no storage. The engine keeps the scores.

To add a type: write the module and its CSS file, add its name to `NAMES` in `js/types/index.js`, link the CSS in
`index.html`, add a sheet that uses it, run `node tools/voice_lines.mjs` and `tools/check.sh`.
A type that is another type's screen with another question may use that type's classes and have no CSS file of its
own: `schedule-now` (What's Going On Now?) draws What's Next?'s screen with the classes of `schedule-next.css`. Its
content rules go into `tools/check_content.mjs` all the same.

## Sounds and the voice

`audio.js` wraps the approved Fun Friday sounds (`SFX`) and adds new ones built from the same tone makers, so all
sounds are one family. Right answers climb in pitch with the streak; a wrong answer is soft and low, never a buzzer.

The voice rule (the teacher's, 12/02/2026; `docs/DESIGN.md`, "The voice"): by itself the voice reads the problem
once and says the count where the way is shown. Everything else is written only; the problem's own writing and
the line at the bottom can be picked to hear them. The runner decides which lines are said (the roles, above);
`speech.js` only plays them.

Every said line is also written on the coach line. `speech.js` plays a recorded clip when `voice/clips.json` lists
the line (a clip's name is the hash of the spoken words), otherwise the device's own voice reads it, otherwise the
line is only shown and the lesson waits a moment. A clip that is not loaded within 1.5 s is not waited for: the
device's voice reads that line. On an iPad the sounds and the device's voice wake only on a real tap, click or key
press; a hold of the pointer is not one, so the opening page asks for one tap.

Recording the voice (Kokoro, voice `af_bella`, speed 0.9, on the computer that runs the tool, nothing is sent out):

```
node tools/voice_lines.mjs                 # lists every line into voice/lines.json
python tools/voice_build.py --kokoro <model folder> --parakeet <recognizer folder> --prune
```

Each clip is checked by a speech recognizer that writes down what it hears. A clip that does not match is made again
at a nearby speed; a line that never matches gets no clip and is read by the device's voice. `voice/report.json`
says what happened to every line. Only lines with no clip are recorded, so a small change is quick.

## Scores

`store.js` keeps one record per session in the browser's storage on the device (`iw1.sessions`). Nothing is sent
anywhere. A record holds: sheet, date and time, seconds, finished or not, hover or click and the hold time, supports
that were on, the goal, scored responses, first-try right, with help, fixed on the second try, shown, skipped, fast
guesses, slow-down pauses, how often he picked writing to hear it (`tts`, "read aloud used" in the CSV), the missed
problems with what was picked, and every response with its time.

- The supports say what happened, not what a switch says at the end: "problems read aloud" when the voice really
  read a problem to him, "count aloud on" when "Count aloud" really gave him a running count (also when the switch
  was turned off afterwards, and not when it was on but nothing was counted), "sample count heard" when he clicked or
  tapped the grid's sample and a number of its count was said while a scored blank was open (that blank is then
  "with help" when his first pick is right, and "fixed" as always after a wrong first pick; the support is written
  once for the session, not for each blank), "touch first", "voice off", "no sound".
- A wrong first pick is never lost. When "End sheet" comes in the middle of its correction, the response is
  written with what was picked, as not finished (skipped). Whether it was a fast guess is decided when it is made,
  so a fast guess stays in the record too.
- `holds` and `clicks` count every pick he made, the steps of a response in steps too. No page and no export
  shows the two numbers; they decide whether the record says hover, click or both.
- A fast guess is a wrong first pick that came sooner than a careful answer could: sooner than 40 percent of the
  middle time of his right first picks on this sheet (once there are three), and never judged by less than the
  floor. The floor adds up every pick of the response, each by the way it was made: the hold time and 300 ms for a
  hold (the hold time that hold was made with, when the aide changes it in the Menu in the middle of a response),
  650 ms for a click or a tap. On a sheet where a response is one pick that is the floor of one pick, as
  before 12/02; on Pay at Mata Mart it counts the bills too, so a wrong payment is "fast" only when its picks came
  one right after the other (a payment with a pause to count at each bill is over the floor; a short one counted
  very quickly can come under it). The response time runs from the opening of the answers to his first answer (the
  first Pay), across the steps, without the time the Menu was open.
- The home page, the end page and the count of goal sessions use the finished sessions of the student whose name
  is in the Menu (`history` in `store.js`), and never a session made with a test link.

- The day and the time of a session are the device's own (local) day and time, on every page and in the CSV.
  `start` keeps the exact moment.
- "Missed" lists every response whose first pick was wrong. A right answer after Help is not a miss.
- A sheet that was opened and left with no answer picked leaves no record.
- A sheet is finished the moment its last score is written, not after the praise for it. A page closed during
  that praise leaves a finished record.
- Something in the stored list that is not a score record is left out, and a list that cannot be read counts as
  empty. The text as it was found is first set aside under `iw1.sessions.damaged`, so nothing is written over it.
- A session that arrives in a Share-scores link is kept only when its numbers add up (every answer has one
  outcome, no more answers than the sheet scores); the goal percent of such a session is held between 50 and 100.
- Every session's summary is kept for good. The response-by-response list is kept for the newest 40 sessions.
- If the device cannot store the scores (storage full or switched off), the oldest response lists are dropped first.
  If that is not enough, the scores stay in memory for this visit, Share scores and Save CSV still work, and the
  home, end and Scores pages say: "Scores could not be saved on this iPad. Use Share scores now."
- The goal is met when the first-try answers are at least the goal percent of the scored responses, rounded up
  (`metGoal` in `store.js`; every page uses it).

The Scores page draws, per sheet, the first-try percent over time with the goal line, the count of goal sessions in a
row (a common mastery goal is 80% in three sessions in a row) and a table. When the scores hold more than one
student's name, or a name and sessions with no name, each one has its own chart, table and count. A name is one
student however it was typed ("Sam", "sam "): the Scores page and `history` compare names the same way (`nameKey`
in `store.js`), so the goal count is the same on every page. A session made with a test link is shown as "test"
in the table, is no point of the chart and never counts as a goal session; in the CSV its score cell begins
"TEST LINK (not a score):". Two ways out: **Share scores** (a link that
carries the scores after `#`, to open on the teacher's own device) and **Save CSV** (the columns of the teacher's
`SCORES.csv`: date_logged, date_given, student, sheet, part, score, prompts, note, source). A share link that is
opened says on the Scores page how many sessions were added and how many were brought up to date (a session that
is on the device already is replaced only by a copy that has gone further), or that the link could not be read. A link carries the
newest sessions that fit in 7,000 letters of packed data (`LINK_MAX` in `store.js`; about 90 sessions, measured
12/01), and the page says so when older ones are left out. Save CSV always has all of them.

## Settings (the Menu)

Hover and click or click only; hold time; sounds; voice; hold tone; pointer ring; voice by itself (three levels);
count aloud; touch first, then answer; the student's first name. Settings stay on the device (`iw1.settings`). The name is saved
as it is typed.

While the Menu is open the sheet under it holds still (`holdRun` in `runner.js`): no new line is said, no wait ends,
no model step goes on and nothing can be picked, until the Menu closes. A line that the Menu cut off is not said
again. The time under the Menu is left out of the response time and of the session's seconds.

**Voice by itself** (`narration` in the settings): "Problem once, count after a miss" (the default, the teacher's
choice of 12/02), "Problem once, nothing else", "Nothing by itself". At every level each line is written; while a
look step or an answer waits, the writing handed over with `ctx.hear` and the line at the bottom can be picked to
hear them, and lines that pass go by. (The switch "Read problems aloud" of 12/01 is gone; a device that had it off
starts at "Nothing by itself".)

**Count aloud** says the running count as each bill is touched and shows it on the bill. The last count is the
total, so an answer after it is written as "with help" and earns no star.

## The Fun Friday copy

The look, the sounds and the win show come from the approved Fun Friday game and are copied byte for byte
(`css/ff-engine.css`, `js/ff-engine.js`, `css/winfx-astra.css`, `js/winfx-astra.js`). Never edit them here.
`python3 tools/ff_engine.py check` proves the copy is exact. This engine's own styles go in `css/engine.css`.

## Pictures and fonts

They come only from the shared art library (the `classroom-assets` repository). `assets.lock.json` records which
file and version this app holds. From this folder, with the library checked out next to it:

```
python3 ../classroom-assets/tools/assets.py lock --site . --game interactive-worksheets    # after adding or updating a picture
python3 ../classroom-assets/tools/assets.py check --site . --baseline-git origin/gh-pages   # before every publish: must end RESULT: PASS
```

A sheet names its pictures in its data (`"picture": "soap"`); `js/parts/picture.js` shows `assets/pictures/soap.png`.
A picture that is missing hides itself and the page still works.

## Before every publish

```
tools/check.sh          # engine copy, art, content, voice list, no student names, the voice rule, Pay at Mata Mart, What's Going On Now?, and the robot on every sheet
git push origin main && git push origin main:gh-pages      # GitHub Pages serves the gh-pages branch
```

## Testing

```
node tests/robot.mjs --sheet M0121-G --how hover --plan wrong1 --shots out/    # one sheet, with pictures
node tests/all.mjs                    # every sheet, click and hover, plans right / wrong1 / wrong2 / help / mash
node tests/all.mjs --quick            # the short version check.sh runs
node tests/voice.mjs                  # the voice rule: what is said at each level, picking writing to hear it, the record
node tests/pay.mjs                    # Pay at Mata Mart: the bills as steps, Pay as the answer, the record, the fit on seven screens
node tests/pay.mjs --only resting     # only the checks whose name has "resting" in it
node tests/total-type.mjs             # Total the Bills Part A: typing the total on the number pad, right/wrong/shown/help, robots, the fit on five screens
node tests/finish-sentence.mjs        # Where and When?: the answer sentence after the line (starter + four choices, one score), robots, fit
node tests/grid-stop.mjs              # Fill In the Grid: the card between the 5s and the 10s (Stop here / Go on), a score for each part, robots, fit
node tests/together.mjs               # "Do it together": the cue said once right after the directions, no reader's pause before the example
node tests/schedule.mjs               # What's Going On Now?: no cue before the first pick, the cards in time order, the way (the flag, then the hops), the fit on seven screens
node tests/say-sentence.mjs           # What Do You Say at Mata Mart?: the fit on the iPad Pro, the voice, the order slip's two fields (one score), the record, the cards' places
node tests/morning.mjs                # Morning Routine: every screen of both forms on each of their days at six screen sizes, the page rules, one tile
node tests/roster.mjs                 # the class sheet: the list only from after the #, names refused not cut, marks not scored, the count, Fix a mark
node tests/content_rules.mjs          # every content rule of the Morning Routine and of What Do You Say at Mata Mart? finds its break
bash tests/privacy_scan.test.sh       # the privacy step finds a made-up name or word among thousands of files, in a file's path too, and stops on any file it cannot read
node tests/screens.mjs --out out/     # pictures of the home, menu, Scores and end pages
```

The robot plays in a real browser. In test mode the page marks each target as right or wrong, which is how the
robot knows the answers; that mark is never set outside test mode.

Not testable from a desk: hover and sound on a real iPad with a trackpad. A click always works, on any device.

## Privacy

This repository is public. It holds no student names and no student data, and must never hold any: the check greps
for them (tools/privacy_scan.sh: in every file and every file's path; a file it cannot read stops the check). A
student's first name lives on the device and in the part of the link after `#`, which a browser does not send to the
server. Scores stay on the device until the teacher shares or saves them. The classmates' first names of the
Morning Routine's attendance page are kept the same way, in a place of their own on the device, and are in no
score record, scores file or scores link; a name is read aloud only by a voice that runs on the device itself.
