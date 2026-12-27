import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computed, createApp } from 'vue'
import { installLocale, loadEnglish, locale, monthLabel, setLocale, t } from '../src/i18n/index.js'
import { eventLabel } from '../src/center/accountEvents.js'
import { publicName } from '../src/center/publicMember.js'
import { loadWorkspace } from '../src/tools/account.js'
import { searchLabs } from '../src/tools/lab/engine.js'
import { draftOf } from '../src/tools/skills/workshop.js'
import { modified } from '../src/resume/templates.ts'

test('首次加载英文时切回中文，以最后一次选择为准', async () => {
  const prefetch = loadEnglish()
  assert.equal(loadEnglish(), prefetch)
  assert.equal(locale.value, 'zh-CN')
  const pending = setLocale('en', false)
  await setLocale('zh-CN', false)
  await Promise.all([prefetch, pending])
  assert.equal(locale.value, 'zh-CN')
  assert.equal(t('首页'), '首页')
})

test('原地切换前台文案和日期，用户内容与筛选值不变', async () => {
  const name = computed(() => publicName('首页', 'reader'))
  const title = computed(() => t('首页'))
  const activity = computed(() => eventLabel('login:password+totp'))
  const month = computed(() => monthLabel('08'))
  assert.equal(activity.value, '密码 + 验证器登录成功')
  assert.equal(month.value, '08 月')
  assert.equal(title.value, '首页')
  await setLocale('en', false)
  assert.equal(title.value, 'Home')
  assert.equal(name.value, '首页')
  assert.equal(activity.value, 'Signed in with Password + Authenticator')
  assert.equal(month.value, 'Aug')
  assert.equal(modified(Date.now() / 1000, locale.value), 'Just now')
  assert.equal(t('AI Skill 知识库'), 'AI Skill Library')
  assert.equal(t('程序员故障实验室'), 'Fault Lab')
  assert.equal(t('选择本地项目目录'), 'Choose local project folder')
  assert.deepEqual(searchLabs('stale vue', t).map(lab => lab.id), ['vue'])
  assert.equal(t('撤销', 'Undo'), 'Undo')
  assert.equal(t('没有翻译的文本'), '没有翻译的文本')
  assert.equal(t('constructor'), 'constructor')
  assert.equal(t(undefined), undefined)
  await setLocale('zh-CN', false)
  assert.equal(title.value, '首页')
  assert.equal(t('撤销', 'Undo'), '撤销')
  assert.equal(month.value, '08 月')
})

test('读取首屏语言，记住用户选择，禁止本机存储时仍可切换', async context => {
  const html = { lang: 'en' }
  const saved = new Map()
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const document = Object.getOwnPropertyDescriptor(globalThis, 'document')
  context.after(() => {
    if (document) Object.defineProperty(globalThis, 'document', document)
    else delete globalThis.document
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  })
  globalThis.document = { documentElement: html }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => saved.set(key, value),
  } })
  const app = createApp({})
  await installLocale(app)
  const globals = app.config.globalProperties
  assert.equal(globals.$locale, 'en')
  assert.equal(globals.$t('文章归档'), 'Archive')
  assert.equal(saved.size, 0)
  await setLocale('zh-CN')
  assert.equal(saved.get('xia-locale'), 'zh-CN')
  assert.equal(html.lang, 'zh-CN')
  await setLocale('en')
  assert.equal(saved.get('xia-locale'), 'en')
  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('disabled') } })
  await setLocale('invalid')
  assert.equal(globals.$locale, 'zh-CN')
  assert.equal(html.lang, 'zh-CN')
})

test('切换语言后可翻译工具同步失败提示，未识别的服务端详情保留原文', async context => {
  const cases = [
    [503, {}, 'Couldn’t sync your account. Try again later.'],
    [200, {}, 'Account sync returned an invalid response. Reload the page.'],
    [400, { message: '技能信息无效' }, 'Invalid skill details.'],
    [400, { message: '原始错误信息' }, '原始错误信息'],
  ]
  const fetch = context.mock.method(globalThis, 'fetch', async () => {
    throw new Error('意外的同步请求')
  })
  context.after(() => setLocale('zh-CN', false))
  for (const [status, body, expected] of cases) {
    fetch.mock.mockImplementationOnce(async () => Response.json(body, { status }))
    let detail
    await assert.rejects(loadWorkspace('ai-skills'), error => {
      detail = error.message
      return true
    })
    const message = computed(() => t(detail))
    await setLocale('en', false)
    assert.equal(message.value, expected)
    await setLocale('zh-CN', false)
    assert.equal(message.value, detail)
  }
})

test('英文起草建议使用同一技能模板，保留输入和模板正文', async context => {
  context.after(() => setLocale('zh-CN', false))
  await setLocale('en', false)
  for (const suggestion of ['把工作记录整理成周报，分清完成和待办', '检查 Java 代码中的并发问题', '按负责人整理会议纪要']) {
    const original = draftOf(suggestion)
    const translated = t(suggestion)
    assert.doesNotMatch(translated, /[一-鿿]/)
    const draft = draftOf(translated)
    assert.equal(draft.id, original.id)
    assert.equal(draft.body, original.body.replace(suggestion, translated))
  }
})

test('各模块词典没有重复定义或空译文', async () => {
  const seen = new Set()
  for (const module of ['blog', 'account', 'resume', 'lab']) {
    const { default: entries } = await import('../src/i18n/' + module + '.js')
    for (const [key, value] of Object.entries(entries)) {
      assert.ok(!seen.has(key), module + ' 重复定义 ' + key)
      assert.ok(value.trim(), module + ' 缺少译文 ' + key)
      seen.add(key)
    }
  }
})
