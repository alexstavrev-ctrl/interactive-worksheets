# The response and reward rules, and why

The teacher's ask (12/01/2026): a visible scoring system that reinforces correct answers and tells the student
plainly when an answer is wrong, so he is driven to answer correctly; and no way to button-mash through a sheet
and still get a "congratulations".

The rules are in one place (`js/engine/runner.js`) and are the same for every sheet type and every student.
The sources below were checked by web search on 12/01/2026. "Verified" means the citation was seen on a publisher,
PubMed Central, ERIC, library or author page. Where the research is thin or is about other learners, that is said.

## What the student sees and hears

| What he does | What happens | Counts as |
|---|---|---|
| Right on the first pick, no help | Gold star flies to the score strip, bells that climb with the streak, confetti, praise that names what he did ("$15. You counted by 5s.") | **First try** (the score) |
| Wrong first pick | Soft low sound (no buzzer), an X, "Not that one. Look again." The wrong box fades. The way is shown once (the count, the hop on the timeline). He picks again. | not a star |
| Right on the second pick | One plain bell, "You fixed it.", a check mark | **Fixed** |
| Wrong again | The answer is shown and said. He must pick it to go on. A quiet "That's it." and a dot | **Shown** |
| Help button, then right | The same model as above, before the pick. One plain bell, "You got it with help.", a check mark | **With help** |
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

The aide can skip a problem from the Menu. It ends at once, wherever it is; every response it still had is written
as **Skipped**, and its stamp is a dot, never a star.

While the aide has the Menu open the sheet holds still, so he misses nothing: no line, no model step, no answers
opening under it. That time is not counted as his.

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
Support: partial. Response-time effort measures and effort warnings come from testing research with older
students (Wise & Kong, 2005, *Applied Measurement in Education 18*, 163-183; Wise, Bhola & Yang, 2006; Kong, Wise &
Bhola, 2007, all verified); warnings raised effort but not scores. Telling the adult is better supported than a
pause (Wise, Kuhfeld & Soland, 2019, verified). In tutoring software, an agent that answered "gaming" with extra
practice on the skipped material reduced gaming and improved learning (Baker et al., 2006, *ITS 2006*, 392-401,
verified). None of this research included students with intellectual disability or hover users.
*So:* the threshold is set against his own careful answers on the same sheet (and never below the hold time), the
pause is short and happens once per run of guesses, the count goes to the teacher, and missed problems return as
practice.

**4. Looking comes first, as an action.**
Support: weak to partial for a waiting time; better for an observing action. A required observing response
removed overselectivity in people with intellectual disability (Dube & McIlvane, 1999, *JABA 32*, 25-33, confirmed
by DOI). Longer wait time gave small gains but also small increases in challenging behavior (Tincani & De Mers,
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
Support: strong for an adjustable dwell time with visible progress and a sound (Majaranta & Räihä, 2002, *ETRA
2002*; Majaranta, Ahola & Špakov, 2009, *CHI 2009*, verified; the participants were adults without disabilities).
Targets are far larger than the WCAG 2.2 minimum (24 px, SC 2.5.8) and enhanced size (44 px, SC 2.5.5). The hold
starts at 1.5 s and the aide can change it.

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
Support: limiting how often the right choice stays in one position is standard practice in discrete-trial
teaching, named for example in Green (2001, *Focus on Autism and Other Developmental Disabilities 16*(2)) and
Grow and LeBlanc (2013, *Behavior Analysis in Practice 6*(1)). NOT verified: on 12/01 these two articles could
not be opened from here (only their entries in another article's reference list were seen), so the exact wording
of their recommendation still has to be read before this is quoted anywhere.

## Known risks to watch

- A run of problems with no star (new, hard material) is where refusal starts. If he misses most first picks on a
  sheet, the sheet is too hard for independent practice: teach it with "Do it together" first, or use an easier
  form. The Scores page shows this as low first-try percent with many "shown".
- Help arrives after an error or on request. Teaching new material with a prompt given at once and then faded
  (time delay) has stronger support for these learners (Browder et al., 2009, *Exceptional Children 75*(3),
  verified) and is not built yet.
- The "Slow down" pause is the one place the app holds him back. Watch whether it helps or irritates.
- Response time is a rough measure for a student whose movement varies. Fast-guess counts are a prompt for the
  teacher to look, not a verdict.
- Pure guessing reaches the goal of a short sheet now and then: 4 of 5 with three choices in about 1 session of
  22, 3 of 3 with four choices in about 1 of 64 (in the 12/01 mash tests: once in 33 sessions of Total the Bills).
  The same holds on paper. The answer is the plan's own rule, three goal sessions in a row (about 1 in 10,000 by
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
