import { ScreenHeader } from '../components/ScreenHeader'

export function SourcesScreen() {
  return (
    <main className="screen stack">
      <ScreenHeader title="Sources" fallback="/settings" />
      <div className="card stack">
        <p>Osarai is an original study app. It does not use Kana or Benkyo code, art, or databases.</p>
        <p>Kana tables were authored for this app.</p>
        <p>
          Optional N5 data comes from OpenJLPT, which combines Jonathan Waller’s JLPT lists,
          JMdict and KANJIDIC2 from EDRDG, and Tatoeba example sentences.
        </p>
        <ul>
          <li>OpenJLPT — CC BY-SA 4.0</li>
          <li>JMdict / KANJIDIC2, Electronic Dictionary Research and Development Group — CC BY-SA 4.0</li>
          <li>Jonathan Waller JLPT lists, tanos.co.uk — CC BY</li>
          <li>Tatoeba sentences — CC BY 2.0 FR</li>
        </ul>
        <p>
          English text is set in Zen Maru Gothic, © 2021 The Zen Maru Gothic Authors, under the{' '}
          <a href="/zen-maru-gothic-license.txt">SIL Open Font License 1.1</a>.
        </p>
        <p>The adapted N5 word and kanji lists in this app remain under{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. The application code is separate.</p>
        <p>
          <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>
          {' · '}
          <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC</a>
          {' · '}
          <a href="https://www.tanos.co.uk/jlpt/">Tanos JLPT</a>
          {' · '}
          <a href="https://tatoeba.org">Tatoeba</a>
          {' · '}
          <a href="https://github.com/evanclan/OpenJLPT">OpenJLPT</a>
        </p>
      </div>
    </main>
  )
}
