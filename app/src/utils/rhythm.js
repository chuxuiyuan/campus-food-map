/**
 * 目录节奏：重点大卡 + 次级卡片，按 7/5 与 5/7 交替排布，
 * 打破单调对称网格（禁止对称三列模板）。
 * 手机端（<768px）由 CSS 折叠为单列，类名不生效。
 */
export function rhythmClass(index) {
  if (index === 0) return 'is-feature'
  if (index === 1) return 'is-narrow'
  const row = Math.floor((index - 2) / 2)
  const isFirstInRow = (index - 2) % 2 === 0
  const wideFirst = row % 2 === 0
  if (wideFirst) return isFirstInRow ? 'is-wide' : 'is-narrow'
  return isFirstInRow ? 'is-narrow' : 'is-wide'
}
