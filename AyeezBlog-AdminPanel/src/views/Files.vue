<script setup>
import ListSearch from '@/components/ListSearch.vue'
import { onMounted, onBeforeUnmount, ref, computed } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { readPageState, savePageState } from '@/utils/navigation'
import { ElImage, ElMessage, ElMessageBox, ElOption, ElPagination, ElSelect } from 'element-plus'
import { Lock, Refresh, CopyDocument } from '@element-plus/icons-vue'
import request from '@/utils/request'
import MediaUpload from '@/components/MediaUpload.vue'

const folders = {
  covers: '文章封面',
  articles: '正文插图',
  albums: '相册',
  talks: '说说',
  site: '站点',
  anime: '追番',
  links: '友链',
  avatars: '用户头像',
  backgrounds: '主页背景',
  wechat: '微信收款码',
  alipay: '支付宝收款码',
}
const saved = readPageState()
const destination = ref('covers'),
  folder = ref(saved.folder || ''),
  q = ref(saved.q || ''),
  page = ref(saved.page || 1)
let applied = saved.applied || ''
const result = ref(null),
  loading = ref(false),
  error = ref(''),
  pending = ref(''),
  deleting = ref('')
const replacement = ref(null),
  picker = ref(null)
const readable = (n) => (n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB')
const stats = computed(() =>
  result.value
    ? [
        ['登记图片', result.value.count + ' 张'],
        ['原图总量', readable(result.value.bytes)],
        ['已备份到七牛', result.value.synced + ' 张'],
        ['未备份', result.value.count - result.value.synced + ' 张'],
      ]
    : [],
)
let sequence = 0
function changePage(value) {
  page.value = value
  load(false, applied)
}
async function load(first = false, term = q.value.trim()) {
  const ticket = ++sequence
  if (first) page.value = 1
  loading.value = true
  error.value = ''
  try {
    const data = await request.get('/admin/files', {
      params: { page: page.value, folder: folder.value, q: term },
    })
    if (ticket !== sequence) return
    const lastPage = Math.max(1, Math.ceil(data.total / 12))
    if (page.value > lastPage) {
      page.value = lastPage
      return load(false, term)
    }
    applied = term
    result.value = data
    return data.total
  } catch (e) {
    if (ticket === sequence)
      error.value =
        e.response?.status === 404 ? '本环境尚未启用文件管理，请检查服务配置。' : '文件读取失败，请稍后重试。'
  } finally {
    if (ticket === sequence) loading.value = false
  }
}
async function run(id, action, message) {
  if (pending.value) return
  pending.value = id
  try {
    await action()
    ElMessage.success(message)
    await load()
  } catch (e) {
    ElMessage.error(e.message || '操作失败，请重试')
  } finally {
    pending.value = ''
  }
}
function mode() {
  const cloud = !result.value.cloud
  run(
    'mode',
    () => request.post('/admin/files/mode', null, { params: { cloud } }),
    cloud ? '新图片将先存到本地，再自动备份到七牛' : '新图片将仅保存在本地',
  )
}
function sync(row) {
  run(
    row.id,
    () => request.post('/admin/files/' + row.id + '/sync'),
    row.uploaded ? '七牛备份校验通过' : '已备份到七牛并校验通过',
  )
}
function checkDrafts(id) {
  // 文章编辑器的未提交草稿仅存于当前浏览器，服务端无法检测。
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith('ayeez.draft.v1.') && localStorage.getItem(key)?.toLowerCase().includes(id))
      throw new Error('当前浏览器的文章草稿仍引用这张图片，请先处理草稿')
  }
}
async function removeFile(row) {
  if (pending.value || !row.url) return
  pending.value = deleting.value = row.id
  const path = '/admin/files/' + row.id
  let submitted = false
  try {
    checkDrafts(row.id)
    const { references, version, backedUp } = await request.get(path + '/references', { params: { sha: row.sha } })
    if (references.length) {
      await ElMessageBox.alert('请先移除以下引用：' + references.join('、'), '图片仍在使用', { type: 'warning' })
      return
    }
    const scope = backedUp ? '本地原图、缩略图和七牛备份' : '本地原图和缩略图'
    await ElMessageBox.confirm(
      '未发现已保存的引用。将永久删除' + scope + '，无法撤销。请确认其他设备的草稿或外部页面没有使用此图。',
      '删除「' + row.label + '」？',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
    )
    checkDrafts(row.id)
    submitted = true
    await request.delete(path, { params: { version } })
    ElMessage.success('已删除' + scope)
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || '删除未完成，请刷新后重试')
  } finally {
    if (submitted) await load()
    pending.value = deleting.value = ''
  }
}
async function copy(row) {
  try {
    await navigator.clipboard.writeText(row.url)
    ElMessage.success('已复制站内图片地址')
  } catch {
    await ElMessageBox.alert(row.url, '复制站内地址')
  }
}
function choose(row) {
  replacement.value = row
  picker.value.click()
}
async function replace(e) {
  const file = e.target.files[0],
    row = replacement.value
  e.target.value = ''
  if (!file || !row) return
  if (file.size > 8388608 || !['image/jpeg', 'image/png'].includes(file.type))
    return ElMessage.warning('请上传 8 MB 以内的 PNG 或 JPG')
  try {
    await ElMessageBox.confirm(
      '所有引用这张图片的位置都会更新，链接保持不变。',
      '确认替换「' + row.label + '」？',
      { confirmButtonText: '替换', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  const data = new FormData()
  data.append('file', file)
  data.append('sha', row.sha)
  run(row.id, () => request.post('/admin/files/' + row.id + '/replace', data), '图片已更换')
}
function uploaded() {
  folder.value = ''
  q.value = ''
  load(true)
  ElMessage.success('图片已保存到本地')
}
onMounted(() => load(false, applied))
onBeforeRouteLeave((_, from) => {
  savePageState(from, { folder: folder.value, q: q.value, applied, page: page.value })
})
onBeforeUnmount(() => { sequence++ })
</script>
<template>
  <section class="files" :aria-busy="loading">
    <header>
      <div>
        <small>STUDIO / MEDIA</small>
        <h2>文件管理中心</h2>
      </div>
      <el-button :icon="Refresh" :loading="loading" @click="load()">刷新</el-button>
    </header>
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <el-skeleton v-else-if="!result" :rows="6" />
    <template v-else>
      <div class="stats">
        <div v-for="[label, value] in stats" :key="label">
          <span>{{ label }}</span
          ><strong>{{ value }}</strong>
        </div>
      </div>
      <div class="storage">
        <div>
          <b>{{ result.bucket || '未指定空间' }} · {{ result.configured ? '密钥已配置' : '待配置密钥' }}</b>
          <p>仅显示博客登记的文件。新图先存本地，备份失败可点「同步七牛」重试。</p>
          <p>
            同步和校验会从七牛下载原图，可能消耗流量。
            <template v-if="result.configured && !result.synced && !result.cloud">请先手动同步一张图片，再开启自动备份。</template>
          </p>
        </div>
        <el-switch
          :model-value="result.cloud"
          :disabled="!!pending || (!result.cloud && (!result.configured || !result.synced))"
          @change="mode"
          active-text="自动备份到七牛"
          inactive-text="仅存本地"
        />
      </div>
      <div class="toolbar">
        <ListSearch v-model="q" placeholder="按名称或文件 ID 搜索" :maxlength="100" :filter="folder"
          :search="() => load(true)" :busy="loading" @clear="load(true)">
          <el-select v-model="folder" placeholder="全部用途" aria-label="全部用途" clearable @change="load(true)">
            <el-option v-for="(title, key) in folders" :key="key" :value="key" :label="title" />
          </el-select>
        </ListSearch>
        <div class="upload">
          <el-select v-model="destination" aria-label="上传用途"
            ><el-option
              v-for="key in ['covers', 'articles', 'albums', 'talks', 'site', 'anime', 'links']"
              :key="key"
              :value="key"
              :label="folders[key]"
          /></el-select>
          <MediaUpload :folder="destination" label="上传图片" @uploaded="uploaded" />
        </div>
      </div>
      <input ref="picker" hidden type="file" accept="image/png,image/jpeg" @change="replace" />
      <el-empty v-if="!result.items.length" description="暂无匹配的图片" />
      <div class="gallery" :inert="loading">
        <article v-for="item in result.items" :key="item.id">
          <el-image
            v-if="item.url"
            :key="item.sha"
            :src="item.url + '?size=card&v=' + item.sha.slice(0, 10)"
            :preview-src-list="[item.url]"
            preview-teleported
            fit="contain"
            loading="lazy"
            :alt="item.label"
          />
          <div v-else class="private">
            <el-icon><Lock /></el-icon
            >{{
              item.folder === 'wechat' || item.folder === 'alipay'
                ? '请到前台内容管理收款码'
                : '仅在个人资料权限内展示'
            }}
          </div>
          <div class="info">
            <div class="line">
              <b>{{ folders[item.folder] }}</b
              ><span :class="{ synced: item.uploaded }">{{ item.uploaded ? '七牛已备份' : '未备份' }}</span>
            </div>
            <div class="name" :title="item.id">{{ item.label }}</div>
            <p>{{ readable(item.size) }} · {{ item.updated.slice(0, 16) }}</p>
            <div class="actions">
              <el-button v-if="item.url" text :icon="CopyDocument" @click="copy(item)">链接</el-button>
              <el-button v-if="item.url" text :disabled="!!pending" @click="choose(item)">替换</el-button>
              <el-button
                text
                :disabled="!result.configured || !!pending"
                :loading="pending === item.id && !deleting"
                @click="sync(item)"
                >{{ item.uploaded ? '校验' : '同步七牛' }}</el-button
              >
              <el-button
                v-if="item.url"
                text
                type="danger"
                :disabled="!!pending"
                :loading="deleting === item.id"
                @click="removeFile(item)"
              >删除</el-button>
            </div>
          </div>
        </article>
      </div>
      <el-pagination
        v-if="result.total > 12"
        layout="prev, pager, next"
        :page-size="12"
        :total="result.total"
        :pager-count="5"
        class="page-pagination"
        :current-page="page"
        @current-change="changePage"
      />
    </template>
  </section>
</template>
<style scoped>
.files {
  color: var(--ink);
  min-height: 220px;
  max-width: 1280px;
  margin: auto;
}
header,
.line,
.storage,
.toolbar,
.upload,
.actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
small,
.name {
  font:
    12px ui-monospace,
    monospace;
}
h2 {
  margin: 5px 0;
  font-size: 24px;
}
.stats,
.gallery {
  display: grid;
  gap: 14px;
  margin: 20px 0;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.stats div,
article,
.storage {
  background: var(--paper);
  border: 1px solid var(--rule);
  border-radius: 15px;
  overflow: hidden;
}
.stats div,
.storage,
.info {
  padding: 16px;
}
.stats strong {
  display: block;
  font-size: 21px;
  margin-top: 6px;
}
span,
p,
small,
.private {
  font-size: 12px;
  color: var(--quiet);
}
p {
  margin: 6px 0 0;
}
.toolbar {
  margin: 20px 0;
  justify-content: flex-start;
}
.toolbar .el-select {
  width: 128px;
}
.upload {
  margin-left: auto;
}
.gallery {
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
}
.el-image,
.private {
  width: 100%;
  height: 150px;
  display: flex;
  background: var(--base);
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.private {
  flex-direction: column;
}
.private .el-icon {
  font-size: 22px;
}
.name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin-top: 10px;
}
.synced {
  color: var(--ink);
  border-bottom: 3px solid var(--spot, #ffda51);
}
.actions {
  border-top: 1px dashed var(--rule);
  padding-top: 8px;
  margin-top: 14px;
  gap: 4px;
}
.actions .el-button {
  margin: 0;
  padding: 5px;
}
@media (max-width: 730px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .upload {
    margin: 0;
  }
  .storage {
    align-items: flex-start;
  }
}
</style>
