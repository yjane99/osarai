<h1>
  <a href="https://osarai.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/header-dark.png">
      <img src="docs/header-light.png" width="400" alt="Osarai お復習い: a little Japanese, every day. Open the app. No in-app purchases.">
    </picture>
  </a>
</h1>

*Osarai* (おさらい) means going back over what you have learned.

Local-first Japanese spaced repetition PWA. Study kana, kanji, and vocabulary in the browser, then add it to your Home Screen on iPhone or Android.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/1-home.png" width="240" alt="Home page with today’s reviews and the smart quiz"></td>
    <td align="center"><img src="docs/screenshots/2-quiz.png" width="240" alt="One-tap quiz explaining a missed answer"></td>
    <td align="center"><img src="docs/screenshots/3-library.png" width="240" alt="Hiragana table, coloured by how well each one is known"></td>
    <td align="center"><img src="docs/screenshots/4-reading.png" width="240" alt="The word 映画 with furigana and an example sentence"></td>
    <td align="center"><img src="docs/screenshots/5-stats.png" width="240" alt="Scores, study time and mastery"></td>
    <td align="center"><img src="docs/screenshots/6-offline.png" width="240" alt="Launch screen with the crow sitting on the app’s seal"></td>
  </tr>
  <!-- Unbreakable spaces keep the columns wide, so the row scrolls instead of shrinking. -->
  <tr>
    <td align="center">See&nbsp;what’s&nbsp;due&nbsp;and&nbsp;start&nbsp;in&nbsp;one&nbsp;tap</td>
    <td align="center">Misses&nbsp;show&nbsp;the&nbsp;right&nbsp;answer&nbsp;first</td>
    <td align="center">Colours&nbsp;show&nbsp;how&nbsp;well&nbsp;you&nbsp;know&nbsp;each</td>
    <td align="center">Turn&nbsp;readings&nbsp;on&nbsp;or&nbsp;off&nbsp;in&nbsp;Settings</td>
    <td align="center">Scores,&nbsp;streaks&nbsp;and&nbsp;study&nbsp;time&nbsp;so&nbsp;far</td>
    <td align="center">Your&nbsp;progress&nbsp;stays&nbsp;on&nbsp;your&nbsp;own&nbsp;device</td>
  </tr>
</table>

<sub>Swipe or scroll sideways to see them all. The study data is made up.</sub>

## Why Osarai?

I wanted to learn Japanese. Most of the apps I found wanted a subscription first. So I built my own, which is also an excellent way to put off studying.

- **Free.** No ads, no account, and no paywall standing between you and 水.
- **No lock-in.** Your progress stays on your device, you can export it whenever you like, and the code is open. If you leave, the crow will be sad, but it won't keep your data.

## Bringing words from Anki

Osarai can't open Anki decks (`.apkg`), but it can read Anki's text files:

1. Export the deck from Anki as **Notes in Plain Text (.txt)**:
   - **Android (AnkiDroid):** press and hold the deck, tap **Export deck**, and change the format.
   - **Computer:** choose **File > Export**, then pick the format and the deck.
2. In Osarai, open **My notes > Add words from a file** and choose that file.
3. Name the deck, check the words, and add them.

Each file becomes its own deck in **My notes**, where you can rename it, delete it, or stop new words from it. Words you already have aren't added twice. If the file explains one differently, its card shows both meanings.

This brings the words, readings, meanings and example sentences, not your Anki progress, audio or pictures. CSV files work the same way. Backups are separate: they live in **Settings**, and restoring one replaces everything.

## Why no reminders?

Apple and Google let native apps schedule reminders on your phone. Web apps are, for now, politely not invited. The way around it is to run a push server, and Osarai happily doesn't have one.

So the crow can't nag you. A daily alarm in your clock app does the job, and that's free too.

Then again, a goal that matters to you shouldn't need a notification. Bring your own urgency and agency, and the crow will bring the flashcards.

## Run

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

Data stays in IndexedDB. On iPhone, save a backup in Settings before moving from Safari to the Home Screen app, because the two keep separate data. On Android, the installed app shares its data with the browser you installed it from.

## Licence

Copyright © 2026 Yash Jane.

- **App code:** [GNU AGPL v3 only](LICENSE) (`AGPL-3.0-only`). You can use, change and share it, but if you share or host a changed version, you must offer its source code under the same licence.
- **N5 word and kanji data** in `src/data`: [CC BY-SA 4.0](src/data/LICENSE.md), from OpenJLPT, JMdict, KANJIDIC2, Jonathan Waller and Tatoeba.
- **Zen Maru Gothic font:** [SIL Open Font License 1.1](public/zen-maru-gothic-license.txt).
