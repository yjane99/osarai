# Osarai · お<ruby>復習<rp>(</rp><rt>さら</rt><rp>)</rp></ruby>い

*Osarai* (おさらい) means going back over what you have learned.

Local-first Japanese spaced repetition PWA. Study kana, kanji, and vocabulary in the browser, then add it to the iPhone Home Screen.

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
