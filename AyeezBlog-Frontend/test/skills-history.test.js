import test from 'node:test'
import assert from 'node:assert/strict'
import { computed, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { base, createLibrary, mineTabs } from '../src/tools/skills/library.js'
import { useMineHistory } from '../src/tools/skills/useMineHistory.js'

const mine = base + '/mine'
const [favorites, created] = mineTabs

async function workspace(initial = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: base + '/:section?/:id?', component: {} }]
  })
  await router.push(mine)
  const route = reactive({
    fullPath: computed(() => router.currentRoute.value.fullPath),
    params: computed(() => router.currentRoute.value.params)
  })
  // 当前版本的内存路由仅维护路径，单独模拟浏览器按历史条目存放的 state。
  const entries = [{ current: mine, position: 0, ...initial }]
  let index = 0
  const library = reactive(createLibrary())
  useMineHistory(route, library, {
    get state() { return entries[index] },
    replaceState(state) { entries[index] = structuredClone(state) }
  })
  async function select(tab, page) {
    library.mineTab = tab
    library.pages[tab] = page
    await nextTick()
  }
  async function visit(path, replace = false) {
    if (!replace) index++
    entries[index] = { current: path, position: index }
    await (replace ? router.replace(path) : router.push(path))
  }
  async function back() {
    index--
    await new Promise(resolve => {
      const off = router.afterEach(() => { off(); resolve() })
      router.back()
    })
    await nextTick()
  }
  return { library, select, visit, back }
}

test('创建后替换为相同的我的技能路径，后退仍恢复收藏页', async () => {
  const { library, select, visit, back } = await workspace()
  await select(favorites, 2)
  await visit(base + '/create/mine')
  await select(created, 1)
  await visit(mine, true)
  await back()
  assert.equal(library.mineTab, favorites)
  assert.equal(library.pages[favorites], 2)
})

test('跨广场返回旧记录，当前分类和另一分类的页码都恢复', async () => {
  const { library, select, visit, back } = await workspace()
  await select(created, 3)
  await select(favorites, 2)
  await visit(base)
  await visit(mine)
  await select(favorites, 1)
  await select(created, 2)
  await back()
  await back()
  assert.equal(library.mineTab, favorites)
  assert.equal(library.pages[favorites], 2)
  assert.equal(library.pages[created], 3)
})

test('兼容仅记录当前分类和 skillPage 的旧历史', async () => {
  const { library } = await workspace({ skillTab: created, skillPage: 3 })
  assert.equal(library.mineTab, created)
  assert.equal(library.pages[created], 3)
})
