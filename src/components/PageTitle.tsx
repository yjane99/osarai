const JAPANESE = {
  Osarai: <>お<ruby>復習<rt>さら</rt></ruby>い</>,
  Library: 'ライブラリ',
  Review: <ruby>復習<rt>ふくしゅう</rt></ruby>,
  Stats: <ruby>統計<rt>とうけい</rt></ruby>,
  Settings: <ruby>設定<rt>せってい</rt></ruby>,
}

/** A main page's title, with the Japanese word beside it. Furigana always shows here: these words are labels, not questions. */
export function PageTitle({ name }: { name: keyof typeof JAPANESE }) {
  return (
    <h1 className={name === 'Osarai' ? 'page-title brand' : 'page-title'}>
      {name}
      {/* Hidden from screen readers, which would read the name up to three times. */}
      <span lang="ja" aria-hidden="true">{JAPANESE[name]}</span>
    </h1>
  )
}
