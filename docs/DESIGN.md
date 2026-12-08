# The response and reward rules, and why

The teacher's ask (12/01/2026): a visible scoring system that reinforces correct answers and tells the student
plainly when an answer is wrong, so he is driven to answer correctly; and no way to button-mash through a sheet
and still get a "congratulations".

The rules are in one place (`js/engine/runner.js`) and are the same for every sheet type and every student.
The sources below were checked by web search on 12/01/2026, and again on 12/02/2026 in the review of the app (the
voice, hover speech, and every claim of this page that could be opened). "Verified" means the citation was seen on
a publisher, PubMed Central, ERIC, library, standards or author page. Where the research is thin or is about other
learners, that is said.

## What the student sees and hears

| What he does | What happens | Counts as |
|---|---|---|
| Right on the first pick, no help | Gold star flies to the score strip, bells that climb with the streak, confetti, written praise that names what he did ("$15. You counted by 5s.") | **First try** (the score) |
| Wrong first pick | Soft low sound (no buzzer), an X, "Not that one. Look again." (written). The wrong box fades. The way is shown once (the count, said by the voice; the hop on the timeline). He picks again. | not a star |
| Right on the second pick | One plain bell, "You fixed it." (written), a check mark | **Fixed** |
| Wrong again | The way to the answer is shown, and the answer is written. He must pick it to go on. A quiet "That's it." and a dot | **Shown** |
| Help button, then right | The same model as above, before the pick. One plain bell, "You got it with help.", a check mark. A support that gives the answer before the pick counts the same way (the aide's "Count aloud" on Total the Bills; the sample grid's count on Fill In the Grid, when he clicks or taps it and a number of it is said while a blank is open) | **With help** |
| Three fast wrong first picks in a row | One calm pause: "Slow down. Look first." | counted for the teacher |
| Problems missed on the first try | Come back once at the end as practice (up to four), with the way shown first | never scored |
| End of the sheet | The big show only for the goal (80% first try). Otherwise a calm, honest ending: "Keep practicing. You can try again.", or "That is your best score." when it is one and at least half were right | |

The score strip shows one stamp per problem, the first-try count next to the goal, and the streak. The end page
shows the last sessions as bars with the goal line, so he sees his own progress.

The streak ("3 in a row") counts stars in a row, the same things the star counter counts: problems, or blanks on
the grid sheet. On the calculator sheet a problem typed with five right keys is one. Anything else (help, a miss,
a skip) sets it back to 0.

A problem with several responses and one score (type the keys, then pick the total) is scored once, by the worst
thing that happened in it. One wrong key means the problem is not a first-try problem.

A response in steps is one response with one score (Pay at Mata Mart, decision 14). He touches the bills one by
one from the left. A touch is a step, not an answer: it is never right or wrong, nothing is said, and it uses no
try. Pay is the answer, and it is judged by the bills that are touched at the moment he picks it, so a bill he
touched and put back before Pay costs him nothing. After a wrong Pay the card stays (there is only one), every
bill goes back, the count is shown and said, and he touches the bills and picks Pay again.

The aide can skip a problem from the Menu. It ends at once, wherever it is; every response it still had is written
as **Skipped**, and its stamp is a dot, never a star.

While the aide has the Menu open the sheet holds still, so he misses nothing: no line, no model step, no answers
opening under it. That time is not counted as his.

## The voice

The teacher's rule for every interactive worksheet (12/02/2026): "the problem needs to be read only when clicked
... Or maybe the problem would be read once, and then it could be read again, but only if you click it. Click on
the writing ... whatever you want read", and "more minimal voice and narration". The teacher's choice of level the
same day: **the problem is read once; after a miss the app says the count while it shows the way; everything else
is only written, and he picks any writing to hear it.** As built, he can pick the writing that stays while a look
step or an answer waits: what the sheet hands over (its question, a story, a printed reminder) and the line at the
bottom. A line that passes while the way is shown, and the praise, go by (`docs/ENGINE.md`, "A sheet type").

Every line is written on the page, whatever the voice does. What the voice says by itself is set in the Menu
("Voice by itself"):

| Menu | The voice says by itself |
|---|---|
| Problem once, count after a miss (the default, the teacher's choice) | the sheet's directions once; each problem's own line once; the count wherever the way is shown with a count (after a miss, on Help, in "Do it together", in practice) |
| Problem once, nothing else | the directions and each problem's line once |
| Nothing by itself | nothing |

Never said by itself, at any level: praise, "Not that one. Look again.", "Count with me.", the lines of a model
that has no count ("The time now is 8:30.", "Press 5."), the answer after a second miss ("It is $30."), the line of
the end page, and a problem that comes back in practice (it was read once). They are written at the bottom, with
their sounds.

**A written line waits for its reader.** A line that is not said stays up for 0.6 s and then 0.1 s for each
letter, space and mark, which is about 100 words a minute, and never more than 8 s (`readTime` in
`js/engine/speech.js`): "Yes." 1 s, "Not that one. Look again." 3.1 s. A spoken line took as long as it took to
say; a written one takes longer, so a sheet with the quiet voice runs a little slower than a sheet that is read
aloud. Support: partial. 100 words a minute is the middle of oral reading at the end of grade 2 (Hasbrouck &
Tindal, 2017, *An update to compiled ORF norms*, Technical Report 1702, Behavioral Research and Teaching,
University of Oregon, verified: 50th percentile 50 words correct a minute in fall of grade 2, 84 in winter, 100 in
spring), and it lies between the two caption speeds, 90 and 120 words a minute, at which school students who are
deaf understood more than at 180 ("Effect of caption rate on the comprehension of educational television
programmes by deaf school students", *Deafness & Education International*, 2009, seen through the summary of the
Described and Captioned Media Program). Neither is about a short line on a worksheet screen, so the pace is a
careful default, not a finding. Change it in one place if a student needs longer.

Two kinds of line wait only as long as saying them would take, because nobody has to read them in that time
(`sayTime` in `js/engine/speech.js`: 0.5 s and 0.038 s for each letter, at most 3.2 s, the pace of the voice): a
problem's own line whose words also stand on the page, whenever it is not said (in practice, at the level "Nothing
by itself", with the voice off, "How much?" under the calculator), because he reads it, or picks it to hear it,
while the answers are open; and "Count with me.", which stays up over the count that follows it. The last line of
a model stays too, but it is the line that teaches and it is new to him at that moment, so the answers open only
after a reader's time for it.

**The line that teaches never passes.** A line that leaves by itself is a time limit (W3C, *Understanding WCAG
2.2*, SC 2.2.1 Timing Adjustable, verified: it covers "content that is advancing or updating at a rate beyond the
user's ability to read and/or understand it"), and a time limit is no way to teach. So:

- A model ends on the line that teaches, and that line stays at the bottom while he picks: "Count with me." on
  Total the Bills, "Stop at $10.", "9:00 comes next.", "Hop 30 minutes.", "What comes next?", "Press 5.", "Look at
  the calculator.", "Where tells a place.".
- After a second miss the line that tells the answer stays, with what to do now, until he picks: "It is $30. Pick
  it to go on.", "Here is the answer. Pick it to go on.", and on Pay at Mata Mart "Stop at $15. Pick Pay to go
  on." (there the app has touched the bills up to the price itself and Pay is the one card left, so "it" would
  name nothing).
- While such a line stays it can be picked to hear it (below).

What passes by itself, at the reading pace, and cannot be picked:

- the lines after an answer: the praise ("Yes.", "$30. You counted by 10s."), "Three in a row." (and five, and
  eight), "You fixed it." or "Now you have it.", "You got it with help.", "That's it.", "Good. Now you try the next
  ones.";
- "Not that one. Look again." and "Not yet. Look again.";
- the lines that lead from one part to the next: "Let's do it together first." (said once, right after the directions, as part of the problem; Alex 12/04/2026), "Now you try.", "Let's look at
  this one together." (on Help and in practice), "Let's practice the one you missed." (or "the ones you missed");
- wherever the way is shown ("Do it together", Help, practice) a pointer drawn on the page (js/engine/ghost.js) moves
  to what is counted and rests on the right pick, which blinks while the other picks turn pale; the line at the
  bottom says what to press ("Press 1."). Never on a scored problem (Alex 12/04/2026, after game tutorials);
- the top bar of a sheet has Home (straight back to the page of sheets; the answers so far stay in the record, not
  finished) and Teacher (the old Menu, smaller, with a gear). By hover both need the long hold (Alex 12/04/2026);
- "Slow down. Look first." and "Take your time.";
- the first line of a two-line model, which names what the page already shows: "Start at 11:30.", "The time now
  is 8:30.", and "Count with me." where the count ends on another line ("Stop at $10.");
- "Here is the answer." on the reading sheet for the moment before the answer's row lights (then it stays, with
  "Pick it to go on.", and can be picked).

One place where a line after an answer does not pass: the keys of the calculator sheet. The next key brings no
line of its own, so the line after a key stays at the bottom while the next key is open, as it did before 12/02:
the name of the key he pressed ("6", "plus"), or "You fixed it.", "That's it.", "You got it with help.". Like
every line that stands at the bottom while he is asked, it can be picked to hear it. It names the key that is
done, never the next one.

The sheet's directions are read once, when the sheet opens, and are not on the page after that, so they cannot be
heard a second time. The printed sheet keeps them at the top; a fixed place for them on the screen would change
the approved look, so it is the teacher's to decide.

| Sheet | Read once (the problem) | Said while the way is shown | Written only |
|---|---|---|---|
| Fill In the Grid | the directions; "What number goes here?" once for each grid | the count that leads to the blank ("5, 10"), and after a second miss the answer as its next number | the sample's first showing (lights and tones), "Count with me.", "What comes next?", "It is 15." |
| Total the Bills | the directions; "How much?" | the count of the bills ("5, 10, 15") | "Touch each bill and count.", "Count with me.", "It is $15." |
| Pay at Mata Mart | the directions; from the second problem on "Touch each bill until you reach $15." | the count up to the price, only where the way is shown: never while he touches the bills himself | at the first problem its own line, "Touch each bill until you reach $10."; "Touch the price.", "Count with me.", "Stop at $10.", "Pick Pay to go on." |
| What's Going On Now? | the directions; "What is going on now?" | nothing (the way is the hop on the timeline from the start to "Now", with a tone) | "Touch the clock.", "The time now is 9:00.", "It started at 8:00." |
| What's Next? | the directions; "What comes next?" | nothing (the way is the hop on the timeline, with a tone) | "Touch the clock.", "The time now is 8:30.", "9:00 comes next." |
| When Does It End? | the directions; "Add 30 minutes. Pick the end time." | nothing (the hop on the timeline) | "Touch the start time.", "Start at 11:30.", "Hop 30 minutes." |
| Shopping Story Problems | the directions; the story problem | nothing (the key to press is shown) | "Press 5.", "Look at the calculator.", "How much?", "It is $9." |
| Where and When? | the directions; the question | nothing | "Where tells a place.", "Here is the answer." The story is never read to him by itself: a reading goal has him read it, with the voice there when he asks |

At the first problem of a sheet the directions are the problem, and that problem's own line is not read right
after them: the two say the same ("Count the bills. Pick the total." and "How much?"; "Touch each bill until you
reach the price. Then pick Pay." and "Touch each bill until you reach $10."). The line stands on the page and can be
picked. On the Pay sheet that line names the price, which the directions do not, so there it is also written at
the bottom after the directions, without the voice. A story problem and a reading question are not in the
directions, so they are read after them.

**Picking writing to hear it** (`js/engine/hear.js`). While he is asked to do something (a look step, the
answers), the problem's own writing and the line at the bottom can be picked like an answer: a click, a tap, or
holding the pointer still on the words for the hold time. That is the question on the page, the story problem, a
price tag, a printed reminder, whatever line stands at the bottom, and the line of the end page; and the sample
grid, by a click or a tap only (below).
Picking reads it aloud and does nothing else: it is never an answer and never scored. Two lines that stand
together at the bottom ("It is $30. Pick it to go on.") are read as the two recorded lines they are. On the
reading sheet each line of the story has its speaker button, and a click on the words of a line reads it too; a
speaker button reads its line once for one visit of the pointer, so a pointer that rests on it does not read the
line over and over. Every use is counted in the score record ("read aloud used"), so the teacher sees how often
he asked.

**Writing that gives the way when it is read.** The sample grid of Fill In the Grid is the whole count, and the
blank he is working on is one of its numbers. He may pick the sample to hear it, but the voice then says the skip
count for him, the missing number in it. Two things follow.
*Only a click or a tap reads it, never a resting pointer.* The directions tell him to look at the sample and say
each number, so his pointer rests on it; a hold there must not have the app say the count unasked (the teacher's
words: read again "only if you click it"). The sample is the one piece of writing with no way to hear it by a
hold. (The words of a line of the reading sheet's story are not read by a hold either, because there a hold picks
the line as his answer; a hold on that line's speaker button reads it.)
*A blank that is open when a number of the count is said counts as "with help"*, like an answer after the Help
button or with "Count aloud": a plain bell and "You got it with help.", never a star, and the record names the
support ("sample count heard"). A reading he stops during "Count by 5s.", before any number, has given nothing
away: that blank is still his own first try (the use of the voice is counted like every other). It holds for that
one blank; the next blank is his own again. After a wrong first pick the blank is "fixed" as always. In "Do it
together" and in practice nothing is scored, so nothing is written. A sheet type marks such writing when it hands
it over (`ctx.hear(node, lines, {help: 'sample count heard', helpFrom: 1, hover: false})`); the engine does the
rest.

What cannot be picked to hear it: an answer, a clock, a key and the calculator's "Type this" box; the top strip,
Home and the Menu; a line that passes by itself; and the directions after their one reading (above).
A pick on an answer or a key is his answer, so the same pick cannot also mean "read this to me". On the two time
sheets and the calculator, reading the answer, the clock or the keys is also what the sheet scores. On the grid's
number cards and the bills' totals it is not: there the count is scored, not reading the numeral. Whether those
should be read to him in some other way is the teacher's decision and is still open.

What keeps this safe for a pointer that is hard to steer:

- It takes the full hold with the pointer in one place. Passing over a line reads nothing. A pointer that moves
  along the words while he reads them himself reads nothing (it has to stay within 32 px, STILL in `access.js`).
- Nothing sounds while the hold fills. A thin dashed frame shows the hold, thinner and lighter than an answer's
  dark frame, and a solid thin frame stays for as long as the voice reads. At rest the writing looks as before.
- One thing is read at a time. A new line, a picked answer or the Menu stops a reading at once, and picking the
  writing again stops it too (a long count can be cut short).
- A line that was read is not read again while the pointer rests on it, and a line that came up under the resting
  pointer is not read: the pointer has to leave and come back.
- Plain writing is as wide as its words, so the empty space beside a line reads nothing.
- With the voice or the sounds off in the Menu nothing can be picked to hear: the writing is plain writing.

## Why button-mashing does not pay

- Only the first pick can earn a star. Picking until something works earns none.
- A wrong pick costs time (the model, the second pick), and every missed problem comes back as practice.
  Guessing makes a sheet longer; careful work makes it shorter.
- After a second miss the answer is shown and he still has to pick it. The last thing done on every problem is
  the right answer, done by him.
- The celebration is tied to the first-try count. Finishing alone earns a calm ending.
- With hover, a pick takes a deliberate hold. When new answers appear the pointer must move first, so resting the
  pointer in one place picks nothing. The card that appeared under the resting pointer needs a longer hold (1.6
  times) until the pointer has left it once.
- Fast wrong picks are counted and written in the score record, measured against his own careful answers.
- A place cannot pay by habit. The right answer is never in the same place more than twice in a row (decision 11).
- On Pay at Mata Mart, Pay cannot be picked before a bill is touched and looks the same at every number of
  bills, so picking Pay over and over shows nothing about where to stop. One bill and Pay as fast as the page
  allows is counted as a fast guess: there the floor adds up every pick of the response (decision 14).

## Each decision and its support

**1. Only the first pick is scored, and the best reward goes to an independent right answer.**
Support: partial. Differential reinforcement of unprompted answers sped up learning in small studies with young
children in one-to-one teaching (Karsten & Carr, 2009, *JABA 42*, 327-334; Touchette & Howard, 1984, *JABA 17*,
175-188; Olenick & Pear, 1980, *JABA 13*, 77-89, all verified or confirmed by DOI; review: Vladescu & Kodak, 2010,
*JABA 43*, 351-355, verified). Those studies reduce the reward for prompted answers; they do not remove it, and
the review warns that removing it too early can extinguish correct prompted answers.
*So:* a fixed or shown answer still gets a small, clear acknowledgment (a bell, "You fixed it.", "That's it.").

**2. After a miss: show the way, try again; then show the answer and have him pick it.**
Support: strong for immediate correction with an active response, in students with developmental disabilities
(Barbetta, Heron & Heward, 1993, *JABA 26*, 111-119, verified; Barbetta et al., 1994, *JABA 27*, 177-178, verified).
One newer study found that modelling alone can work as well and that the best procedure varies by learner
(McGhan & Lerman, 2013, *JABA 46*, 626-639).

**3. Fast guessing is detected from response time, answered with one calm pause, and reported to the teacher.**
Support: partial. Response-time effort measures and effort warnings come from testing research with university
freshmen (Wise & Kong, 2005, *Applied Measurement in Education 18*, 163-183; Wise, Bhola & Yang, 2006; Kong, Wise &
Bhola, 2007, all verified); warnings raised effort but not scores. Telling the adult is better supported than a
pause (Wise, Kuhfeld & Soland, 2019, verified). In tutoring software, an agent that answered "gaming" with extra
practice on the skipped material reduced gaming and improved learning (Baker et al., 2006, *ITS 2006*, 392-401,
verified). None of this research included students with intellectual disability or hover users.
*So:* the threshold is set against his own careful answers on the same sheet (and never below the hold time), the
pause is short and happens once per run of guesses, the count goes to the teacher, and missed problems return as
practice.

**4. Looking comes first, as an action.**
Support: weak to partial for a waiting time; better for an observing action. A required observing response
reduced overselectivity in three adults with intellectual disability for as long as it was required; accuracy fell
part of the way back when it was removed (Dube & McIlvane, 1999, *JABA 32*, 25-33, confirmed by DOI on 12/01; on
12/02 seen only through a secondary summary). A review of prompt fading also names "using an observing response"
(Cengher, Kim & Fienup, 2020, *Journal of Developmental and Physical Disabilities 32*(4), 553-574, abstract
verified). The app keeps the observing action on every problem. Longer wait time gave small gains but also small increases in challenging behavior (Tincani & De Mers,
2016, *Behavior Modification 40*(6), verified).
*So:* the look step is something he does (touch each bill, touch the clock), with a sound for each touch. The
wait before answers open is short, and click-only students are not asked for extra clicks.

**5. No time penalty.**
A delay after errors was planned at first and dropped: a help delay cut help requests without improving learning
(Murray & VanLehn, 2005, *AIED 2005*, verified), and no study was found that tests a time penalty with these
learners. The model after a miss stays because watching it is instruction.

**6. Immediate, specific feedback; praise names the work.**
Support: strong (Hattie & Timperley, 2007, *Review of Educational Research 77*, 81-112; Shute, 2008, *RER 78*,
153-189; both verified). Feedback about the task and the process works; praise aimed at the person is the weakest
kind. Behavior-specific praise is rated "potentially evidence-based" and its studies are about classroom behavior
(Royer et al., 2019, *Remedial and Special Education 40*, 112-128, verified).

**7. A visible goal and his own progress.**
Support: partial. Goals work better with feedback (Locke & Latham, 2002, *American Psychologist 57*, 705-717,
verified); on new material a hard performance goal can hurt. Self-referenced feedback fits Shute's advice.
*So:* the bars compare him only with himself, and a personal best under the goal is told to him plainly ("That
is your best score.") with the calm ending, and only when at least half were right on the first try. It gets no
party: a score that only beat a lower one can come from guessing (1 of 5 after 0 of 5), and the party has to
mean the goal.

**8. The celebration is for the goal, not for finishing.**
Support: partial. Contingent reward is well established (token economies: Soares et al., 2016, *School Psychology
Review 45*, 379-399, verified; weaker for academic than for behavior goals). No study of an 80% gate was found.

**9. Hover picking with an adjustable hold.**
Support: partial. An adjustable dwell time with a visible sign of its progress comes from gaze typing with adults
without disabilities (Majaranta & Räihä, 2002, *ETRA 2002*; Majaranta, Ahola & Špakov, 2009, *CHI 2009*, verified:
the hold began at 1 s and practiced users went far shorter; "a long dwell time is good for preventing false
selections"; the sound there was a click at the selection). Adults with athetoid cerebral palsy selected 96 px
targets with a 2 s hold at 96 to 100 percent success (Ding et al., 2015, *Assistive Technology 27*(1), 52-58,
verified). Pointing with a foot is slower and less exact than with a hand, and its authors ask for large targets
with space between them (Velloso et al., 2015, *INTERACT 2015*; Minakata et al., 2019, *ETRA 2019*, both
verified). No study of a toe on a trackpad, or of hold times for students with intellectual disability, was
found: 1.5 s and the choices 1, 1.5, 2 and 3 s are a judgment, to be tuned from his sessions.
Targets are far larger than the WCAG 2.2 minimum (24 px, SC 2.5.8) and enhanced size (44 px, SC 2.5.5; both as
checked on 12/01). The hold starts at 1.5 s and the aide can change it.

**10. A look for a high school student.**
A long-standing professional standard, not a tested intervention (Brown et al., 1979, *Journal of Special
Education 13*, 81-90, verified): no baby talk, no cartoon mascots, real money and real schedules.

**11. Where the right answer sits.**
The choice cards get a new order in every session, and the right answer is never in the same place more than
twice in a row. (Sheets that keep the printed order, `fixedOrder`, and sheets where the place is the content, a
line of a story or a bill in a row, are not reordered.) Measured here on 12/01: the shuffle is fair (the right
card lands in each of three places 33.4, 33.3 and 33.3 percent of the time over 3,000 sessions), but a fair
shuffle alone puts the right answer in the same place 5 or more times in a row in about 1 of 3 sessions of the
56-blank grid sheet. A student who stays on one place would then earn several stars running for the place, not
for the counting. With the rule, staying on the place that was just right pays less than chance (about 1 in 4
with three cards), and no place-based habit pays more than about 3 in 8, far below the goal.
Support: partial for rotating the place of the right choice so that no place is favored. Verified on 12/02 on
the authors' own slides: "Important to proportionally rotate ... the position of the correct item" and "placing
the correct item in a particular position most often may result in a side bias" (Grow, about 2014, CIRCA
presentation; LeBlanc, 2015, ABAI Autism Conference workshop, which cites Green, 2001, for "random variation in
placement of comparison stimuli"). The limit "never more than twice in a row" is this app's own design choice: no
source gives that number. Still NOT verified: the position recommendation in Grow and LeBlanc (2013, *Behavior
Analysis in Practice 6*(1), 56-75; the citation itself was seen on the publisher's page) and Green (2001, *Focus on
Autism and Other Developmental Disabilities 16*(2)); neither article could be opened, so neither is to be quoted.

**12. The voice says little by itself: the problem once, and the count of the way.**
Support: partial; no study with students with intellectual disability was found for any part of it.
Reading a short problem aloud once with the same words on the screen: spoken plus written text beat spoken text
alone, most for learners with little prior knowledge and for material with no pictures (Adesope & Nesbit, 2012,
*Journal of Educational Psychology 104*(1), 250-263, abstract verified; 57 studies, mostly college students), and
it helps "if the written information is short", with the learner in control of the pace (Trypke, Stebner & Wirth,
2023, *Frontiers in Psychology 14*, 1148035, verified). The same review reports harm from narration with identical
text at a pace the system sets, so a long passage (the story of the reading sheet) is not read out by itself and
nothing is read twice.
The spoken count while the way is shown after a miss: a model followed by the student's own response is the
best-supported correction (Barbetta, Heron & Heward, 1993, decision 2: sight words, six students; in mathematics
for students with moderate and severe disabilities, error correction and model-lead-test are common parts of
effective instruction, Bowman et al., 2019, *Focus on Autism and Other Developmental Disabilities 34*(4), 195-204,
verified). No study of a spoken count for money or skip counting was found.
No spoken praise and no spoken prompts before he answers: an inference, not a tested result. Feedback about the
task works and praise is its weakest kind (decision 6); for dwell selection the advised confirmation is a short
sound that is not speech, with something to see (Majaranta et al., 2006, *Universal Access in the Information
Society*, verified; adults without disabilities); a prompt that comes before every response can leave correct
answers that are "only emitted when the controlling prompt is presented" (Cividini-Motta & Ahearn, 2013, as quoted
in Gorgan, 2017, a master's thesis: secondary only); and sound "distracts some people" (W3C, Understanding SC
1.4.2, verified).
*So:* sounds and written words carry the feedback; the voice keeps the two jobs that teach (the problem, the
count), and the aide can turn those down in the Menu.

**13. The problem's writing and the line at the bottom can be picked to hear them.**
Support: partial. Text-to-speech and read-aloud tools helped reading comprehension of students with reading
disabilities by a small to moderate amount (Wood et al., 2018, *Journal of Learning Disabilities 51*(1), 73-84,
verified: d = .35, .24 after correction for publication bias); the read-aloud accommodation helped students with
disabilities more in reading (0.56 SD) than in mathematics (0.13 SD) (Buzick & Stone, 2014, *Educational
Measurement: Issues and Practice 33*(3), 17-30, seen through the ASHA evidence map). Neither tested speech that
the learner asks for against speech that plays by itself, and neither is about intellectual disability.
For speech by resting a pointer no study was found; the safeguards follow guidance: content that appears on hover
may be something "the user may not have intended to trigger", a concern named for users "with low pointer
accuracy" (W3C, Understanding SC 1.4.13, by analogy: speech is not visible content); audio that plays for more
than 3 seconds needs a way to stop it (SC 1.4.2); a pointer action needs a way to abort it (SC 2.5.2); Apple's own
"Speak items under the pointer" on a Mac waits a set time before it speaks (Apple, Mac User Guide, verified);
people with motor impairments "often pass over or slip out of their target" (Wobbrock & Gajos, 2008, *ACM
Transactions on Accessible Computing 1*(1), verified), and a longer hold on unlikely targets prevents accidental
picks (Mott et al., 2017, *CHI 2017*, verified).
*So:* the full hold with a still pointer, a visible frame, one reading at a time, no repeat while the pointer
rests, a second pick stops it, and every use is counted for the teacher. What cannot be picked is named plainly
("The voice", above), and a line that cannot be picked either stays until he answers or waits at a reading pace.

**14. Pay at Mata Mart: he touches each bill in turn and counts by himself; nothing counts for him before his
answer.**
The form of the answer is not from research. It is what the sheet is to practise (touching each bill in turn
while skip counting) and the teacher's decisions of 12/02/2026: he touches each bill from the left, then
picks Pay; no total is typed on this sheet, where the price is the total he counts up to (totals stay on Total
the Bills); the directions are the shortest of three wordings, "Touch each bill until you reach the price. Then
pick Pay." Before 12/02 he picked one bill, the bill where the count reaches the price, as the printed sheet has
him circle it; that asked for one pick and never for a touch on each bill.
Support: indirect. No study of this interaction was found (read on 12/02, abstracts unless said). Touching or
pointing at each object while counting goes with accurate counting in young children (one-to-one correspondence
of gesture and count word; the abstract of a study of 85 children aged 2 to 4, PubMed 10552922). Students with
moderate intellectual disability used one-to-one correspondence and the stable order of the count words when
they counted (Bashash, Outhred & Bochner, 2003, *International Journal of Disability, Development and Education
50*(3), 325-345). Counting on and "one more than" were taught for purchases to students with moderate
intellectual disability and carried over to the community (Test et al., 1993, *Education and Training in Mental
Retardation 28*(3), 232-241; Cihak & Grim, 2008, as listed in Bowman et al., 2019, decision 12: not opened). None
of them used a row of bills on a screen, a pointer, or learners who use a pointer with difficulty. Plausible, not
proven for this sheet.
*So:*
- No count is shown or said while he touches, no bill asks to be touched next, and Pay looks the same at every
  number of bills. A count at each touch would do the skip counting for him, a cue on the next
  bill would lead him past the price, and a Pay that changed at the right count would give the answer away (a
  prompt that comes before every response: decision 12). For the same reason the aide's "Count aloud" does
  nothing on this sheet. The count comes where the way is shown: in "Do it together", after a wrong Pay, on
  Help, in practice.
- Only the next bill from the left can be touched. The count runs along the row, and the touched bills are
  always the first ones, so what he paid with is one number the record can name ("Pay with 2 bills ($10)").
- A touch takes the full hold, like an answer, because it changes his answer (a long hold prevents picks that
  were not meant: decision 9). A slip can be undone: the bill he touched last goes back with a second hold, and
  a click puts it back at once. That a slip must be undoable is taken by analogy from the rule that a pointer
  action needs a way to abort it (W3C, SC 2.5.2; that rule is about a press, not about a hold).
- A pointer that only rests on a bill never changes it twice: the bill that was just touched, and the bill
  that was just put back, answer a hold again only after the pointer has left them. Without it a toe that stays
  where it is would put the bill back, or touch it again behind his back, and the next Pay would be wrong.
  To have left a bill is to have been farther from it than a near miss (14 px) for longer than a slip (0.22 s).
  The gap between two bills is narrower than two near misses, so a pointer that rests at a bill's edge and
  drifts into the gap, or jerks across it and straight back, is nearer to the next bill for a moment and has
  still not left its own.
- After a second miss the app counts again and touches the bills up to the price itself; Pay is then the one
  thing left to pick, under the same rule as every card that comes up under a resting pointer (nothing before a
  move of 9 px, then 1.6 times the hold).
- The fast-guess floor adds up every pick of the response: the hold time and 0.3 s for each hold (the hold time
  that hold was made with), 0.65 s for each click or tap. A wrong payment is "fast" only when its picks came one right after the other, with less
  than that for each: one bill and Pay at once, or bills run through without a stop. A payment with a pause to
  count at each bill takes longer; a short one counted very quickly can still come under the floor. On every
  other sheet a response is one pick, and the floor is what it was.
What it costs him: 24 full holds on a first-try sheet where there were 5 (19 bills and 5 times Pay), 3 in "Do it
together" where there was 1; a missed problem costs about twice its holds, and a bill put back costs two.

**15. What's Going On Now?: he reads the time now and picks the activity that is going on, on the What's Next?
screen.**
The sheet is the teacher's decision of 12/03/2026. Asked how the packet should practise picking the activity that
happens at a given time (no sheet did: What's Next? asks for the one that comes next), the teacher chose a drawing of
a "what's on now" sheet ("the clock shows a time between two start times and he picks the activity going on then"),
then "Build it as drawn": its own problems, right before What's Next?, which stays as it is. Why between: a clock
that shows a card's own time asks only to match two times, not to read the schedule; the teacher chose the harder
form.
Support: indirect. Visual activity schedules are an evidence-based practice for adolescents and adults with
intellectual disability (a review of 14 studies since 2005, for daily living, navigation, vocational, recreation and
academic skills, with more independence and more time on task: Spriggs, Mims, van Dijk & Knight, 2016, *The Journal
of Special Education 51*(1), 14-26; abstract read 12/03/2026). A handheld schedule that prompted each task in time
made 12 people with intellectual disability more independent at work and daily living tasks than a written schedule
(Davies, Stock & Wehmeyer, 2002, *Mental Retardation 40*(5), 358-365; abstract read 12/03/2026). Neither taught
reading a clock against a schedule to find the activity in progress, and no study of that task was found. Plausible,
not proven for this sheet.
*So:*
- The screen is What's Next?'s: the "Time now" clock, four cards with a picture, a name and a start time, the
  timeline with "Now". Only the question changes, so there is nothing new to find on the page.
- The time now is never a card's time and always falls between two start times, so he finds the activity that
  started last before now; a clock that matched a card would ask only for a match.
- Every problem has the activity that comes next among its cards (the habit of What's Next?, which comes right
  after this sheet), and over the three scored problems the answer is the first, the second and the third card in
  time order once each. No simple wrong rule (what comes next, the earliest, the latest, the time closest to now, the
  same hour as now, one place in time order) gets more than one of the three right, and `tools/check_content.mjs`
  counts them for every form of the sheet. (The design check of 12/03 found "the closest time, the earlier of two as
  close" got two right; the lunch of problem 3 moved from 12:00 to 11:30, and now no rule gets more than one.)
- The way that is shown (in "Do it together", after a miss, on Help, in practice): the time now is written ("The
  time now is 9:00."), the "Started" flag goes up at the start time, the hops run from it to "Now" (as on What's
  Next?, they leave from a time that has its flag), and the start time stays written ("It started at 8:00."), never
  the name: he still finds the card himself. The way does not single out the right card (the approved drawing
  shows the flag and the hops only): while it is shown the cards wait, dimmed and not pickable, and a card
  already missed keeps its X.
- The voice reads the directions and "What is going on now?" only; every other line is written (decision 12, and
  the teacher's rule that an answer is never read aloud by itself). No card and no clock can be picked to hear it.
  As on every sheet, a line that stays at the bottom while he picks ("It started at 8:00.", the answer after a
  second miss) can be picked to hear it; "The time now is 9:00." passes while the way is shown, and the time stays
  on the clock.
- Not built (the teacher's to decide, on a drawing first): the other cards fading while the way is shown, and a
  line such as "The next activity has not started." in the way. The approved drawing has neither.
What it costs him: one pick for each of 4 problems on a first-try sheet ("Do it together" and 3 scored), and, by
hover with "Touch first, then answer" on (the default), a touch of the clock before each of the 3 scored problems,
as on What's Next?. The packet `2026-11-30-a` has eight sheets instead of seven.

### The Morning Routine's attendance page (the design of 12/08/2026)

- **A mark is not a problem.** Nobody but the student can know who is in the room, so a classmate's mark has no
  right answer anywhere: both answers are taken, with no check, no X, no star, no stamp and no line in the record.
  Present and Absent look the same (the same frame, a sign and a word). The page's scored problem is the count of
  his own marks, asked only when every person has a mark.
- **No sign-in.** No card asks for his name. His name shows on his own tile only.
- **"Do it together" opens every page**, not only the sheet: its first card, and only that one. On the attendance
  page it is his own row (he is here: the pointer shows Present; the other answer is not taken and is not an X).
- **The names never leave the device.** They come from the link after the `#` or from the Teacher menu, are kept
  apart from the scores, and are never cut. Each classmate's question is read once by a voice that runs on the
  device itself; what he marked is never read aloud; no recorded line has a name in it.
- **He cannot undo a mark himself** (a mark that stayed pickable could be picked by a pointer resting on it). An
  adult can, in the Teacher menu ("Fix a mark", a tap or a click only). A count that is open is then made again;
  a count that was answered keeps its score.
- **The marks are kept only as long as the page lasts**, in the tab, by place on the list. A reload does not lose
  them and nobody is asked twice; when the count is answered they are dropped. The same day the page is then not
  asked again, unless the Teacher menu says "Start fresh".
- **The "in a row" pill** counts the scored problems of the page he is on, and shows only after a right pick.

## Known risks to watch

- A run of problems with no star (new, hard material) is where a student may start to refuse. If he misses most
  first picks on a sheet, the sheet is too hard for independent practice: teach it with "Do it together" first, or
  use an easier form. The Scores page shows this as low first-try percent with many "shown".
- Help arrives after an error or on request. Teaching new material with a prompt given at once and then faded
  (time delay) has stronger support for these learners and is not built yet. The review cited for it on 12/01
  (Browder et al., 2009, *Exceptional Children 75*(3), 343-364) is about literacy (sight words); for mathematics
  the project's source is Browder et al. (2008, *Exceptional Children 74*(4), 407-432: systematic instruction,
  most studies on counting, calculation and money; on the project's source list, not opened again on 12/02).
- "80 percent in three sessions in a row" is the mastery rule practitioners report most often, but higher
  criteria (90, 100 percent) gave better maintenance, and 80 percent three times "may not be sufficient for
  reliably producing maintained responding" (Richling, 2017, doctoral dissertation, verified; Fuller & Fienup,
  2018, *Behavior Analysis in Practice 11*(1), 1-8; McDougale et al., 2020, *Behavior Analysis in Practice 13*,
  402-410, abstracts verified). The goal is the teacher's to set; a check of the same sheet a week or two after
  the goal was met would show whether the skill holds.
- An iPad has its own hover picking: Settings > Accessibility > Touch > AssistiveTouch > Dwell Control ("iPad
  performs a selected action when you hold the cursor still", Apple, iPad User Guide, verified 12/02), with Hot
  Corners that act when the pointer rests in a corner of the screen. If Dwell Control is on, the iPad taps after
  its own timer and the app holds with its timer too: whichever is shorter picks, and the app records a click.
  Use one of the two, never both (the app's hover off in the Menu, or Dwell Control off), and keep Hot Corners
  off. Not tested on an iPad yet.
- Picking writing to hear it by a hold has no study behind it (decision 13). A toe that rests on a line for the
  whole hold will hear it, also when he did not mean to. Hearing costs nothing in the score, and the score record
  says how often it happened ("read aloud used 3 times" in the note of the CSV file); the hold for it is the same
  as for an answer.
- What's Going On Now? comes right before What's Next?, which asks the other question on the same screen (decision
  15). Picking what comes next on the first sheet, or what is going on on the second, is the mix-up to watch for: the
  record names the card he picked.
- Pay at Mata Mart asks for many more holds than any other sheet (decision 14), and many holds in a row are tiring
  work. Watch for tiring; "End sheet" in the aide's Menu keeps the problems he has done. Also to watch there:
  whether he finds the way to put a bill back; whether he holds a bill out of turn after a miss, when the first
  bills stand lifted with their counts and only the next bill from the left answers; that a bill there needs the
  full hold, not the short touch of Total the Bills, although the tick looks the same; and whether he still counts
  on the problems with no printed reminder, where no writing says "count" before his answer (the directions he
  hears are the shortest ones). None of it was tried on a real iPad with a trackpad before it was published.
- The app's own history (the last score on the home page, "your best score", goal sessions in a row) is kept by
  the first name in the Menu. If the name is changed, sessions under the old name stay on the Scores page but no
  longer count there.
- The "Slow down" pause is the one place the app holds him back. Watch whether it helps or irritates.
- Response time is a rough measure for a student whose movement varies. Fast-guess counts are a prompt for the
  teacher to look, not a verdict.
- Pure guessing reaches the goal of a short sheet now and then: 4 of 5 with three choices in about 1 session of
  22, 3 of 3 with four choices in about 1 of 64 (in the 12/01 mash tests: once in 33 sessions of Total the Bills).
  The same holds on paper. The answer is the mastery rule, three goal sessions in a row (about 1 in 10,000 by
  guessing), which the home page and the Scores page count.
- With hover the "Slow down" pause rarely fires on a short sheet: a hold takes the hold time, and "fast" is
  measured against his own careful answers, which need three right first picks in the same sheet. In the 12/01
  mash tests it fired in 10 of 20 click sessions and in 0 of 13 hover sessions. Tune it from his real response
  times (every response keeps its time in the record, `asks`).
- A card that appeared under a resting pointer is picked after 1.6 times the hold once the pointer has drifted
  9 px or more. A toe with a wide tremor could pick it without meaning to. Watch the first sessions; the two
  numbers are GATE and UNDER in `js/engine/access.js`.
- A click on the Menu button opens the Menu at once. A student who clicks at random can end a sheet or change a
  setting there (the score record stays right). The Menu button could be made to need a long press.
- The scores live in the browser's own storage on the student's device. Safari may erase what a page saved after
  seven days of Safari use without a visit to that page (WebKit, "Full Third-Party Cookie Blocking and More",
  24 March 2020, verified 12/01; not tested on a real iPad). The same post says a page opened from its Home Screen
  icon keeps its own count of days and is not expected to lose its data. So the teacher's guide has the student
  open the icon, the app asks the browser to keep its storage at the first real tap
  (`navigator.storage.persist()` in `main.js`), and the teacher is asked to use Share scores every week and before
  school breaks. One link carries about the newest 90 sessions; Save CSV always has all of them. A private place
  for the scores, chosen by the teacher, would end this risk.
