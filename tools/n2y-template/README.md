# A new N2Y chapter

Work from the chapter's printed VOCAB and SENTENCE FRAMES WITH WORD BANK packets. Copy
[example-config.json](example-config.json) to the chapter's `frames-config.json` and replace the made-up content:
`bank_sym` follows VOCAB page 1, each page holds its printed bank and frames, and each item has one blank,
its answer, row drawing, and small-symbol map. Supply exactly nine target words across banks of five and four.
Separately record the words in VOCAB **page 2** picture order for `--vocab-order`.
Prepare folders of row drawings (`pics`), small symbols (`sym`), and color word pictures (`vocab`);
filenames must match the config (word pictures use the `bank_sym` basenames).

Run from the site root. This exact example command assumes the example was saved in
`/tmp/maple-ch1/frames-config.json` with its picture folders there. For a real chapter, replace the paths,
metadata, unused sheet codes, form, prefix and page-2 word order together. Add `--packet <existing-packet-id>`
to append the sheets to that packet. Defaults are `together none`, `study off`, `snappy: true`, `goalPct: 80`.

```sh
node tools/n2y_to_wordbank.mjs --frames /tmp/maple-ch1/frames-config.json \
  --prefix maple1 --strand "Maple Town 1" --unit "Maple Town" --chapter 1 \
  --codes N0101,N0102 --form MT1 --created 2026-12-11 --interactive 2026-12-11 \
  --together none --study off \
  --vocab-order "train,bridge,market,river,garden,hill,boat,forest,castle" \
  --pics /tmp/maple-ch1/pics --syms /tmp/maple-ch1/sym --vocab /tmp/maple-ch1/vocab \
  --list /tmp/n2y-pictures-maple1.json
python3 tools/n2y_pictures.py --list /tmp/n2y-pictures-maple1.json --out /tmp/maple1
```

Review every reported Words question/frame against the packet; use `--override words.json` for verbs or
other words needing a different sentence. Check shared-first-letter cues. Keep the picture list outside the site.
Put prepared art into the **shared art library first** (`assets.py add`, pictures under
`images/pictures/n2y/maple-town-ch1/`, tiles under `images/tiles/`), then copy it into the site's
`assets/pictures/` and `assets/tiles/` and run `assets.py lock` as described in [CONTENT.md](../../docs/CONTENT.md#pictures).
Use the packet's existing art; the made-up config is a structural example, not a publishable lesson.

After pictures and packet membership are ready, run:

```sh
node tools/voice_lines.mjs
node tools/check_content.mjs
node tests/word-bank.mjs
node tests/robot.mjs --sheet N0101-MT1 --how click --plan right
node tests/robot.mjs --sheet N0102-MT1 --how hover --plan wrong1
tools/check.sh
```

Robot commands need the site served at `http://127.0.0.1:8765` (or pass `--base`). The word-bank suite starts
its own server and checks the committed chapter-3 fixtures; also review the new chapter on iPad sizes for
layout and correct pictures. Confirm nine scored questions, 8/9 goal, immediate answers, one automatic
problem reading, silent answer cards, a roughly 0.6 s right transition and a 1.1 s wrong-pick film.
