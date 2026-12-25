<script setup>
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox, ElOption, ElSelect } from 'element-plus'
import { ArrowUp, ArrowDown, Plus } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { moveRow } from '@/utils/showcase'
import Paper from '@resume/Paper.vue'
import { blank, layouts, spacingOptions, theme } from '@resume/templates'
import { portraits } from '@resume/portraits'

const endpoint = '/admin/studio/resume-templates'
const catalog = ref()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const draft = ref()
const open = ref(false)
const previewError = ref('')
const measurements = [
  { key: 'size', label: '字号', values: Array.from({ length: 8 }, (_, i) => 12 + i) },
  { key: 'spacing', label: '行距', values: spacingOptions },
  { key: 'margin', label: '页边距 (mm)', values: Array.from({ length: 16 }, (_, i) => 10 + i) }
]
const published = computed(() => catalog.value?.items.filter(row => row.enabled).length || 0)
let original

async function load() {
  loading.value = true
  error.value = ''
  try {
    catalog.value = await request.get(endpoint)
  } catch (e) {
    error.value = e.message || '模板加载失败'
  } finally {
    loading.value = false
  }
}

// 编辑草稿与已加载的目录隔离，保存成功后以服务器返回的版本和编号为准。
function edit(item, copy = false) {
  if (item) {
    draft.value = { ...item, layout: { ...item.layout } }
    if (copy) {
      draft.value.id = ''
      draft.value.name = item.name.slice(0, 35) + ' 副本'
      draft.value.enabled = false
    }
  } else {
    draft.value = {
      id: '', name: '', title: '', roles: '', styles: '', enabled: false, portrait: 'none',
      layout: blank().layout,
      body: '# 姓名\n\n求职意向 · 所在城市 · 邮箱\n\n## 教育经历\n\n学校 · 专业 · 学历\n\n## 项目经历\n\n### 项目名称\n\n- 项目职责和成果\n\n## 专业技能\n'
    }
  }
  original = JSON.stringify(draft.value)
  previewError.value = ''
  open.value = true
}

async function canLeave() {
  if (saving.value) return false
  if (!open.value || original === JSON.stringify(draft.value)) return true
  try {
    await ElMessageBox.confirm('关闭后将丢失本次修改。', '放弃编辑？', {
      confirmButtonText: '放弃修改', cancelButtonText: '继续编辑'
    })
    return true
  } catch {
    return false
  }
}
async function close() {
  if (await canLeave()) open.value = false
}
onBeforeRouteLeave(to => to.name === 'Login' || canLeave())

async function persist(items) {
  if (saving.value || loading.value) return
  saving.value = true
  try {
    catalog.value = await request.put(endpoint, { version: catalog.value.version, items })
    open.value = false
    ElMessage.success('模板已保存')
  } catch (e) {
    ElMessage.error(e.response?.data?.message || e.message || '保存失败')
  } finally {
    saving.value = false
  }
}

function save() {
  const row = draft.value
  if (![row.name, row.title, row.styles, row.roles, row.body].every(v => v.trim())) {
    return ElMessage.warning('请填写名称、简历标题、岗位、风格和示例正文')
  }
  if (previewError.value) return ElMessage.warning(previewError.value)
  const items = catalog.value.items
  persist(row.id ? items.map(item => item.id === row.id ? row : item) : [...items, row])
}
function move(index, offset) {
  const items = catalog.value.items.slice()
  moveRow(items, index, offset)
  persist(items)
}
function publish(row, enabled) {
  persist(catalog.value.items.map(item => item === row ? { ...item, enabled } : item))
}
onMounted(load)
</script>

<template>
  <section v-loading="loading || (saving && !open)" class="page-card library">
    <header class="page-toolbar">
      <div>
        <h1>简历模板</h1>
        <p v-if="catalog">已上架 {{ published }} / {{ catalog.items.length }} 款 · 前台按下方顺序展示</p>
      </div>
      <el-button :disabled="loading || saving" @click="load">刷新</el-button>
      <el-button type="primary" :icon="Plus" :disabled="!catalog || loading || saving" @click="edit()">新增模板</el-button>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-else-if="catalog">
      <el-empty v-if="!catalog.items.length" description="暂无模板" />
      <article v-for="(item, i) in catalog.items" :key="item.id" class="template-row">
        <button class="sheet" :aria-label="'编辑' + item.name" @click="edit(item)">
          <Paper thumb :doc="item" :sample-photo="portraits[item.portrait]" />
        </button>
        <div class="description">
          <h2>{{ item.name }}</h2>
          <p>{{ item.title }} · {{ item.roles }}</p>
          <small><i :style="{ background: item.layout.color }"></i>{{ theme(item.layout.template).name }} · {{ item.styles }}</small>
        </div>
        <div class="row-actions">
          <el-switch :model-value="item.enabled" :aria-label="'上架' + item.name" :disabled="saving"
            @change="publish(item, $event)" />
          <span>{{ item.enabled ? '已上架' : '已下架' }}</span>
          <el-button-group>
            <el-button :icon="ArrowUp" aria-label="上移" :disabled="!i || saving" @click="move(i, -1)" />
            <el-button :icon="ArrowDown" aria-label="下移" :disabled="i === catalog.items.length - 1 || saving" @click="move(i, 1)" />
          </el-button-group>
          <el-button @click="edit(item, true)">复制</el-button>
          <el-button @click="edit(item)">编辑</el-button>
        </div>
      </article>
    </template>
  </section>
  <el-dialog v-model="open" :title="draft?.id ? '编辑模板' : '新增模板'" width="min(1150px, 96vw)"
    top="4vh" :close-on-click-modal="false" :before-close="close" destroy-on-close>
    <div v-if="draft" class="workbench">
      <el-form class="fields" label-position="top" :disabled="saving" @submit.prevent>
        <el-form-item label="模板名称"><el-input v-model="draft.name" maxlength="40" placeholder="如 极简黑金" /></el-form-item>
        <el-form-item label="简历标题"><el-input v-model="draft.title" maxlength="80" placeholder="如 Java 开发工程师" /></el-form-item>
        <el-form-item label="岗位标签"><el-input v-model="draft.roles" maxlength="120" placeholder="后端 Java 社招" /></el-form-item>
        <el-form-item label="风格标签"><el-input v-model="draft.styles" maxlength="120" placeholder="简约 商务" /></el-form-item>
        <el-form-item label="基础版式">
          <el-select v-model="draft.layout.template" @change="draft.layout.color = theme($event).color">
            <el-option v-for="style in layouts" :key="style.id" :label="style.name" :value="style.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="示例头像">
          <el-select v-model="draft.portrait">
            <el-option label="不展示" value="none" />
            <el-option label="女头像" value="female" />
            <el-option label="男头像" value="male" />
          </el-select>
        </el-form-item>
        <el-form-item label="字体">
          <el-select v-model="draft.layout.font">
            <el-option label="无衬线" value="sans" /><el-option label="宋体" value="serif" /><el-option label="等宽" value="mono" />
          </el-select>
        </el-form-item>
        <el-form-item label="主题色">
          <input v-model="draft.layout.color" type="color" aria-label="主题色" />{{ draft.layout.color }}
        </el-form-item>
        <div class="sizes">
          <el-form-item v-for="{key, label, values} in measurements" :key="key" :label="label">
            <el-select v-model="draft.layout[key]">
              <el-option v-for="n in values" :key="n" :value="n" />
            </el-select>
          </el-form-item>
        </div>
        <div class="options">
          <el-checkbox v-model="draft.layout.smart">智能一页</el-checkbox>
          <el-checkbox v-model="draft.layout.numbers">显示页码</el-checkbox>
        </div>
        <el-form-item label="Markdown 示例正文" class="body">
          <el-input v-model="draft.body" type="textarea" :rows="13" maxlength="60000" show-word-limit />
        </el-form-item>
        <p>标签用空格或逗号分隔。上架后示例正文公开可见，请勿填写真实个人信息。</p>
      </el-form>
      <aside class="preview">
        <strong>A4 预览</strong>
        <Paper :doc="draft" :sample-photo="portraits[draft.portrait]" @error="previewError = $event" @pages="previewError = ''" />
      </aside>
    </div>
    <template #footer>
      <div v-if="draft" class="row-actions footer">
        <el-switch v-model="draft.enabled" active-text="上架" :disabled="saving" />
        <el-button :disabled="saving" @click="close">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存模板</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.library {min-height:240px}
.page-toolbar > div {margin-right:auto}
.library h1,.description h2 {margin:0}
.library h1 {font-size:25px}
.page-toolbar p,.description p,.description small,.fields p,.row-actions span {
  margin:4px 0 0;color:var(--quiet);font-size:13px;line-height:1.6
}
.template-row {display:grid;grid-template-columns:58px minmax(0,1fr) auto;align-items:center;gap:18px;padding:16px 0;border-top:1px solid var(--thin)}
.sheet {background:white;padding:0;border:0;box-shadow:0 1px 6px #0002;cursor:pointer;border-radius:3px}
.description {overflow-wrap:anywhere}
.description h2 {font-size:16px}
.description small {display:block;font-size:12px}
.description i {display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:50%}
.row-actions span {margin:0 12px 0 -4px}
.row-actions .el-button-group {margin-right:6px}
.row-actions .el-button-group .el-button {padding:0 10px}
.workbench {display:grid;grid-template-columns:1fr 1fr;gap:20px;min-height:0}
.fields,.preview {min-width:0;max-height:calc(92dvh - 135px);overflow:auto;overscroll-behavior:contain}
.fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:14px;padding:3px 10px 6px 2px}
.fields .el-form-item {min-width:0;margin-bottom:12px}
.fields .el-select {width:100%}
.fields input[type=color] {height:32px;width:44px;cursor:pointer;padding:2px;border-radius:6px;background:var(--base);border:1px solid var(--rule);margin-right:8px}
.body,.sizes,.fields p,.options {grid-column:1/-1}
.sizes {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.body :deep(textarea) {font:13px/1.6 var(--mono);padding:12px 12px 22px}
.preview {background:var(--wash);padding:12px 18px;border-radius:10px}
.preview strong {display:block;margin-bottom:12px}
.footer {justify-content:flex-end}
.footer .el-switch {margin-right:auto}
@media(max-width:900px) {
  .template-row {grid-template-columns:54px minmax(0,1fr);gap:10px 14px}
  .template-row .row-actions {grid-column:1/-1;gap:6px}
  .row-actions span,.row-actions .el-button-group {margin-right:0}
  .row-actions .el-button {padding:0 10px}
  .workbench {display:block;max-height:calc(92dvh - 135px);overflow:auto}
  .fields,.preview {max-height:none;overflow:visible;padding:4px}
  .preview {margin-top:14px;padding:10px}
}
@media(max-width:480px) {
  .page-toolbar > div {width:100%}
  .footer {gap:6px}
}
</style>
