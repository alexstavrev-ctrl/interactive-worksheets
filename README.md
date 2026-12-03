# Interactive Worksheets

A small engine for interactive worksheets, built for students who use a pointer with difficulty. An answer is
picked by a click, a tap, or by holding the pointer still on it (no click). Worksheets are data files; kinds of
activity are plug-ins; the scoring and reward rules are the same everywhere.

Live: https://alexstavrev-ctrl.github.io/interactive-worksheets/

- A student's link names the packet and the first name after `#`: `.../#p=2026-11-30-a&n=FirstName`
- Scores are kept on the device. The Scores page (Menu > Scores) charts them, shares them as a link, or saves a CSV.
- The aide's Menu sets hover or click, the hold time, sounds, the voice and the supports.
- The voice reads each problem once and says the count where the way is shown. Everything else is written and
  stays long enough to read; while he is asked, the question and the line at the bottom can be picked to hear them.

**This is a public page: no student names or student data anywhere in it.** A student's first name is kept only on
the device and travels only in the part of the link after `#`.

| Read | For |
|---|---|
| `docs/ENGINE.md` | how it is built, how to add a kind of activity, how to test and publish |
| `docs/CONTENT.md` | how to add a sheet, a packet or a student |
| `docs/DESIGN.md` | the response and reward rules and the research behind them |

Before every publish: `tools/check.sh` must end with `ALL CHECKS PASSED`.

Rules this repository keeps:

- The Fun Friday look, sounds and effects are an exact copy (`css/ff-engine.css`, `js/ff-engine.js`,
  `js/winfx-astra.*`). They are never edited here.
- Pictures and fonts come only from the shared art library (`classroom-assets`), recorded in `assets.lock.json`.
- A new sheet starts from the official printed sheet: the same problems, words and pictures. The one exception,
  made for the screen on the teacher's cards of 12/03/2026, is What's Going On Now? (`docs/CONTENT.md`, "A sheet").
