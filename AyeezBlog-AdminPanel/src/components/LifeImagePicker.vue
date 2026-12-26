<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { ElOption, ElPagination, ElSelect } from 'element-plus'
import ListSearch from '@/components/ListSearch.vue'
import request from '@/utils/request'
import { mediaCardUrl } from '@/utils/mediaCardUrl'
import { isLocalImage } from '@/utils/showcase'

const image = defineModel({ type: String, required: true })
const folders = {
  site: '站点', covers: '文章封面', articles: '正文插图', albums: '相册',
  talks: '说说', anime: '追番', links: '友链',
}
const pageSize = 12
const open = ref(false)
const folder = ref('public')
const keyword = ref('')
const page = ref(1)
const loading = ref(false)
const error = ref('')
const result = shallowRef(null)
const failed = ref(new Set())
const grid = ref(null)
let applied = ''
let pending

function cancel() {
  pending?.abort()
}
onBeforeUnmount(cancel)

async function load(number = 1, term = keyword.value.trim()) {
  cancel()
  const controller = pending = new AbortController()
  loading.value = true
  error.value = ''
  page.value = number
  applied = term
  try {
    const data = await request.get('/admin/files', {
      params: { page: number, folder: folder.value === 'public' ? '' : folder.value, publicOnly: true, q: term },
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    const last = Math.max(1, Math.ceil(data.total / pageSize))
    if (number > last) return load(last, term)
    // 文件中心也管理私密图片。只展示公开用途且地址与文件 ID 一致的站内原图。
    const items = data.items.filter(item => Object.hasOwn(folders, item.folder)
      && item.url === '/api/media/images/' + item.id && isLocalImage(item.url))
    failed.value.clear()
    result.value = { items, total: data.total }
    if (grid.value) grid.value.scrollTop = 0
    return data.total
  } catch (e) {
    if (!controller.signal.aborted) {
      error.value = e.response?.status === 404 ? '当前环境未启用文件管理。' : '暂时无法读取文件中心。'
    }
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function choose(file) {
  if (failed.value.delete(file.id)) return
  image.value = file.url
  open.value = false
}
</script>

<template>
  <el-button aria-haspopup="dialog" @click="open = true">从文件中心选择</el-button>
  <el-dialog v-model="open" title="选择本地图片" width="min(820px, 94vw)" top="6vh" append-to-body
    destroy-on-close @open="load()" @close="cancel">
    <ListSearch v-model="keyword" placeholder="按名称或文件 ID 搜索" :maxlength="100"
      :filter="folder" :search="load" :busy="loading" @clear="load()">
      <el-select v-model="folder" class="usage" aria-label="图片用途" @change="load()">
        <el-option label="全部公开图片" value="public" />
        <el-option v-for="(name, id) in folders" :key="id" :label="name" :value="id" />
      </el-select>
    </ListSearch>
    <div v-if="error" role="alert" class="state">
      {{ error }} <el-button text @click="load(page, applied)">重试</el-button>
    </div>
    <p v-else-if="loading && !result" class="state" role="status">正在读取图片…</p>
    <template v-else-if="result">
      <div ref="grid" v-loading="loading" class="gallery" :aria-busy="loading">
        <p v-if="!result.items.length" class="state" role="status">暂无匹配的公开图片</p>
        <button v-for="file in result.items" :key="file.id" type="button" :disabled="loading"
          :aria-pressed="image === file.url" :aria-label="(failed.has(file.id) ? '重试加载' : '选择') + folders[file.folder] + '图片 ' + file.label"
          :title="file.label" @click="choose(file)">
          <span v-if="failed.has(file.id)" class="retry">加载失败，点击重试</span>
          <img v-else :src="mediaCardUrl(file.url) + '&v=' + file.sha.slice(0, 10)" alt="" loading="lazy"
            decoding="async" @error="failed.add(file.id)" />
          <span v-if="image === file.url" class="current">已选</span>
          <span class="label">{{ file.label }}</span>
        </button>
      </div>
      <el-pagination v-if="result.total > pageSize" class="page-pagination" layout="prev, pager, next"
        size="small" :total="result.total" :page-size="pageSize" :current-page="page" :pager-count="5"
        :disabled="loading" @current-change="load($event, applied)" />
    </template>
  </el-dialog>
</template>

<style scoped>
.usage { width: 150px; }
.state { grid-column: 1 / -1; margin: 28px auto; text-align: center; color: var(--quiet); }
.gallery {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  max-height: 54dvh;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 3px;
  margin-top: 16px;
}
.gallery button {
  position: relative;
  padding: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--rule);
  background: var(--paper);
  color: var(--ink);
  cursor: pointer;
}
.gallery button:is(:hover, :focus-visible, [aria-pressed=true]) { border-color: var(--ink); }
.gallery button:focus-visible { outline: 2px solid var(--ink); }
.gallery img, .retry { width: 100%; aspect-ratio: 16 / 9; object-fit: contain; display: block; background: var(--base); }
.retry { display: grid; place-items: center; color: var(--quiet); font-size: 12px; }
.current {
  position: absolute; top: 6px; right: 6px; border-radius: 10px;
  padding: 2px 8px; font-size: 12px; background: var(--ink); color: var(--paper);
}
.label { display: block; padding: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 680px) {
  .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; max-height: 40dvh; }
}
</style>
