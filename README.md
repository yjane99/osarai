# Osarai · お<ruby>復習<rp>(</rp><rt>さら</rt><rp>)</rp></ruby>い

*Osarai* (おさらい) means going back over what you have learned.

Local-first Japanese spaced repetition PWA. Study kana, kanji, and vocabulary in the browser, then add it to the iPhone Home Screen.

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

Data stays in IndexedDB. Export a JSON backup from Settings before moving from Safari to the Home Screen app.

## Licence

Copyright © 2026 Yash Jane.

- **App code:** [GNU AGPL v3 only](LICENSE) (`AGPL-3.0-only`). You can use, change and share it, but if you share or host a changed version, you must offer its source code under the same licence.
- **N5 word and kanji data** in `src/data`: [CC BY-SA 4.0](src/data/LICENSE.md), from OpenJLPT, JMdict, KANJIDIC2, Jonathan Waller and Tatoeba.
- **Zen Maru Gothic font:** [SIL Open Font License 1.1](public/zen-maru-gothic-license.txt).
