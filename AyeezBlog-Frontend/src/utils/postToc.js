// 所有更深的标题都属于当前折叠分支，遇到同级或上级时才结束。
export function postToc(headings, collapsedMap) {
  const occurrences = new Map()
  let foldedLevel = Infinity
  return headings.map(({ level, title, anchor }, index) => {
    const hidden = level > foldedLevel
    const hasChildren = headings[index + 1]?.level > level
    const collapsed = hasChildren && !!collapsedMap[index]
    if (!hidden) foldedLevel = collapsed ? level : Infinity

    // 同名标题沿用原文锚点，目录按出现顺序分别定位和折叠。
    const occurrence = occurrences.get(anchor) || 0
    occurrences.set(anchor, occurrence + 1)
    return { level, title, anchor, occurrence, hidden, hasChildren, collapsed }
  })
}
