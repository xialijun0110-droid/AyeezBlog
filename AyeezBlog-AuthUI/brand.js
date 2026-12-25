// 默认标志单独展示。兼容旧站名，自定义站名仍显示在图标旁。
export function brandLabel(name) {
  const label = name?.trim() || ''
  return /^XIA(?:\s*·?\s*Blog)?$/i.test(label) ? '' : label
}
