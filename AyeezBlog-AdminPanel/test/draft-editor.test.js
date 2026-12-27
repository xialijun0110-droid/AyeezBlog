import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useDraftEditor } from '../src/utils/useDraftEditor.js'

test('模板草稿从副本状态开始比较，修改嵌套版式后取消保留草稿，还原后直接关闭', async t => {
  const confirm = t.mock.method(ElMessageBox, 'confirm', async () => { throw 'cancel' })
  const draft = ref({ name: '简历 副本', enabled: false, layout: { margin: 10 } })
  const editor = useDraftEditor(draft, { blocked: () => false, message: '关闭后将丢失本次修改。' })
  editor.begin()
  assert.equal(await editor.canLeave(), true)
  draft.value.layout.margin = 15
  await editor.close()
  assert.equal(editor.open.value, true)
  assert.equal(draft.value.layout.margin, 15)
  assert.deepEqual(confirm.mock.calls[0].arguments, [
    '关闭后将丢失本次修改。', '放弃编辑？', { confirmButtonText: '放弃修改', cancelButtonText: '继续编辑' }
  ])
  draft.value.layout.margin = 10
  await editor.close()
  assert.equal(editor.open.value, false)
  assert.equal(confirm.mock.callCount(), 1)
})

test('经历后台加载不拦截其他标签，编辑中加载、上传或保存时不允许离开', async t => {
  const confirm = t.mock.method(ElMessageBox, 'confirm', async () => 'confirm')
  let loading = true
  let uploading = false
  let saving = false
  const draft = ref({ title: '旧标题' })
  const editor = useDraftEditor(draft, {
    blocked: isOpen => saving || uploading || (isOpen && loading),
    message: '关闭后会丢失本次修改。'
  })
  assert.equal(await editor.canLeave(), true)
  editor.begin()
  assert.equal(await editor.canLeave(), false)
  loading = false
  draft.value.title = '新标题'
  uploading = true
  await editor.close()
  assert.equal(editor.open.value, true)
  uploading = false
  saving = true
  assert.equal(await editor.canLeave(), false)
  assert.equal(confirm.mock.callCount(), 0)
  saving = false
  assert.equal(await editor.canLeave(), true)
  // 路由或刷新只询问能否离开，读取失败时仍要显示旧草稿。
  assert.equal(editor.open.value, true)
  assert.equal(confirm.mock.calls[0].arguments[0], '关闭后会丢失本次修改。')
  await editor.close()
  assert.equal(editor.open.value, false)
  draft.value = { title: '下一条经历' }
  editor.begin()
  await editor.close()
  assert.equal(confirm.mock.callCount(), 2)
})
