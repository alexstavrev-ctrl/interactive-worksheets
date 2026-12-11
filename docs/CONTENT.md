# Adding a sheet, a packet or a student

Worksheets are data. A new form of an existing kind of sheet needs no code: one file in `content/sheets/`, one line
in a packet file, the voice recorded, the check run.

## A student's link

```
https://alexstavrev-ctrl.github.io/w/#p=2026-11-30-a&n=FirstName
```

- `p` is the packet (a file in `content/packets/`). `n` is the first name shown on the home page.
- The name is saved on the device. What comes after `#` is never sent to the server, and the name is in no file
  here. This repository is public: **never put a student's name, scores or
  any student data in it.**
- On an iPad: open the link in Safari, then Share > Add to Home Screen. The page then opens full screen, and the
  icon keeps the packet and the name. Always open it from that icon: the icon and Safari keep separate scores.
- Another student is another link, with that student's packet and name. Scores are kept per device.

### The class list (Morning Routine, the attendance page)

The attendance page shows the student and up to seven classmates. Their first names are **never** in this
repository. They live on the student's device only, and get there in one of two ways:

- **In the link, after the `#`**, typed once in Safari on that iPad:
  `.../interactive-worksheets/#p=2026-11-30-a&n=FirstName&c=Ana:g,Ben,Kai,Lee,Max,Sam T.,Zoe:g`
  `c` is the seven classmates, with commas between them. `:g` after a name gives that tile the girl portrait (a boy
  is the default). The list is put in A-to-Z order by the app.
- **In the Teacher menu, "My class"**: seven boxes, a Boy / Girl switch beside each. One to seven names.

A name is a first name of up to 10 characters in all; a last initial is allowed and counted (`Sam T.`). A name that
does not fit is refused, never cut, and so are two people with the same name (add a last initial); a link's list
must have all seven. When a link's list is refused no name of it is kept, and the Teacher menu says why.

A list in the query (`?c=`) or in the path is not read: only the part after `#` never reaches a server. Type the
link by hand on the iPad. Do not put it through a QR-code maker, a link shortener, mail or chat: each of those
would hand the names to someone else's server. A link opened again (the Home Screen icon, every morning) does not
put its list back over one changed in the Teacher menu since.

With no class list on the device the attendance page is left out, and the sheet opens on the calendar.

## A packet

`content/packets/<id>.json`: the sheets a student sees on the home page, in order.

```json
{ "id": "2026-11-30-a", "title": "Packet of 11/30", "sheets": ["M0112-F", "M0121-G", "E0063-D"] }
```

Name a packet by its date and a letter (`2026-12-07-a`), never by a student.

## A sheet

`content/sheets/<CODE>-<FORM>.json` (the sheet's library code and form letter):

```json
{
  "id": "M0121-G", "code": "M0121", "form": "G",
  "type": "bills-total",
  "title": "Total the Bills",
  "strand": "Mata Mart Money",
  "directions": "Count the bills. Pick the total.",
  "goalPct": 80,
  "source": { "packet": "2026-11-30", "status": "OFFICIAL", "created": "2026-11-19", "interactive": "2026-12-01" },
  "items": [ ... ]
}
```

- `directions` are read aloud once, at the first problem (they and each problem's own line are "the problem": the
  only words the voice reads by itself, see below). Keep the printed sheet's words; change only the verb that no
  longer fits a screen ("Circle" becomes "Pick"). One sheet differs by the teacher's own decision (Pay at Mata
  Mart, 12/02/2026): on the screen he touches each bill and then picks Pay, and the teacher chose the words:
  "Touch each bill until you reach the price. Then pick Pay."
- `printDirections` and `goalLine` keep the printed sheet's own words (its directions and its goal line) for the
  record. The app never shows or reads them, so they may name what paper asked for ("Circle the total.", "by typing
  one sentence") where the screen asks for a pick.
- `goalPct` is the sheet's goal in percent (usually 80; the teacher sets it). The goal number on screen is that
  percent of the scored responses.
- A problem with `"guided": true` is **Do it together**: the way is shown, it is never scored, and it must be the
  first problem. Keep its frame from the printed sheet; it is not pre-solved.
- `"fixedOrder": true` keeps the answer choices in the printed order (default: a new order every session).
- `"label"` is the problem's name in the teacher's record (`"3"`, `"Grid 2"`).
- `source.created` is the day the printed sheet was created, and `source.interactive` the day this data was made or
  last changed. Both show in the tiny line at the very bottom of the sheet ("Created 2026-11-19 | M0121 G |
  Interactive 2026-12-01"), the teacher's rule for every worksheet. Change `interactive` whenever the file changes.

The interactive sheet must match the official printed sheet: the same problems, numbers, words and pictures.
Only official sheets are turned into data. One sheet was made for the screen and has no printed sheet: What's Going
On Now? (M0147 A, `DESIGN.md`, decision 15), on the teacher's cards of 12/03/2026 ("Mock-up: a "what's on now"
sheet", then "Build it as drawn"). Its problems are its own and follow the rules of its row in the table below; its
`source.created` is the day its data was made, and it has no `source.interactive`. A different way of answering on
the screen is the teacher's decision, made on a drawing first (Pay at Mata Mart: `DESIGN.md`, decision 14);
the problems, numbers, pictures and printed reminders stay the printed sheet's.

### The problem, by sheet type

| Type | One problem |
|---|---|
| `bills-total` Count bills, pick the total | `{"bills":[5,5,5], "choices":[3,15,10], "answer":15}`. A part with `"answer": "type"` (in the sheet's `parts`) has him type the total on a number pad and pick OK in place of the cards (Total the Bills Part A, Alex's card 12/04/2026 "Type on the first part only"); its problems keep their `choices` |
| `bills-pay` Pay a price with $5 bills | `{"thing":"Soap", "price":10, "picture":"soap", "bills":[5,5,5,5,5], "answer":2, "reminder":"Count by 5s. Stop at $10."}` (`answer` = how many bills, from the left, count exactly to the price; the check fails a sheet where they do not) |
| `grid-fill` Fill in a skip-count grid | `{"step":5, "cols":5, "cells":[5,10,null,20,...], "answers":[15,...]}` (`null` = a blank; the sheet's `parts` hold the sample grids). Sheet-level `"stopBetweenParts": true` with a `"short"` name on each part ("Count by 5s"): after the last problem of a part a card shows that part's score and goal with "Stop here" and "Go on: Count by 10s"; each part has its own score and goal in the record (`session.parts`). Alex's card 12/04/2026. |
| `schedule-next` What comes next on a schedule | `{"now":"8:30", "choices":[{"name":"Bus","time":"8:00","picture":"bus"}, ...], "answer":"English", "timeline":["8:00","8:30",...]}` |
| `schedule-now` What is going on now on a schedule | `{"now":"9:00", "choices":[{"name":"English","time":"8:00","picture":"book"}, ...], "answer":"English", "timeline":["7:30","8:00",...]}` (`answer` = the activity that started last before the time now; list the cards in time order and set `"fixedOrder": true`, so they read like a real schedule, earliest to latest (Alex's card 12/04); the time now is never a card's time and falls between two start times, so something starts after it. Four cards, every time on the half hour, and a `timeline` of seven half hours in order that holds the time now and every card's time. The check fails a sheet where any of it is not so) |
| `time-add` Start time plus minutes | `{"start":"11:30", "add":30, "choices":["12:30","12:00","11:00","1:00"], "answer":"12:00", "timeline":[...]}` |
| `calc-story` Story problem with a calculator | Plus (M0146): `{"story":"How much for a hamburger at $5 and a soda at $3?", "keys":["5","+","3","="], "things":[{"name":"hamburger","price":5,"picture":"hamburger"}, ...], "choices":[2,8,15], "answer":8}`. **Times** (M0190, the design of 12/11/2026): `{"story":"How much for 6 sandwiches at $8 each?", "keys":["6","×","8","="], "things":[{"name":"sandwich","plural":"sandwiches","count":6,"price":8,"picture":"sandwich"}], "choices":[84,68,48], "answer":48, "mistakes":{"84":"backwards","68":"together"}}`: one thing, its `count` = the first number, its `price` = the second; the story says "6 sandwiches" and "$8 each"; the card shows one picture, "6 sandwiches" and the tag "$8 each". **Divide** (M0191): `{"story":"How much does each friend get when $42 is shared by 7 friends?", "keys":["4","2","÷","7","="], "things":[{"name":"to share","price":42}, {"name":"friend","plural":"friends","count":7}], "choices":[35,6,7], "answer":6, "mistakes":{"35":"minus","7":"one"}}`: the amount first (`price` = the first number, no `count`), then who shares (`count` = the second number, no `price`, `picture` optional); the story names the amount before "7 friends". A two-digit number is two keys (two caps, set close). One sign on a sheet. The rules (`tools/calc_rules.mjs`, proven by `tests/calc_rules.mjs`): × and ÷ numbers 2 to 99, at most five keys, × answer at most 100, ÷ answer whole; one sentence ending with "?"; three different choices; every wrong choice named in `mistakes`, and the name's value is worked out from the keys: × `plus`, `together` (the numbers run together), `backwards` (the answer's digits turned round), `one` (the second number), `digit` (a digit of the two-digit number left out); ÷ `times`, `minus`, `plus`, `one` (the second number), `whole` (the first number), `backwards`, `digit`. On the sheet: with `fixedOrder` the right card is never in the same place three times running (all problems); over the scored problems nothing repeats (× the thing, the pair, the answer; ÷ the pair, the answer) and no simple rule (the biggest, the smallest, the middle amount, the only one with its number of digits, with `fixedOrder` the 1st, 2nd or 3rd card) is right on more than half. A key twice in a row (11, 88) is allowed by the check; leaving it out is a choice of a form. |
| `find-sentence` Find the sentence that answers | `{"who":"Owen", "sentences":[six sentences], "question":"Where does Owen work?", "wh":"where", "answer":3}` (`answer` = the number of the sentence). The story is never read to him by itself: he reads it, and can have any line read (its speaker button, or a click on its words). Every line of the story is an answer, and an answer is never read aloud by itself (the teacher's rule of 2026-12-02 for every game and worksheet), so there is no setting that reads the story to him. Optional `"finish": {"starter":"Lena runs ___.", "choices":[four], "answer":"at the track"}`: after the right line he finishes the answer sentence from the four choices (one score for the problem; Alex's card 12/04/2026). The choices are never read aloud. |
| `word-bank` Pick a word from the Word Bank (N2Y / Unique vocabulary and sentence frames) | `{"picture":"hpp3-row-p1-1-cricket", "frame":"Javan plays the game ___.", "syms":{"javan":"hpp3-sym-javan"}, "answer":"cricket"}`, optional `"ask":"What is this?"` (shown over the line and read as the problem) and `"cue":"look"`. The sheet holds `parts` (`{label, name, bank: [3 to 5 words], bankShows: "word" or "picture+word"}`), `words` (`{word: {picture}}`), `praise`, `"snappy": true`, and for a Words sheet `study` (`"off"` by default; `"hear"` or `"silent"` with `studyLine`: each part then opens with a Look first item `{"kind":"study", "part":0, "scored":false}`). Every word of the part's bank is a choice on every problem of the part (a used word stays). By default every problem is scored (no Do it together; `--together first` makes the first of each part one): 9 problems, goal 80% (8 of 9). The bank cards are open as soon as the question shows. The problem line is read once by itself; tapping or holding the line reads it again without making a pick. A right pick is instant (the finished sentence shows 0.6 s); a wrong pick grays the page under a film for 1.1 s, then the way: the answer's first letter in the blank and "The word starts with g." (`cue: "look"`: "Look at the picture. Read each word.", for words of one bank that share a first letter). A bank word is never read aloud; a Look first card reads its word only when he taps or holds it (`study: "hear"`). Made by `tools/n2y_to_wordbank.mjs` (below), not by hand. |
| `say-sentence` What do you say at Mata Mart? | A card problem: `{"moment":"price", "practises":"question", "scene":"The customer picks up chips.", "says":"How much are the chips?", "picture":"chips", "thing":"chips", "price":2, "choices":[{"text":"The chips are $2 a bag.","for":"price","thing":"chips","price":2}, ...3], "answer":"The chips are $2 a bag."}` (`moment` arrive, leave, have, price; a card says which moment it is `for` and the facts it states). The form problem (`moment` "order", `thing`, `count`) has no `choices` of its own but a `slip` with exactly two fields, `item` (fact `thing`) then `count` (fact `count`), each with its printed `label`, its record name `what`, three one-word `choices` and an `answer`: two picks, one score. The sheet has `kinds` greeting, question, form (`item.practises`). The scene line and the customer's words are read once; the cards are never read aloud. Content rules 1 to 20 in `tools/check_content.mjs` (the say-sentence block) prove every answer from the data. |
| `morning` Morning routine | Several kinds, by `kind`: `cards` (`choices: [{text, picture?}]`, `answer`), `panel` (the answer is a thing in the picture: a date, a day, a schedule card, a thermometer), `order` (`slot`, `answer` = the high that place takes), `mark` (an attendance mark), and a `cards` problem with `count: "present" | "absent"` (answer and choices are made from his marks). Each has `ask`, `way`, `part`, and `practises` (`routine`, `questions`, `skip-count` or `schedule`). See below. |

**Morning Routine** (`R0001-A`, `R0001-B`; the design of 12/08/2026). One file per form; the home page shows one
tile, the form of the day (`morning.schedules` names a form's days: A has Monday and Friday and, in
`morning.scheduleNone`, Wednesday, which has no schedule page; B has Tuesday and Thursday). `?day=Tue` in the query
plays another day. Every schedule question says its `day`. The first problem of every page is `guided` (Do it
together), and only that one. The attendance page: `morning.attendance` is `{title, roster: "device", me: "{name}"}`
and nothing else; his own row is a guided `mark` (`who: "me"`, `answer: "present"`), the seven classmates are marks
with `scored: false`, `group: "roll"`, `voice: "device"`, `who: 0..6`, no answer, and the question
`Is {who} here today?` word for word. The rules are in `tools/morning_rules.mjs` (run by the content check on the
sheet as it is played on each of its days); `tests/content_rules.mjs` proves that each rule finds its break.
The calendar and the weather of a form are fixed in its file (the week of 12/07/2026): a new week is a new file.

Wrong choices are named mistakes taken from the printed sheet (the number of bills instead of the total, one bill
too few). Do not invent easier or harder ones.

`node tools/check_content.mjs` proves every answer from the problem itself (the bills add up to the total, the
next activity really is next, the activity going on really started last before the time now, the end time is the
start plus the minutes) and fails on any slip. On What's Going On Now? it also counts the simple wrong rules over the
scored problems (what comes next, the time closest to now, the earliest, the latest, the same hour as now, the 2nd or
the 3rd in time order) and fails a sheet where one of them gets more than half of them right, so a form of it needs
at least two scored problems (with one, a place in time order always gets it right).

## Pictures

A sheet names a picture (`"picture": "soap"`); the file is `assets/pictures/soap.png`, a copy from the shared art
library. A new picture goes into the library first (drawn in the approved style, approved by the teacher), then:

```
cp ../classroom-assets/images/pictures/<name>.png assets/pictures/
python3 ../classroom-assets/tools/assets.py lock --site . --game interactive-worksheets
```

A picture no sheet uses must be removed from `assets/pictures/` (the content check says which).

## N2Y packets (word bank sheets)

For a new chapter, use the [template and checklist](../tools/n2y-template/README.md).

The N2Y / Unique chapter packets VOCAB and SENTENCE FRAMES WITH WORD BANK become two sheets of type `word-bank`, a
Words sheet and a Sentences sheet, made by a converter from the print job's own `frames-config.json` (the frames,
the banks, the row drawings, the small symbols; `bank_sym` in VOCAB page 1 order). A new chapter needs no code:

```
node tools/n2y_to_wordbank.mjs --frames <chapter>/frames-config.json --prefix hpp3 --strand "Holiday Pen Pals 3" \
     --unit "Holiday Pen Pals" --chapter 3 --codes N0001,N0002 --form PP3 --created 2026-12-11 --interactive 2026-12-11 \
     --vocab-order "<the words in VOCAB page 2 order>" \
     --pics <row drawings folder> --syms <symbols folder> --vocab <word pictures folder> --packet <packet id>
python3 tools/n2y_pictures.py --list /tmp/n2y-pictures-hpp3.json --out /tmp/hpp3 --tiles <the two icon pictures>
```

- Codes: `N` and a number, one per sheet (Words, then Sentences); the form is a short id of the lesson (`PP3`).
- The converter writes the two sheet files, adds them to the end of the packet, and prints a report: every Words
  item (word, question, frame) for a person to confirm ("This is the ___." fits a noun; give a verb or a describing
  word its own question and frame with `--override words.json`), and every bank whose words share a first letter
  (those items get the "look" cue). It stops, and writes nothing, on a frame with no blank or two, an answer not in
  its bank, a bank of fewer than 3 or more than 5 words, a word of more than two words or 12 letters, a missing
  picture. `--vocab-only words.json` makes a Words sheet from a word list alone. Never write these sheets by hand:
  `tests/word-bank.mjs` checks that the converter gives exactly the committed files.
- `--study`: `off` (the default: no Look first screens), `hear` (Look first cards read their word when he taps or
  holds one), `silent` (shown, never read). `--together`: `none` (the default: every problem is scored) or `first`
  (the first problem of each part is Do it together).
- Pictures are the printed packets' own, never new: the color word pictures and small symbols (N2Y / SymbolStix)
  and the row drawings (Astra image generation, kept black and white as printed). `tools/n2y_pictures.py` makes
  web copies (word pictures at most 640 px, symbols 320 px, row drawings grey 800 px) and the home tile copies.
  They go into the art library first (`assets.py add`, under `images/pictures/n2y/<unit>-ch<n>/`, tiles under
  `images/tiles/`), then into `assets/pictures/` and `assets/tiles/`, then `assets.py lock` (see "Pictures").
  The picture list the converter writes holds the source folders' paths: it is written outside the site.
- Then `node tools/voice_lines.mjs` and `tools/check.sh`.

## The voice

Every line a sheet can say is recorded ahead of time, so the voice is the same on every device:

```
node tools/voice_lines.mjs
python tools/voice_build.py --kokoro <model folder> --parakeet <recognizer folder> --prune
```

A line with no clip still works: the device's own voice reads it.

What the voice says by itself is the teacher's rule for every interactive worksheet (12/02/2026) and does not
depend on a sheet's data: the directions and each problem's own line once, and the count where the way is shown.
Every other line is written only and stays up at a reading pace of about 100 words a minute; while a look step or
an answer waits, the problem's own writing and the line at the bottom can be picked to hear them (`docs/DESIGN.md`,
"The voice"); a line that passes while the way is shown goes by. So write every line short: the directions and
problem lines are what is read to him, and the others are what he reads.

## Then

```
tools/check.sh                                      # must end with ALL CHECKS PASSED
git push origin main && git push origin main:gh-pages
```

Log the new sheet in the student's own records (Progress_Record.md, MATERIALS_LOG.md). Those are private and are
not part of this repository.

## A new kind of activity

When a printed sheet asks for something no type does yet, add a sheet type: `docs/ENGINE.md`, "A sheet type".
