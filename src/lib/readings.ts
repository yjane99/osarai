import type { Note } from '../types'

// Where the dictionary's first reading is not the one a beginner meets first.
const BEGINNER_READINGS: Record<string, string> = {
  一: 'ひとつ・イチ', 二: 'ふたつ・ニ', 三: 'みっつ・サン', 四: 'よん・シ', 五: 'いつつ・ゴ',
  六: 'むっつ・ロク', 七: 'なな・シチ', 八: 'やっつ・ハチ', 九: 'ここのつ・キュウ', 十: 'とお・ジュウ',
  百: 'ヒャク', 千: 'セン', 万: 'マン', 円: 'エン', 午: 'ゴ', 毎: 'マイ', 語: 'ゴ', 天: 'テン', 気: 'キ', 誰: 'だれ',
  本: 'ホン', 分: 'わかる・フン', 後: 'あと・ゴ', 入: 'はいる・ニュウ', 食: 'たべる・ショク',
}

/** One Japanese and one Chinese-style reading at most, without dictionary marks. The full list stays in the Library. */
export function mainReading(note: Note): string {
  if (note.kind !== 'kanji') return note.reading
  const chosen = BEGINNER_READINGS[note.expression]
  if (chosen) return chosen
  // A dash marks a form only used inside other words.
  const kun = note.kunyomi?.find((reading) => !reading.includes('-'))?.replace('.', '')
  const main = [kun, note.onyomi?.[0]].filter(Boolean).join('・')
  return main || note.reading
}
