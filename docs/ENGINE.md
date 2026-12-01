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
js/engine/store.js      settings, the student's name, the scores (on the device), CSV and share link
js/engine/ui.js         score strip, stamps, coach line
js/engine/phrases.js    every line the engine itself says
js/engine/words.js      numbers, money and clock times as spoken words
js/engine/screens/      home, result, menu, scores
js/types/index.js       the list of sheet types
js/parts/               bill.js, picture.js, clock.js, timeline.js
content/                sheets and packets
voice/lines.json        every line the app can say        voice/clips.json + voice/clips/   the recorded voice
assets/                 fonts, star, pictures: copies from the shared art library (assets.lock.json)
tools/                  check.sh (run before every publish), voice_lines.mjs, voice_build.py, ff_engine.py
tests/                  robot.mjs (plays one sheet), all.mjs (every sheet, every way), screens.mjs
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
`&marks=1` the robot's answer marks at normal speed with the real voice (what `robot.mjs --real` uses).
`hover`, `dwell` and `marks` hold for this visit only. They are never saved, so a test link cannot change a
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

`arm(el, onPick, {dwellMs, tone, gate, keep})` makes one element pickable and returns a function that takes it back
(`dwellMs` is a number, or a function that gives it while the hold runs).
`pickOne(targets)` waits for one pick among several. `setScope(el)` lets a layer on top (the menu) take the pointer.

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

`count(item)` is how many scores a problem has; with no `count` it is 1. A problem with one score may still ask
several times (`more: true` on every scored response but the last): every response is written in the record, and the
problem gets its one score when its last response is done, by the worst thing that happened in it (skipped or shown,
then fixed, then with help, then first try).

`run` builds the problem with plain DOM, then calls `ctx.ask(spec)` once per response and awaits it:

| `spec` field | Meaning |
|---|---|
| `targets` | `[{el, correct, label}]` the things that can be picked. `label` is written in the teacher's record. |
| `say` | this problem's own line, said before the answers open (`sayAlways: true` to say it even right after the directions) |
| `look` | async function: the look step, usually `ctx.touchAll(nodes, {onTouch})` (hover only; skipped for click) |
| `model` | async function: show the way, said and shown. Used for "Do it together", after a first miss, in practice and by Help |
| `reveal` | async function: after a second miss, show and say the answer |
| `praise` | words for a first-try right answer. Name what was done right ("$15. You counted by 5s.") |
| `onRight` | async function `(target, outcome)`: the type's own effect when the right answer is picked |
| `light` | `true` for many small responses in a row (a grid, calculator keys): quick feedback, no confetti |
| `more` | `true` when the same problem has another scored response after this one |
| `scored` | `false` for a response that never counts |
| `what` | a few words for the record when a problem has several responses ("key 2") |

`ctx` also gives: `stage` (the element to draw in), `item`, `sheet`, `settings`, `practice`, `hover`, `el(tag, cls, html)`,
`order(list, keep, right)` (a new order each session unless the sheet says `fixedOrder`; name the right one, or a test for it, as `right` and it is never in the same place more than twice in a row), `say(text)`, `sayEach(words, fn, gap)`
(counting aloud), `coach(text)` (the written line at the bottom), `snd` (the sounds), `wait(ms)`, `note(key)` (count
something in the score record), `confetti(el)`, `reads` (true when the problems are read aloud right now: Read
problems aloud, the voice and the sounds are all on).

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
- Everything said must be in `lines(item)`. `node tests/all.mjs` fails when the page says a line that is not listed.
- Sizes in `u` (1u = 1/100 of the stage height on an iPad): `calc(var(--u) * 6)`. Targets at least 9u high.
- Give every class a prefix of its own (`bt-`, `gf-`). These names belong to the engine or to the Fun Friday copy and
  must not be used: `open pick yes no soft rest show live locked tgt fill hop house spot again till paid hint cheer
  name top bottom nav tool stamp done now land fly in dot touchme touched dwelling key`.
- No student names, no network calls, no storage. The engine keeps the scores.

To add a type: write the module and its CSS file, add its name to `NAMES` in `js/types/index.js`, link the CSS in
`index.html`, add a sheet that uses it, run `node tools/voice_lines.mjs` and `tools/check.sh`.

## Sounds and the voice

`audio.js` wraps the approved Fun Friday sounds (`SFX`) and adds new ones built from the same tone makers, so all
sounds are one family. Right answers climb in pitch with the streak; a wrong answer is soft and low, never a buzzer.

Every said line is also written on the coach line. `speech.js` plays a recorded clip when `voice/clips.json` lists
the line (a clip's name is the hash of the spoken words), otherwise the device's own voice reads it, otherwise the
line is only shown and the lesson waits a moment. A clip that is not loaded within 1.5 s is not waited for: the
device's voice reads that line. On an iPad the sounds and the device's voice wake only on a real tap, click or key
press; a hold of the pointer is not one, so the opening page asks for one tap.

Recording the voice (Kokoro, voice `af_heart`, speed 0.9, on the computer that runs the tool, nothing is sent out):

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
guesses, slow-down pauses, the missed problems with what was picked, and every response with its time.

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
row (a plan goal is usually 80% in three sessions in a row) and a table. When the scores hold more than one
student's name, each student and sheet has its own chart, table and count. Two ways out: **Share scores** (a link that
carries the scores after `#`, to open on the teacher's own device) and **Save CSV** (the columns of the teacher's
`SCORES.csv`: date_logged, date_given, student, sheet, part, score, prompts, note, source). A share link that is
opened says on the Scores page how many sessions were added, or that the link could not be read. A link carries the
newest sessions that fit in 7,000 letters of packed data (`LINK_MAX` in `store.js`; about 90 sessions, measured
12/01), and the page says so when older ones are left out. Save CSV always has all of them.

## Settings (the Menu)

Hover and click or click only; hold time; sounds; voice; hold tone; pointer ring; count aloud; read problems aloud;
touch first, then answer; the student's first name. Settings stay on the device (`iw1.settings`). The name is saved
as it is typed.

While the Menu is open the sheet under it holds still (`holdRun` in `runner.js`): no new line is said, no wait ends,
no model step goes on and nothing can be picked, until the Menu closes. A line that the Menu cut off is not said
again. The time under the Menu is left out of the response time and of the session's seconds.

**Read problems aloud** off: the sheet's directions and each problem's own line are only shown, for the student to
read himself. Praise, corrections, the model and the count are still spoken.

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
tools/check.sh          # engine copy, art, content, voice list, no student names, and the robot on every sheet
git push origin main && git push origin main:gh-pages      # GitHub Pages serves the gh-pages branch
```

## Testing

```
node tests/robot.mjs --sheet M0121-G --how hover --plan wrong1 --shots out/    # one sheet, with pictures
node tests/all.mjs                    # every sheet, click and hover, plans right / wrong1 / wrong2 / help / mash
node tests/all.mjs --quick            # the short version check.sh runs
node tests/screens.mjs --out out/     # pictures of the home, menu, Scores and end pages
```

The robot plays in a real browser. In test mode the page marks each target as right or wrong, which is how the
robot knows the answers; that mark is never set outside test mode.

Not testable from a desk: hover and sound on a real iPad with a trackpad. A click always works, on any device.

## Privacy

This repository is public. It holds no student names and no student data, and must never hold any: the check greps
for them. A student's first name lives on the device and in the part of the link after `#`, which a browser does
not send to the server. Scores stay on the device until the teacher shares or saves them.
