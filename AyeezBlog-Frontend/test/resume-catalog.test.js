import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, templateDocument, theme } from '../src/resume/templates.ts'
import { catalogQuery, matchesTemplate, readCatalogQuery, updateFavorites } from '../src/resume/catalog.ts'

test('模板生成独立文档，保留内容、重置照片，非法配色回退到模板原色', () => {
  const sample = blank('sky', '## 项目经历', '开发工程师')
  sample.layout.photo = 'sample'
  const doc = templateDocument(sample, '#12ABCD')
  assert.equal(doc.title, sample.title)
  assert.equal(doc.body, sample.body)
  assert.deepEqual(doc.layout, { ...sample.layout, color: '#12abcd', photo: '' })
  assert.equal(sample.layout.photo, 'sample')
  assert.equal(sample.layout.color, theme('sky').color)
  assert.equal(templateDocument(sample, '#fff').layout.color, theme('sky').color)
})

test('收藏兼容没有配色的旧记录，跨页重复操作不会增加重复项，取消时清除配色', () => {
  const old = { favorites: ['a'] }
  const saved = updateFavorites(old, 'a', true, '#12ABCD')
  assert.deepEqual(saved, { favorites: ['a'], favoriteColors: { a: '#12abcd' } })
  assert.deepEqual(updateFavorites(saved, 'a', true), saved)
  assert.deepEqual(updateFavorites(saved, 'a', false), { favorites: [], favoriteColors: {} })
  assert.deepEqual(old, { favorites: ['a'] })
})

test('预览往返保留有效筛选，忽略不支持的分类和多值标签并限制搜索长度', () => {
  const query = { q: 'Java', category: '程序员', role: '社招', style: '商务', favorites: '1', sort: 'name' }
  assert.deepEqual(catalogQuery(readCatalogQuery(query)), query)
  const invalid = { q: 'a'.repeat(65), category: '其他', role: ['A', 'B'], style: 'b'.repeat(121) }
  assert.deepEqual(catalogQuery(readCatalogQuery(invalid)), { q: 'a'.repeat(60) })
})

test('模板检索同时匹配岗位分类与关键词，并支持开发岗位别名', () => {
  const item = { name: '经典蓝', title: '工程师', roles: 'Java 社招', styles: '商务' }
  assert.equal(matchesTemplate(item, '程序员', 'java开发 工程师'), true)
  assert.equal(matchesTemplate(item, '专业', 'Java 校招'), false)
  assert.equal(matchesTemplate(item, '运营', 'Java'), false)
})
