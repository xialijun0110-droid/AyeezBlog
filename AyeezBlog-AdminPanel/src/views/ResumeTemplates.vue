<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowUp, ArrowDown, Plus } from '@element-plus/icons-vue'
import { isAxiosError } from 'axios'
import request from '@/utils/request'
import { moveRow } from '@/utils/showcase'
import { useDraftEditor } from '@/utils/useDraftEditor'
import { useResumeDialog } from '@/utils/useResumeDialog'
import { afterPageEnter } from '@/utils/navigation'
import { createThumbnailQueue } from '@/utils/thumbnailQueue'
import Paper from '@resume/Paper.vue'
import ResumeTemplateFields from '@/components/ResumeTemplateFields.vue'
import { blank, theme, type ResumeTemplate } from '@resume/templates'
import { portraits } from '@resume/portraits'

interface Catalog {
  version: number
  items: ResumeTemplate[]
}

const endpoint = '/admin/studio/resume-templates'
// 目录只整份替换。编辑时复制出独立的响应式草稿。
const catalog = shallowRef<Catalog>()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const draft = ref<ResumeTemplate>()
const { open, begin, canLeave, close } = useDraftEditor(draft, {
  blocked: () => saving.value,
  message: '关闭后将丢失本次修改。'
})
const showPreview = ref(false)
let cancelPreview: (() => void) | undefined
const workbench = ref<HTMLElement>()
const preview = ref<InstanceType<typeof Paper>>()
const previewError = ref('')
const published = computed(() => catalog.value?.items.filter(row => row.enabled).length || 0)
const library = ref<HTMLElement>()
const entered = ref(false)
const phase = ref<'list' | 'opening' | 'editing' | 'closing'>('list')
const thumbs = createThumbnailQueue()
const activity = new AbortController()

function previewSettled(message = '') {
  previewError.value = message
  if (phase.value === 'opening' && open.value) phase.value = 'editing'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await request.get<Catalog, Catalog>(endpoint)
    // 保存会递增版本，同版本刷新保留已渲染的行。版本 0 的内置样张可能随服务升级而变化。
    if (!result.version || result.version !== catalog.value?.version) catalog.value = result
  } catch (e) {
    error.value = (e instanceof Error && e.message) || '模板加载失败'
  } finally {
    loading.value = false
  }
}

// 编辑草稿与已加载的目录隔离，保存成功后以服务器返回的版本和编号为准。
function edit(item?: ResumeTemplate, copy = false) {
  if (loading.value || saving.value || phase.value !== 'list') return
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
  previewError.value = ''
  phase.value = 'opening'
  begin()
}

// 入场完成后优先处理输入。忙碌时最多等 100ms 就安排预览，避免保存按钮一直不可用。
function schedulePreview() {
  const mount = () => {
    cancelPreview = undefined
    if (open.value && phase.value === 'opening') showPreview.value = true
  }
  if (window.requestIdleCallback) {
    const idle = window.requestIdleCallback(mount, { timeout: 100 })
    cancelPreview = () => window.cancelIdleCallback(idle)
  } else {
    const timer = window.setTimeout(mount, 0)
    cancelPreview = () => window.clearTimeout(timer)
  }
}

// 复用表单控件，每次打开使用新草稿并从顶部开始。关闭时只释放 A4 预览。
let reused = false
function resetScroll() {
  const panel = workbench.value
  if (!panel) return
  // 首开控件本来就在顶部，避免为了 scrollTo 提前计算整个弹窗布局。
  if (!reused) {
    reused = true
    return
  }
  panel.parentElement?.scrollTo(0, 0)
  panel.querySelectorAll('.fields, .preview, textarea').forEach(el => el.scrollTo(0, 0))
}

const { editorTransition, unlocking } = useResumeDialog(() => {
  phase.value = 'closing'
  cancelPreview?.()
  cancelPreview = undefined
  preview.value?.stopPreview()
})

// 列表隐藏弹窗后立即可操作。补图还要等滚动锁实际释放，避免在高负载下和解锁重排撞帧。
watch([entered, phase, loading, unlocking], ([ready, state, busy, restoring], [, previous, wasBusy]) => {
  if ((previous === 'closing' && state === 'list') || (wasBusy && !busy)) thumbs.yieldToInput()
  if (!ready || busy || restoring || state === 'opening' || state === 'closing') return thumbs.pause()
  thumbs.resume()
}, { flush: 'sync' })

function onClosed() {
  phase.value = 'list'
  showPreview.value = false
}

onBeforeRouteLeave(to => to.name === 'Login' || canLeave())

async function persist(items: ResumeTemplate[]) {
  if (!catalog.value || saving.value || loading.value) return
  saving.value = true
  try {
    catalog.value = await request.put<Catalog, Catalog, Catalog>(endpoint, { version: catalog.value.version, items })
    open.value = false
    ElMessage.success('模板已保存')
  } catch (e) {
    const reason = isAxiosError<{ message?: string }>(e) && e.response?.data?.message
    ElMessage.error(reason || (e instanceof Error && e.message) || '保存失败')
  } finally {
    saving.value = false
  }
}

function save() {
  const row = draft.value
  if (!row || !catalog.value || !preview.value) return
  if (![row.name, row.title, row.styles, row.roles, row.body].every(v => v.trim())) {
    return ElMessage.warning('请填写名称、简历标题、岗位、风格和示例正文')
  }
  // 紧接着修改正文就保存时，先完成预览里待执行的排版校验。
  preview.value.render()
  if (previewError.value) return ElMessage.warning(previewError.value)
  const items = catalog.value.items
  persist(row.id ? items.map(item => item.id === row.id ? row : item) : [...items, row])
}
function move(index: number, offset: number) {
  if (!catalog.value) return
  const items = catalog.value.items.slice()
  moveRow(items, index, offset)
  persist(items)
}
function publish(row: ResumeTemplate, enabled: string | number | boolean) {
  if (!catalog.value || typeof enabled !== 'boolean') return
  persist(catalog.value.items.map(item => item === row ? { ...item, enabled } : item))
}
onMounted(() => {
  for (const event of ['input', 'pointerdown', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(event, thumbs.yieldToInput, { passive: true, capture: true, signal: activity.signal })
  }
  load()
  afterPageEnter(library.value).then(() => { entered.value = true })
})
onBeforeUnmount(() => {
  activity.abort()
  cancelPreview?.()
  thumbs.pause()
})
</script>

<template>
  <section ref="library" v-memo="[catalog, loading, error, saving, saving && open]"
    v-loading="saving && !open" :aria-busy="loading" class="page-card library resume-library">
    <header class="page-toolbar">
      <div>
        <h1>简历模板</h1>
        <p v-if="catalog">已上架 {{ published }} / {{ catalog.items.length }} 款 · 前台按下方顺序展示</p>
        <p v-else-if="loading" role="status">正在读取模板…</p>
      </div>
      <el-button :loading="loading && !!catalog" :disabled="loading || saving" @click="load">刷新</el-button>
      <el-button type="primary" :icon="Plus" :disabled="!catalog || loading || saving" @click="edit()">新增模板</el-button>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-else-if="loading && !catalog" class="placeholders" aria-hidden="true">
      <div v-for="i in 8" :key="i" class="template-row"></div>
    </div>
    <fieldset v-else-if="catalog" class="rows" :disabled="loading" aria-label="模板列表">
      <el-empty v-if="!catalog.items.length" description="暂无模板" />
      <article v-for="(item, i) in catalog.items" :key="item.id" class="template-row"
        v-memo="[item, i, catalog.items.length, saving]">
        <button class="sheet" :aria-label="'编辑' + item.name" @click="edit(item)">
          <Paper thumb single-page-trial :enqueue="thumbs.enqueue" :doc="item" :sample-photo="portraits[item.portrait]" />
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
          <div class="el-button-group el-button-group--horizontal" role="group" aria-label="模板排序">
            <button type="button" class="el-button" aria-label="上移" :disabled="!i || saving" @click="move(i, -1)">
              <i class="el-icon"><ArrowUp /></i>
            </button>
            <button type="button" class="el-button" aria-label="下移" :disabled="i === catalog.items.length - 1 || saving" @click="move(i, 1)">
              <i class="el-icon"><ArrowDown /></i>
            </button>
          </div>
          <button type="button" class="el-button" @click="edit(item, true)">复制</button>
          <button type="button" class="el-button" @click="edit(item)">编辑</button>
        </div>
      </article>
    </fieldset>
  </section>
  <!-- 字段统一在保存时校验，首开只挂载原生标签和输入框。入场结束后再排版 A4 预览。 -->
  <el-dialog :model-value="open" :transition="editorTransition" modal-class="resume-editor-mask"
    :title="draft?.id ? '编辑模板' : '新增模板'" width="min(1150px, 96vw)"
    :lock-scroll="false" :close-on-click-modal="false" :before-close="close" @open="resetScroll" @opened="schedulePreview"
    @closed="onClosed">
    <div v-if="draft" ref="workbench" class="workbench">
      <ResumeTemplateFields :draft="draft" :saving="saving" />
      <aside class="preview" :aria-busy="!showPreview">
        <strong>A4 预览</strong>
        <Paper v-if="showPreview" ref="preview" single-page-trial :doc="draft" :sample-photo="portraits[draft.portrait]"
          @error="previewSettled($event)" @pages="previewSettled()" />
        <div v-else class="paper-placeholder" aria-hidden="true"></div>
      </aside>
    </div>
    <template #footer>
      <div v-if="draft" class="row-actions footer">
        <el-switch v-model="draft.enabled" active-text="上架" :disabled="saving" />
        <el-button :disabled="saving" @click="close">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="!showPreview" @click="save">保存模板</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
/* 仅在模板页预留滚动条宽度，关窗解锁时无需重新分配整页宽度。 */
:global(html:has(.resume-library)) {scrollbar-gutter:stable}
:global(html.resume-editor-open) {overflow-y:hidden}
:global(.resume-editor-mask > .el-overlay-dialog) {overscroll-behavior-y:contain}
.library {min-height:240px;contain:layout style}
.rows {min-width:0;margin:0;padding:0;border:0}
.page-toolbar > div {margin-right:auto;min-width:min(100%, 220px)}
.placeholders {max-height:100dvh;overflow:hidden}
.placeholders .template-row::before,.placeholders .template-row::after {content:'';background:var(--wash);border-radius:5px}
.placeholders .template-row::before {aspect-ratio:210/297}
.placeholders .template-row::after {width:min(230px, 90%);height:14px;box-shadow:0 24px var(--wash);margin-bottom:24px}
.library h1,.description h2 {margin:0}
.page-toolbar p,.description p,.description small,.row-actions span {
  margin:4px 0 0;color:var(--quiet);font-size:13px;line-height:1.6
}
.template-row {display:grid;grid-template-columns:58px minmax(0,1fr) auto;align-items:center;gap:14px;padding:10px 0;border-top:1px solid var(--thin)}
.sheet {aspect-ratio:210/297;width:100%;contain:strict;background:white;padding:0;border:0;box-shadow:0 1px 6px #0002;cursor:pointer;border-radius:3px}
.row-actions .el-button:disabled {cursor:not-allowed;color:var(--el-disabled-text-color);background:var(--base);border-color:var(--rule)}
.description {overflow-wrap:anywhere}
.description h2 {font-size:16px}
.description small {display:block;font-size:12px}
.description i {display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:50%}
.row-actions span {margin:0 12px 0 -4px}
.row-actions .el-button-group {margin-right:6px}
.row-actions .el-button-group .el-button {padding:0 10px}
.workbench {display:grid;grid-template-columns:1fr 1fr;gap:16px;min-height:0}
.fields,.preview {min-width:0;max-height:calc(100dvh - 2 * var(--overlay-inset) - 156px);overflow:auto;overscroll-behavior:contain}
.preview {background:var(--wash);padding:var(--panel-padding);border-radius:10px}
.preview strong {display:block;margin-bottom:12px}
.paper-placeholder,.preview :deep(.cv-pages:empty) {aspect-ratio:210/297;background:white;box-shadow:0 3px 14px #0002;margin-bottom:36px}
.footer {justify-content:flex-end}
.footer .el-switch {margin-right:auto}
@media(max-width:900px) {
  .template-row {grid-template-columns:54px minmax(0,1fr);gap:10px 14px}
  .template-row .row-actions {grid-column:1/-1;gap:6px}
  .row-actions span,.row-actions .el-button-group {margin-right:0}
  .row-actions .el-button {padding:0 10px}
  .workbench {display:block}
  .fields,.preview {max-height:none;overflow:visible;padding:4px}
  .preview {margin-top:14px;padding:10px}
}
@media(max-width:480px) {
  .fields {column-gap:10px}
  .page-toolbar > div {width:100%}
  .footer {gap:6px}
}
</style>
