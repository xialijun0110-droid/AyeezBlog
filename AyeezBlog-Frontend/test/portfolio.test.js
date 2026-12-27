import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, shallowRef } from 'vue'
import { usePortfolioFocus } from '../src/usePortfolioFocus.js'
import { focusPortfolioFallback, guestbookRepeats, homeFeedHeight, isPortfolioItemVisible, portfolioEntry, skillColumns, skillFocusDelta, skillFrameNames, skillReturnFrame, skillReturnStep } from '../src/utils/portfolio.js'
import { names } from '../src/utils/publications.js'

test('返回首页时同一布局复用文章区高度，跨边距、卡片和英文标题断点时失效', () => {
  const saved = { locale: 'zh-CN', label: '全部', page: 1, height: 658.8 }
  for (const [from, to] of [[1440, 1439], [1024, 1025], [820, 819], [390, 391], [400, 401]]) {
    assert.equal(homeFeedHeight({ ...saved, width: from }, { ...saved, width: to }), saved.height)
  }
  for (const [from, to, locale = 'zh-CN'] of [[1024, 1023], [740, 741], [400, 401, 'en']]) {
    assert.equal(homeFeedHeight({ ...saved, width: from, locale }, { ...saved, width: to, locale }), 0)
  }
})

test('文章占位只复用同筛选、同页码和同语言的有效测量值，兼容旧版中文记录', () => {
  const saved = { width: 1024, label: '推荐', page: 2, height: 663 }
  const current = { ...saved, locale: 'zh-CN' }
  assert.equal(homeFeedHeight(saved, current), saved.height)
  assert.equal(homeFeedHeight(null, current), 0)
  for (const change of [{ label: '全部' }, { page: 1 }, { locale: 'en' }, { height: Infinity },
    { height: -1 }, { width: NaN }, { width: 0 }]) {
    assert.equal(homeFeedHeight({ ...saved, ...change }, current), 0)
  }
})

test('未跳转技能也能保存暂停画面和收起状态，不能覆盖其他首页记录或最新筛选', () => {
  const history = {
    state: { current: '/', position: 2 },
    replaceState(next) { this.state = next },
  }
  const entry = portfolioEntry(history)
  assert.equal(entry.saved, undefined)
  history.state.homeFeed = { label: '推荐' }
  const paused = { manualPaused: true, step: 1, frame: ['MySQL', 'Redis', 'Vue', 'React'] }
  entry.save(paused)
  const home = history.state
  assert.deepEqual(portfolioEntry(history).saved, paused)
  assert.equal(home.homeFeed.label, '推荐')
  for (const target of [{ current: '/', position: 1 }, { current: '/?from=share', position: 2 }]) {
    history.state = target
    entry.save({ open: false })
    assert.equal(portfolioEntry(history).saved, undefined)
  }
  history.state = home
  entry.save({ open: false })
  assert.deepEqual(portfolioEntry(history).saved, { open: false })
})

test('失效链接的临时焦点不滚动页面，失焦后还原属性，不覆盖原有 tabindex', () => {
  const item = Object.assign(new EventTarget(), {
    isConnected: true,
    hasAttribute: () => item.tabIndex !== undefined,
    removeAttribute: () => { delete item.tabIndex },
    focus: t => assert.deepEqual(t, { preventScroll: true }),
  })
  assert.equal(focusPortfolioFallback(item), item)
  assert.equal(item.tabIndex, -1)
  item.dispatchEvent(new Event('blur'))
  assert.equal(item.tabIndex, undefined)
  item.tabIndex = 0
  focusPortfolioFallback(item)
  item.dispatchEvent(new Event('blur'))
  assert.equal(item.tabIndex, 0)
  item.isConnected = false
  assert.equal(focusPortfolioFallback(item), undefined)
})

function focusViewport(t) {
  const scope = effectScope()
  const focused = shallowRef(null)
  let frame
  let top = 715
  const target = {
    isConnected: true, matches: selector => selector === ':focus-visible',
    getBoundingClientRect: () => ({ top: top - window.scrollY, bottom: top - window.scrollY + 30 }),
  }
  globalThis.document = { activeElement: target, querySelector: () => null }
  globalThis.window = Object.assign(new EventTarget(), {
    document, innerWidth: 1440, innerHeight: 900, scrollY: 0,
    getComputedStyle: () => ({ outlineWidth: '2px', outlineOffset: '3px' }),
    scrollTo({ top }) { this.scrollY = top },
  })
  globalThis.requestAnimationFrame = callback => { frame = callback; return 1 }
  globalThis.cancelAnimationFrame = () => { frame = null }
  t.after(() => {
    scope.stop()
    for (const key of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame']) delete globalThis[key]
  })
  const { checkFocus } = scope.run(() => usePortfolioFocus(focused))
  return { target, focused, checkFocus, runFrame: () => frame(), pending: () => frame, move: delta => { top += delta } }
}

test('鼠标点击按钮不拉动页面，原地按空格后缩窗仍跟随键盘焦点', async t => {
  const { target, focused, runFrame } = focusViewport(t)
  let keyboard = false
  target.tagName = 'BUTTON'
  target.matches = selector => keyboard && selector === ':focus-visible'
  focused.value = target
  await nextTick()
  window.innerHeight = 420
  window.dispatchEvent(new Event('resize'))
  runFrame()
  assert.equal(window.scrollY, 0)
  window.innerHeight = 900
  window.dispatchEvent(new Event('resize'))
  runFrame()
  keyboard = true
  window.dispatchEvent(Object.assign(new Event('keydown'), { key: ' ' }))
  window.innerHeight = 420
  window.dispatchEvent(new Event('resize'))
  runFrame()
  assert.equal(target.getBoundingClientRect().bottom, 415)
})

test('键盘焦点在缩窗和异步内容更新后保持可见，手动滚离或失焦后停止校正', async t => {
  const { target, focused, checkFocus, runFrame, pending, move } = focusViewport(t)
  focused.value = target
  await nextTick()
  window.innerHeight = 420
  window.dispatchEvent(new Event('resize'))
  runFrame()
  assert.equal(target.getBoundingClientRect().bottom, 415)
  move(81)
  checkFocus()
  runFrame()
  assert.equal(target.getBoundingClientRect().bottom, 415)
  window.scrollY = 0
  window.dispatchEvent(new Event('wheel'))
  checkFocus()
  runFrame()
  checkFocus()
  runFrame()
  assert.equal(window.scrollY, 0)
  window.scrollY = 420
  window.dispatchEvent(new Event('scroll'))
  move(30)
  checkFocus()
  runFrame()
  assert.equal(target.getBoundingClientRect().bottom, 415)
  checkFocus()
  focused.value = null
  await nextTick()
  window.dispatchEvent(new Event('resize'))
  assert.equal(pending(), null)
})

test('技能和留言仅在可视区内交接滚动，排除被吸顶栏完全挡住的控件', () => {
  const header = { getBoundingClientRect: () => ({ bottom: 107 }) }
  const viewport = { innerHeight: 844, document: { querySelector: () => header } }
  const visible = (top, bottom, isConnected = true) =>
    isPortfolioItemVisible({ isConnected, getBoundingClientRect: () => ({ top, bottom }) }, viewport)
  assert.equal(visible(76, 107), false)
  assert.equal(visible(90, 123), true)
  assert.equal(visible(820, 850), true)
  assert.equal(visible(844, 880), false)
  assert.equal(visible(166, 166), false)
  assert.equal(visible(120, 150, false), false)
})

test('转屏时键盘焦点仅移动到可视区边缘，留出吸顶栏和焦点框', () => {
  const viewport = {
    innerHeight: 390,
    document: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 75 }) }) },
    getComputedStyle: () => ({ outlineWidth: '2px', outlineOffset: '3px' }),
  }
  const delta = (top, bottom) => skillFocusDelta({ getBoundingClientRect: () => ({ top, bottom }) }, viewport)
  assert.equal(delta(80, 105), 0)
  assert.equal(delta(360, 385), 0)
  assert.equal(delta(-171, -150), -251)
  assert.equal(delta(692, 717), 332)
  assert.equal(delta(413, 439), 54)
  assert.equal(delta(79.8, 105), -1)
  // 留言行的焦点框向内缩，不应把控件本身裁掉 1px。
  viewport.getComputedStyle = () => ({ outlineWidth: '2px', outlineOffset: '-3px' })
  assert.equal(delta(74, 187), -1)
  assert.equal(delta(279, 391), 1)
})

test('留言少时普通屏保留原来的循环节奏，未测量和空行也能安全渲染', () => {
  assert.equal(guestbookRepeats(0, 992, 268), 0)
  assert.equal(guestbookRepeats(1, 0, 0), 4)
  assert.equal(guestbookRepeats(1, 338, 232), 4)
  assert.equal(guestbookRepeats(2, 992, 268), 2)
  assert.equal(guestbookRepeats(3, 992, 268), 2)
  assert.equal(guestbookRepeats(6, 992, 268), 1)
})

test('每半条留言轨道都能覆盖实测宽度，按整组补齐并处理亚像素边界', () => {
  assert.equal(guestbookRepeats(2, 1072, 268), 2)
  assert.equal(guestbookRepeats(2, 1072.25, 268), 3)
  assert.equal(guestbookRepeats(1, 1324, 268), 5)
  assert.equal(guestbookRepeats(2, 1324, 268), 3)
  assert.equal(guestbookRepeats(3, 2560, 268), 4)
})

test('未配置技能时不生成默认列', () => {
  assert.deepEqual(skillColumns([]), [])
})

test('单个技能只占一列，保留原对象及文章主题', () => {
  const skill = { name: 'Vue', topic: { name: 'Vue.js', count: 2 } }
  const columns = skillColumns([skill])
  assert.deepEqual(columns, [[skill]])
  assert.equal(columns[0][0], skill)
})

test('技能数不是四的倍数时，末轮按顺序补入前几列', () => {
  const skills = names('Java，Vue、Redis, Docker\nJava, Codex, Claude Code')
  assert.deepEqual(skillColumns(skills), [
    ['Java', 'Codex'], ['Vue', 'Claude Code'], ['Redis'], ['Docker'],
  ])
})

test('十二个技能按四列轮播，三轮依次覆盖全部技能', () => {
  const skills = Array.from({ length: 12 }, (_, i) => ({ name: '技能' + i }))
  const columns = skillColumns(skills)
  assert.deepEqual(columns.map(column => column.length), [3, 3, 3, 3])
  const rounds = [0, 1, 2].flatMap(step => columns.map(column => column[step]))
  assert.deepEqual(rounds, skills)
})

test('暂停后切换静态模式，历史返回保留轮播组，主动改选时才定位新技能', () => {
  const columns = skillColumns(names('Java,Spring,Cloud,MyBatis,MySQL,Redis,Vue,React').map(name => ({ name })))
  const snapshot = selected => ({
    carousel: false, name: selected || 'Java', step: 1, frame: skillFrameNames(columns, 1, new Set(), selected),
  })
  assert.deepEqual(snapshot().frame, ['MySQL', 'Redis', 'Vue', 'React'])
  assert.equal(skillReturnFrame(columns, snapshot()).step, 1)
  assert.equal(skillReturnFrame(columns, snapshot('Java')).step, 0)
  assert.equal(skillReturnFrame(columns, snapshot('Vue')).step, 1)
})

test('旧暂停记录中键盘选中的技能不在原组时恢复对应技能，已移开则保留原组', () => {
  const columns = skillColumns(names('Java,Spring,Cloud,MyBatis,MySQL,Redis,Vue,React').map(name => ({ name })))
  const saved = { manualPaused: true, name: 'Vue', keyboard: true, step: 0, frame: ['Java', 'Spring', 'Cloud', 'MyBatis'] }
  assert.deepEqual(skillReturnFrame(columns, saved), { step: 1, pending: [] })
  assert.deepEqual(skillReturnFrame(columns, { ...saved, followSkill: false }), { step: 0, pending: [] })
})

test('静态模式记住错峰未完成的列，重回轮播后按原画面继续', () => {
  const columns = skillColumns(names('Java,Spring,Vue,Redis,MySQL,Docker,Codex').map(name => ({ name })))
  const frame = skillFrameNames(columns, 3, new Set([1, 2]), 'Vue')
  assert.deepEqual(frame, ['MySQL', 'Spring', 'Vue', 'Redis'])
  assert.deepEqual(skillReturnFrame(columns, { step: 3, frame }), { step: 3, pending: [1, 2] })
})

test('返回时保留各列长度不同时的原轮次，其他格也能回到原技能', () => {
  const columns = skillColumns(names('Java,Vue,Docker,Redis,MySQL,React,Codex,Linux,Spring').map(name => ({ name })))
  // 第 4 轮的 React 与第 2 轮相同，第一格却分别为 Java 和 MySQL。
  assert.equal(skillReturnStep(columns, { name: 'React', step: 3 }), 3)
})

test('静态列表切回轮播或技能顺序变化后仍按名称找回技能，已移除的技能回到首组', () => {
  const columns = skillColumns(names('Java,MySQL,Redis,React,Vue').map(name => ({ name })))
  assert.equal(skillReturnStep(columns, { name: 'Vue', step: 0 }), 1)
  assert.equal(skillReturnStep(columns, { name: 'Vue', step: -1 }), 1)
  assert.equal(skillReturnStep(columns, { name: 'Docker', step: 1 }), 0)
  assert.equal(skillReturnStep(columns, null), 0)
  assert.equal(skillReturnStep([], { name: 'Vue', step: 1 }), 0)
})

test('暂停在错峰切换中间，返回时保留每格已显示的技能，只继续未切换的列', () => {
  const columns = skillColumns(names('Java,Spring,Vue,Redis,MySQL,Docker,Codex,React').map(name => ({ name })))
  const saved = { step: 1, name: 'Vue', frame: ['MySQL', 'Docker', 'Vue', 'Redis'] }
  assert.deepEqual(skillReturnFrame(columns, saved), { step: 1, pending: [2, 3] })
  assert.deepEqual(skillReturnFrame(columns, { ...saved, step: 2 }), { step: 2, pending: [0, 1] })
})

test('后退后切换了轮播组时，以最后显示的画面为准，数据变化或旧记录则按技能定位', () => {
  const columns = skillColumns(names('Java,Spring,Vue,Redis,MySQL,Docker').map(name => ({ name })))
  const saved = { step: 3, frame: ['MySQL', 'Docker', 'Vue', 'Redis'] }
  assert.deepEqual(skillReturnFrame(columns, saved), { step: 3, pending: [] })
  assert.deepEqual(skillReturnFrame(columns, { ...saved, frame: ['Java', 'Docker', 'Vue', 'Redis'] }),
    { step: 3, pending: [0] })
  assert.deepEqual(skillReturnFrame(columns, { name: 'Docker', step: 0, frame: ['过期', 'Spring', 'Vue', 'Redis'] }),
    { step: 1, pending: [] })
  assert.deepEqual(skillReturnFrame(columns, { name: 'MySQL', step: 1 }), { step: 1, pending: [] })
  assert.deepEqual(skillReturnFrame([], null), { step: 0, pending: [] })
})
