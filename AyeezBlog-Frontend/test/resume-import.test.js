import test from 'node:test'
import assert from 'node:assert/strict'
import { readResume, toMarkdown } from '../src/resume/importResume.js'

test('Markdown 保留原文，普通文本识别章节，两者都生成独立的简历文档', async () => {
  const content = '教育经历\r\n• 计算机专业'
  const md = await readResume(new File([content], '简历.MD'))
  const txt = await readResume(new File([content], '简历.txt'))
  assert.equal(md.doc.title, '简历')
  assert.equal(md.doc.body, '教育经历\n• 计算机专业')
  assert.equal(txt.doc.body, '## 教育经历\n\n- 计算机专业')
  assert.equal(txt.doc.layout.template, 'minimal')
  assert.notEqual(md.doc.layout, txt.doc.layout)
})

test('PDF 保留空页警告和进度回调，复用的读取器交还给弹窗管理', async () => {
  const reader = {
    async read(file, onProgress) {
      onProgress(2, 2)
      return ['项目经历', '']
    },
    close() { assert.fail('不能关闭调用方提供的读取器') }
  }
  const progress = []
  const { doc, warning } = await readResume(new File([], '项目.pdf'), reader, (...args) => progress.push(args))
  assert.deepEqual(progress, [[2, 2]])
  assert.match(warning, /部分页面没有提取到文字/)
  assert.equal(doc.body, '## 项目经历')
})

test('导入在文件解析前校验格式和大小，正文长度与后端限制一致', async () => {
  await assert.rejects(readResume(new File([], '旧格式.doc')), /另存为/)
  await assert.rejects(readResume({ name: '简历.docx', size: 10 * 1024 * 1024 + 1 }), /10 MB/)
  await assert.rejects(readResume({ name: '简历.txt', size: 250001 }), /250 KB/)
  await assert.rejects(readResume(new File(['a'.repeat(60001)], '简历.md')), /60000/)
  const { doc } = await readResume(new File(['文'.repeat(60000)], '简历.md'))
  assert.equal(doc.body.length, 60000)
})

test('Markdown 长后缀和已有标题的 TXT 只规范换行，文件名去掉最后一个后缀', async () => {
  const content = '  姓名  \r### 教育经历\r\n• 计算机专业'
  for (const name of ['简历.v2.MARKDOWN', '简历.v2.TXT']) {
    const { doc, warning } = await readResume({ name, size: 250000, text: async () => content })
    assert.equal(doc.body, '  姓名  \n### 教育经历\n• 计算机专业')
    assert.equal(doc.title, '简历.v2')
    assert.equal(warning, '')
  }
  assert.equal(toMarkdown('姓名\r\n教 育 经 历：\n● 计算机专业'), '# 姓名\n\n## 教育经历\n\n- 计算机专业')
})

test('空标题回退到默认名称，长标题按 80 字截断', async () => {
  const empty = await readResume(new File(['正文'], '.md'))
  const long = await readResume(new File(['正文'], '名'.repeat(81) + '.md'))
  assert.equal(empty.doc.title, '导入的简历')
  assert.equal(long.doc.title, '名'.repeat(80))
})

test('文件名按 80 个 UTF-16 单位截断，边界处保留完整的表情', async () => {
  const fits = await readResume(new File(['正文'], '名'.repeat(78) + '😀后缀.md'))
  const split = await readResume(new File(['正文'], '名'.repeat(79) + '😀.md'))
  assert.equal(fits.doc.title, '名'.repeat(78) + '😀')
  assert.equal(split.doc.title, '名'.repeat(79))
})

test('导入失败时保留正文校验及 Word 解析器的错误提示', async () => {
  await assert.rejects(readResume(new File([' \r\n'], '空白.md')), /没有提取到文字/)
  for (const text of ['姓名\0', '姓名\ufffd']) {
    await assert.rejects(readResume(new File([text], '异常.txt')), /无法识别的字符/)
  }
  await assert.rejects(readResume(new File(['损坏'], '简历.DOCX')), {
    message: '无法读取 Word 正文，请检查文件是否完整、加密或过大',
  })
})

test('PDF 超过限制不读取，恰好 10 MB 时透传读取错误并保留弹窗的读取器', async () => {
  const file = { name: '简历.PDF', size: 10 * 1024 * 1024 }
  const failure = Error('请先解除 PDF 密码保护再导入')
  let calls = 0
  const reader = {
    async read(input) {
      calls++
      assert.equal(input, file)
      throw failure
    },
    close() { assert.fail('失败时也不应关闭弹窗持有的读取器') },
  }
  await assert.rejects(readResume({ ...file, size: file.size + 1 }, reader), /10 MB/)
  assert.equal(calls, 0)
  await assert.rejects(readResume(file, reader), error => error === failure)
  assert.equal(calls, 1)
})
