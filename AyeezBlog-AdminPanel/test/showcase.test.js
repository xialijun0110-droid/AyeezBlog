import test from 'node:test'
import assert from 'node:assert/strict'
import { moveRow, validateShowcase } from '../src/utils/showcase.js'

function showcase() {
  return {
    writingTopic: '技术', journalTopic: '生活', projectTopic: '项目', projectHeading: '作品',
    cards: [{ name: '在线简历', path: '/tools/resume' }],
    filters: [], columns: [], libraries: [],
    supportText: '感谢支持', supportLabel: '', supportUrl: '', supportImage: '',
  }
}

test('项目卡片和简历模板共用的排序保留对象，首尾越界时顺序不变', () => {
  const rows = [{ id: 'first' }, { id: 'second' }, { id: 'third' }]
  const [first, second, third] = rows
  moveRow(rows, 1, -1)
  moveRow(rows, 0, -1)
  moveRow(rows, 2, 1)
  assert.deepEqual(rows, [second, first, third])
  assert.equal(rows[0], second)
})

test('卡片支持站内路径和公开 HTTPS 链接，拒绝协议相对地址和含身份信息的地址', () => {
  const form = showcase()
  assert.equal(validateShowcase(form), null)
  form.cards[0].path = 'https://example.com/resume'
  assert.equal(validateShowcase(form), null)
  for (const path of ['//example.com', 'http://example.com', 'https://user@example.com']) {
    form.cards[0].path = path
    assert.equal(validateShowcase(form)?.[0], 'cards')
  }
})

test('技术标签最多八个，专栏拒绝重复文章和保留标识', () => {
  const form = showcase()
  const tags = Array.from({ length: 8 }, (_, i) => '技术' + i)
  form.cards[0].techStack = tags
  assert.equal(validateShowcase(form), null)
  tags.push('第九项')
  assert.equal(validateShowcase(form)?.[0], 'cards')
  tags.pop()
  form.columns.push({ name: '技术', slug: 'dev', posts: ['a', 'a'] })
  assert.equal(validateShowcase(form)?.[0], 'columns')
  form.columns[0].posts = ['a', 'b']
  assert.equal(validateShowcase(form), null)
  form.columns[0].slug = 'auto'
  assert.equal(validateShowcase(form)?.[0], 'columns')
})
