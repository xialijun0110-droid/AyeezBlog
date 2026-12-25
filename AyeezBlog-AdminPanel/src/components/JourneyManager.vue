<script setup>
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElConfigProvider, ElDatePicker, ElMessage, ElMessageBox, ElOption, ElSelect } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { Plus } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { readPageState, savePageState } from '@/utils/navigation'
import { isCover, isPublicLink } from '@/utils/showcase'
import MediaUpload from './MediaUpload.vue'

const endpoint = '/admin/studio/journey'
const categories = { work: '工作经历', tech: '技术成长', project: '个人作品', life: '生活点滴' }
const limit = 100
const entries = ref([])
let version
const conflict = ref(false)
const previousFilter = readPageState().journeyFilter
const filter = ref(Object.hasOwn(categories, previousFilter) ? previousFilter : '')
const visible = computed(() => entries.value.filter(row => !filter.value || row.category === filter.value))
const loading = ref(false)
const saving = ref(false)
const problem = ref('')
const open = ref(false)
const draft = ref()
const upload = ref()
const busy = computed(() => loading.value || saving.value || upload.value?.busy)
let editing
let original

function update(data) {
  if (!Array.isArray(data?.entries) || typeof data.version !== 'string') {
    throw new Error('经历数据不完整，请刷新后重试')
  }
  entries.value = data.entries
  version = data.version
  conflict.value = false
  open.value = false
}

async function load() {
  if (busy.value || (open.value && !await canLeave())) return
  loading.value = true
  problem.value = ''
  try {
    update(await request.get(endpoint))
  } catch (error) {
    const message = error.response?.data?.message || error.message || '经历加载失败'
    if (open.value) ElMessage.error(message)
    else problem.value = message
  } finally {
    loading.value = false
  }
}
onMounted(load)

function edit(row) {
  editing = row
  draft.value = row ? { ...row } : {
    date: '', category: filter.value || 'work', title: '', description: '', image: '', link: '', published: false
  }
  original = JSON.stringify(draft.value)
  open.value = true
}

async function canLeave() {
  // 标签首次打开后会一直挂载，后台读取列表不应拦住其他标签的返回。
  if (saving.value || upload.value?.busy || (open.value && loading.value)) return false
  if (!open.value || original === JSON.stringify(draft.value)) return true
  return ElMessageBox.confirm('关闭后会丢失本次修改。', '放弃编辑？', {
    confirmButtonText: '放弃修改', cancelButtonText: '继续编辑'
  }).then(() => true).catch(() => false)
}
async function close() {
  if (await canLeave()) open.value = false
}
onBeforeRouteLeave((to, from) => {
  savePageState(from, { journeyFilter: filter.value })
  return to.path === '/login' || canLeave()
})

// 服务端按月排序，保存成功前保留原列表和编辑内容，避免失败时丢失草稿。
async function persist(rows, message) {
  if (busy.value || conflict.value || problem.value) return
  saving.value = true
  try {
    const changedCategory = open.value && filter.value && filter.value !== draft.value.category
    update(await request.put(endpoint, { entries: rows, version }))
    if (changedCategory) filter.value = ''
    ElMessage.success(message)
  } catch (error) {
    // 时间线整体保存。版本冲突时禁止用旧列表重试，以免覆盖其他页面的草稿状态。
    if (error.response?.status === 409) conflict.value = true
    else ElMessage.error(error.response?.data?.message || error.message || '保存失败，请重试')
  } finally {
    saving.value = false
  }
}
function validAddress(value, image = false) {
  if (/[\s\\<>"{}|^]|%(?![\da-f]{2})/i.test(value)) return false
  if (value.startsWith('/')) {
    if (image) return isCover(value)
    // 只校验路径，查询参数中的编码斜杠不影响站内跳转。
    return !/^\/(?:\/|%2f)|%5c/i.test(value.split(/[?#]/, 1)[0])
  }
  return isPublicLink(value) && !/^https:\/\/[^/?#]*@/.test(value)
}
function save() {
  const row = { ...draft.value }
  if (!row.date) return ElMessage.warning('请选择月份')
  for (const key of ['title', 'description', 'image', 'link']) row[key] = row[key].trim()
  if (!row.title) return ElMessage.warning('请填写标题')
  if (row.image && !validAddress(row.image, true)) return ElMessage.warning('请上传图片或填写 HTTPS 图片地址')
  if (row.link && !validAddress(row.link)) {
    return ElMessage.warning('请填写站内路径或 HTTPS 链接')
  }
  const rows = editing ? entries.value.map(item => item === editing ? row : item) : [...entries.value, row]
  persist(rows, row.published ? '经历已公开' : '已保存为草稿')
}
async function remove(row) {
  const ok = await ElMessageBox.confirm('删除后无法恢复，确定删除「' + row.title + '」吗？', '删除经历', {
    confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning'
  }).catch(() => false)
  if (ok) persist(entries.value.filter(item => item !== row), '经历已删除')
}
</script>

<template>
  <section v-loading="loading || (saving && !open)" class="journey">
    <p v-if="problem" role="alert">经历加载失败，{{ problem }} <el-button text @click="load">重试</el-button></p>
    <p v-else-if="conflict" role="alert">经历已在其他页面更新。<el-button :loading="loading" @click="load">刷新列表</el-button></p>
    <template v-else-if="!loading">
      <header class="page-toolbar">
        <el-select class="toolbar-select" v-model="filter" aria-label="筛选经历类别" placeholder="全部类别">
          <el-option label="全部类别" value="" />
          <el-option v-for="(label, key) in categories" :key="key" :label="label" :value="key" />
        </el-select>
        <span role="status">{{ visible.length }} 条记录</span>
        <el-button type="primary" :icon="Plus" :disabled="entries.length >= limit || saving" @click="edit()">新增经历</el-button>
      </header>
      <p class="hint">仅公开的经历会显示在前台，按月份从近到远排列。已用 {{ entries.length }} / {{ limit }} 条。</p>
      <el-empty v-if="!visible.length" :description="filter ? '这个类别还没有记录' : '还没有记录，添加你的第一段经历吧'" />
      <article v-for="(row, index) in visible" :key="index">
        <div class="summary">
          <p>{{ row.date }}　{{ categories[row.category] }}　<strong v-if="row.published">已公开</strong><span v-else>草稿</span></p>
          <h3>{{ row.title }}</h3>
          <p v-if="row.description" class="excerpt">{{ row.description }}</p>
        </div>
        <div class="row-actions">
          <el-button :disabled="saving" @click="edit(row)">编辑</el-button>
          <el-button :disabled="saving" type="danger" text @click="remove(row)">删除</el-button>
        </div>
      </article>
    </template>
  </section>
  <el-dialog v-model="open" :title="editing ? '编辑经历' : '新增经历'" width="min(580px, 94vw)"
    top="5vh" :before-close="close" :close-on-click-modal="false" append-to-body destroy-on-close>
    <el-form v-if="draft" label-position="top" :disabled="saving || loading" @submit.prevent>
      <div class="fields">
        <el-form-item label="月份" required>
          <el-config-provider :locale="zhCn">
            <el-date-picker v-model="draft.date" type="month" value-format="YYYY-MM" format="YYYY 年 M 月"
              placeholder="选择月份" :editable="false" style="width:100%" />
          </el-config-provider>
        </el-form-item>
        <el-form-item label="类别" required>
          <el-select v-model="draft.category">
            <el-option v-for="(label, key) in categories" :key="key" :label="label" :value="key" />
          </el-select>
        </el-form-item>
      </div>
      <el-form-item label="标题" required>
        <el-input v-model="draft.title" maxlength="80" placeholder="这段时间发生了什么？" />
      </el-form-item>
      <el-form-item label="经历描述">
        <el-input v-model="draft.description" type="textarea" :rows="4" maxlength="2000" show-word-limit />
      </el-form-item>
      <el-form-item label="配图">
        <div class="image-field">
          <el-input v-model="draft.image" maxlength="500" placeholder="上传图片或填写 HTTPS 地址" clearable :disabled="busy" />
          <MediaUpload ref="upload" folder="site" @uploaded="draft.image = $event" />
        </div>
        <span class="hint">图片上传后可通过地址访问，草稿中也请勿上传私人资料。</span>
      </el-form-item>
      <el-form-item label="关联链接">
        <el-input v-model="draft.link" maxlength="500" placeholder="站内路径（如 /projects）或 HTTPS 网址" clearable />
      </el-form-item>
      <el-switch v-model="draft.published" aria-label="公开经历" active-text="公开" inactive-text="草稿" />
    </el-form>
    <template #footer>
      <p v-if="conflict" role="alert">经历已在其他页面更新。请先复制需要保留的内容，刷新后重新编辑。</p>
      <el-button :disabled="busy" @click="close">取消</el-button>
      <el-button v-if="conflict" type="primary" :loading="loading" :disabled="busy" @click="load">刷新列表</el-button>
      <el-button v-else type="primary" :loading="saving" :disabled="busy" @click="save">
        {{ draft?.published ? '保存并公开' : '保存为草稿' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.journey { min-height: 140px; color: var(--ink) }
.page-toolbar { margin: 6px 0 12px }
.toolbar-select { width: 132px }
.page-toolbar .el-button { margin-left: auto }
.page-toolbar span, .hint, .summary p { font-size: 13px; color: var(--quiet) }
.hint { line-height: 1.65; margin: 6px 0 12px }
[role=alert] { color: var(--el-color-danger); text-align: left; margin-bottom: 12px }
article, .image-field { display: flex; align-items: center; width: 100%; gap: 12px }
article { padding: 16px 0; border-top: 1px solid var(--thin); flex-wrap: wrap }
.summary { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere }
.summary h3 { margin: 3px 0; font-size: 16px }
.summary strong { color: var(--note) }
.excerpt { white-space: nowrap; text-overflow: ellipsis; overflow: hidden }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 16px }
.image-field .el-input { min-width: 0; flex: 1 }
@media (max-width: 480px) {
  .fields { display: block }
  .row-actions { margin-left: auto }
}
</style>
