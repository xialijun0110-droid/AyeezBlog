<script setup>
import MediaUpload from '@/components/MediaUpload.vue'
import LifeImagePicker from '@/components/LifeImagePicker.vue'
import { mediaCardUrl } from '@/utils/mediaCardUrl'
import resumeLogo from '@resume/../assets/imgs/resume-logo.png'
import { computed, onMounted, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ElInputTag, ElMessage, ElMessageBox, ElSelectV2, ElTabPane, ElTabs } from 'element-plus'
import request from '@/utils/request'
import { getCategoryList, getTagList, getPostList } from '@/api'
import { lists, moveRow, retrospectiveLimit, validateShowcase } from '@/utils/showcase'
import { readPageState, savePageState, vFadeOnChange } from '@/utils/navigation'

const tabs = {
  filters: ['首页与主题', '/'], life: ['代码之外', '/'], cards: ['项目展示', '/projects'], libraries: ['开源清单', '/open-source'],
  columns: ['技术专栏', '/columns'], support: ['支持作者', '/support-me'], reading: ['阅读与相册', '/albums'],
}
const icons = { rocket:'火箭', compass:'指南针', bezier:'钢笔', image:'照片', 'coffee-cup':'咖啡',
  lamp:'台灯', hourglass:'沙漏', battery:'电池', game:'手柄', weather:'天气', resume:'简历小黑猫' }
const iconOptions = Object.entries(icons).map(([value, label]) => ({ value, label }))
const topicFields = { writingTopic:'技术笔记', journalTopic:'生活随笔', projectTopic:'项目手记' }
const switches = {
  filters: { wall:'技术栈和留言滚动区', trail:'鼠标图标拖尾', guestPreview:'本地未接入评论时显示示例留言' },
  libraries: { github:'展示 GitHub 公开原创仓库' },
  reading: { gallery:'自动汇集文章封面到相册', adjacent:'文章底部上一篇和下一篇',
    sharing:'文章、项目与支持页复制链接', authorWork:'关于页的写作主题与近期文章、个人简历的技术文章' },
}
const blog = import.meta.env.DEV ? location.protocol + '//' + location.hostname + ':45173' : ''
const route = useRoute()
function currentTab() {
  const name = readPageState().tab ?? route.query.tab
  return typeof name === 'string' && Object.hasOwn(tabs, name) ? name : 'filters'
}
const tab = ref(currentTab())
watch(() => route.query.tab, () => { tab.value = currentTab() })
const endpoint = '/admin/studio/showcase'
const form = ref(null)
const bannerError = ref(false)
watch(() => form.value?.lifeBanner?.image, () => { bannerError.value = false })
const original = ref('')
const busy = ref(false)
const issue = ref('')
const topics = shallowRef(null)
let topicsLoading = false
const topicError = ref(false)
// 页签只在第一次访问时挂载。隐藏面板保留本页的输入和详情展开状态，离开路由即释放。
const visited = reactive(new Set())
const visibleRows = reactive({})
watch([tab, () => form.value?.[tab.value]?.length], ([panel, size], _, onCleanup) => {
  if (!lists[panel] || size == null) return
  // 初次只创建首行，后续按帧补齐。快速切走时暂停，回来从已挂载的位置继续。
  visibleRows[panel] = Math.min(size, visibleRows[panel] || 1)
  if (visibleRows[panel] >= size) return
  let frame
  function append() {
    visibleRows[panel]++
    if (visibleRows[panel] < size) frame = requestAnimationFrame(append)
  }
  frame = requestAnimationFrame(append)
  onCleanup(() => cancelAnimationFrame(frame))
})
const published = shallowRef([])
let articlesLoaded = false
const articleError = ref('')
const articleLoading = ref(false)
let disposed = false
const articleNames = computed(() => new Map(published.value.map(post => [post.value, post.label])))
async function loadArticles() {
  if (articlesLoaded || articleLoading.value) return
  articleLoading.value = true
  articleError.value = ''
  const rows = []
  try {
    for (let page = 1; ; page++) {
      const result = await getPostList({ page, pageSize: 50, orderBy: 'create_time', orderType: 'desc' })
      if (disposed) return
      for (const { id, title, editing } of result.rows) {
        if (![true, 1, '1'].includes(editing)) rows.push({ value: id, label: title })
      }
      if (!result.rows.length || page * (result.pageSize || 50) >= result.total) break
    }
    published.value = rows
    articlesLoaded = true
  } catch { articleError.value = '文章列表加载失败' }
  finally { articleLoading.value = false }
}

// 插入、移除和排序时，展开的编辑区和上传控件应跟着原条目移动。
const rowKeys = new WeakMap()
const openedEditors = reactive(new WeakSet())
function rowKey(item) {
  if (!rowKeys.has(item)) rowKeys.set(item, Symbol())
  return rowKeys.get(item)
}

function addRow() {
  const row = structuredClone(lists[tab.value].blank)
  if (tab.value === 'cards') {
    row.detail = emptyDetail()
    // 新卡片独立分配链接，复用旧名称和地址时也不会占用原项目链接。
    row.projectKey = crypto.randomUUID?.()
  }
  form.value[tab.value].unshift(row)
  visibleRows[tab.value] = (visibleRows[tab.value] || 0) + 1
}
const channels = { wechat: '微信支付', alipay: '支付宝' }
const codes = ref(null)
let codesLoading = false
const codeError = ref('')
const drafts = ref({})
const contentDirty = computed(() => !!form.value && original.value !== JSON.stringify(form.value))
const codesDirty = computed(() => Object.keys(channels).some(id =>
  drafts.value[id]?.file || drafts.value[id]?.enabled !== Boolean(codes.value?.[id]?.enabled)
) && !!codes.value)
const dirty = computed(() => contentDirty.value || codesDirty.value)
const coverUploads = ref([])
const screenshotUploads = ref([])
const supportUploads = ref([])
const uploading = computed(() =>
  [supportUploads, coverUploads, screenshotUploads].some(group => group.value.some(item => item.busy))
)
function canSwitchTab() {
  if (!uploading.value) return true
  ElMessage.warning('图片正在上传，请完成后再切换')
  return false
}

function releasePreviews() {
  for (const item of Object.values(drafts.value)) {
    if (item.file) URL.revokeObjectURL(item.image)
  }
}
onBeforeUnmount(() => {
  disposed = true
  releasePreviews()
})

function resetCodes(value) {
  releasePreviews()
  codes.value = value
  drafts.value = Object.fromEntries(Object.keys(channels).map(id => [id, {
    enabled: Boolean(value[id]?.enabled), image: value[id]?.image, file: null,
  }]))
}
async function loadCodes() {
  if (codes.value || codesLoading) return
  codesLoading = true
  codeError.value = ''
  try { resetCodes(await request.get('/admin/studio/support-codes')) }
  catch (e) { codeError.value = e.message || '收款码读取失败' }
  finally { codesLoading = false }
}
function chooseImage(id, event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  if (!['image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 1024 * 1024) {
    return ElMessage.warning('请选择 1 MB 以内的 JPG 或 PNG 图片')
  }
  const item = drafts.value[id]
  if (item.file) URL.revokeObjectURL(item.image)
  item.file = file
  item.image = URL.createObjectURL(file)
  issue.value = ''
}
async function saveCodes() {
  const data = new FormData()
  if (contentDirty.value) data.append('showcase', new Blob([JSON.stringify(form.value)], { type: 'application/json' }))
  data.append('version', codes.value.version)
  for (const [id, item] of Object.entries(drafts.value)) {
    data.append(id + 'Enabled', String(item.enabled))
    if (item.file) data.append(id, item.file)
  }
  const result = await request.post(endpoint, data)
  resetCodes(result)
  // 联合保存仅返回收款码。浏览器不支持 randomUUID 时需回读后端补齐的标识。
  const needsKeys = contentDirty.value && form.value.cards.some(item => !item.projectKey)
  accept(needsKeys ? await request.get(endpoint) : form.value)
}
const emptyDetail = () => ({ overview:'', architecture:'', retrospective:'', changes:'', status:'', screenshots:[] })
function accept(value) {
  value.columns ??= []
  for (const item of value.cards) {
    item.detail = { ...emptyDetail(), ...item.detail }
  }
  form.value = value
  original.value = JSON.stringify(value)
}
async function load() {
  busy.value = true
  issue.value = ''
  try { accept(await request.get(endpoint)) }
  catch (error) { issue.value = error.message || '读取失败' }
  finally { busy.value = false }
}
async function loadTopics() {
  if (topics.value || topicsLoading) return
  topicsLoading = true
  topicError.value = false
  try {
    const results = await Promise.all([getCategoryList(), getTagList()])
    topics.value = [...new Set(results.flat().map(x => x.name).filter(Boolean))].map(value => ({ value, label: value }))
  } catch { topicError.value = true }
  finally { topicsLoading = false }
}
async function save() {
  if (!dirty.value || busy.value || uploading.value) return
  const invalid = validateShowcase(form.value)
  if (invalid) {
    tab.value = invalid[0]
    issue.value = invalid[1]
    ElMessage.warning(issue.value)
    return
  }
  busy.value = true
  issue.value = ''
  try {
    if (codesDirty.value) await saveCodes()
    else accept(await request.put(endpoint, form.value))
    ElMessage.success('前台内容已保存，刷新前台即可查看')
  } catch (error) {
    if (codesDirty.value) tab.value = 'support'
    issue.value = error.response?.data?.message || error.message || '保存失败'
    ElMessage.error(issue.value)
  } finally { busy.value = false }
}
function discard() {
  if (codes.value) resetCodes(codes.value)
  accept(JSON.parse(original.value))
  issue.value = ''
}
async function confirmLeave() {
  if (busy.value) return !dirty.value
  if (!dirty.value && !uploading.value) return true
  const message = uploading.value ? '图片正在上传，离开将丢失上传结果和未保存的修改。' : '前台内容尚未保存，离开会丢失本次改动。'
  return ElMessageBox.confirm(message, '离开页面',
    { confirmButtonText:'放弃并离开', cancelButtonText:'继续编辑' }).then(() => true, () => false)
}
onBeforeRouteLeave((to, from) => {
  if (to.name === 'Login') return true
  savePageState(from, { tab: tab.value })
  return confirmLeave()
})
onMounted(load)
watch(tab, value => {
  visited.add(value)
  savePageState(route, { tab: value })
  if (value === 'filters') loadTopics()
  if (value === 'columns') loadArticles()
  if (value === 'support') loadCodes()
}, { immediate: true })
</script>

<template>
  <section class="page-card showcase" v-loading="busy && !!form">
    <header>
      <h1>前台内容</h1>
      <a class="visit" :href="blog + tabs[tab][1]" target="_blank" rel="noopener">查看前台 ↗</a>
    </header>
    <el-tabs v-model="tab" :before-leave="canSwitchTab">
      <el-tab-pane v-for="([name],id) in tabs" :key="id" :label="name" :name="id" />
    </el-tabs>
    <p v-if="busy && !form" role="status">正在读取…</p>
    <p v-if="issue" role="alert">{{ issue }} <el-button v-if="!form" text @click="load">重新加载</el-button></p>
    <el-form v-fade-on-change="tab" v-if="form" label-position="top" @submit.prevent>
      <div v-for="panel in visited" :key="panel" v-show="panel === tab">
        <el-checkbox-group v-if="switches[panel]" v-model="form.sections" class="toggles">
          <el-checkbox v-for="(label,id) in switches[panel]" :value="id" :key="id">{{ label }}</el-checkbox>
        </el-checkbox-group>
        <template v-if="panel === 'filters'">
          <h2>栏目与文章的对应关系</h2>
          <p>按分类或标签的完整名称匹配已发布文章。可从下拉列表选择，也可以输入新主题后按回车。</p>
          <p v-if="topicError" role="alert">主题列表加载失败，仍可手动输入。<el-button text @click="loadTopics">重试</el-button></p>
          <div class="topics">
            <el-form-item v-for="(label,id) in topicFields" :key="id" :label="label">
              <el-select-v2 v-model="form[id]" :options="topics || []" :persistent="false"
                filterable allow-create default-first-option placeholder="选择或输入主题" />
            </el-form-item>
          </div>
          <p>首页「全部」和「推荐」固定显示。下方单独设置其余筛选按钮及顺序。</p>
          <p><router-link to="/category">分类管理</router-link> · <router-link to="/tag">标签管理</router-link> · <router-link to="/article">文章与推荐</router-link></p>
        </template>
        <template v-if="panel === 'life'">
          <template v-if="form.lifeBanner">
            <h2>首页横幅</h2>
            <p>显示在近期文章下方。更换图片只影响这块横幅，建议选择宽幅照片。</p>
            <div class="life-editor">
              <div>
                <el-form-item label="横幅标题" required>
                  <el-input v-model="form.lifeBanner.title" maxlength="24" show-word-limit />
                </el-form-item>
                <el-form-item label="横幅说明（可选）">
                  <el-input v-model="form.lifeBanner.description" type="textarea" :autosize="{ minRows: 3, maxRows: 6 }"
                    maxlength="80" show-word-limit placeholder="留空则不显示说明" />
                </el-form-item>
                <div class="life-actions">
                  <LifeImagePicker v-model="form.lifeBanner.image" />
                  <el-button v-if="form.lifeBanner.image" text @click="form.lifeBanner.image = ''">移除背景图</el-button>
                </div>
                <p v-if="bannerError" role="alert">
                  图片无法加载，请重新选择或移除背景图。
                  <el-button text @click="bannerError = false">重试</el-button>
                </p>
                <p v-else-if="!form.lifeBanner.image">未选择图片，首页将使用纯色背景。</p>
              </div>
              <div class="life-preview" role="group" aria-label="首页横幅预览">
                <img v-if="form.lifeBanner.image && !bannerError" :key="form.lifeBanner.image"
                  :src="mediaCardUrl(form.lifeBanner.image)" alt="" @error="bannerError = true" />
                <div class="life-copy">
                  <strong>{{ form.lifeBanner.title.trim() }}</strong>
                  <span v-if="form.lifeBanner.description.trim()">{{ form.lifeBanner.description.trim() }}</span>
                </div>
              </div>
            </div>
          </template>
          <p v-else role="alert">当前后端尚未提供首页横幅设置，请更新后端后刷新。</p>
        </template>
        <template v-if="panel === 'cards'">
          <el-form-item label="项目分组标题"><el-input v-model="form.projectHeading" maxlength="40" /></el-form-item>
          <p>演示地址支持站内路径或 HTTPS 链接。展示中的内容对访客公开，请勿填写私有仓库地址或密钥。关闭封面相册后，指向该画廊的卡片自动隐藏。</p>
        </template>
        <template v-if="panel === 'libraries'">
          <p>通过「项目展示」勾选的卡片将单独显示在「精选项目」，不计入 GitHub 统计。下方维护搭建本站用到的开源项目。个人仓库由 <router-link to="/studio">站点配置中心</router-link> 的 GitHub 账号自动同步。</p>
        </template>
        <template v-if="panel === 'columns'">
          <p>未创建专栏时，自动按发布时间收录「{{ form.writingTopic }}」主题文章。创建后按下方目录显示，草稿、已下线文章和空专栏会自动隐藏。</p>
          <p v-if="articleError" role="alert">{{ articleError }} <el-button link @click="loadArticles">重试</el-button></p>
        </template>
        <template v-if="lists[panel]">
          <div class="title">
            <h2>{{ lists[panel].title }} <small>{{ form[panel].length }} / {{ lists[panel].max }}</small></h2>
            <el-button :disabled="form[panel].length >= lists[panel].max" @click="addRow">＋ 新增{{ lists[panel].title }}</el-button>
          </div>
          <p v-if="!form[panel].length">尚未添加{{ lists[panel].title }}。</p>
          <article v-for="(item,i) in form[panel].slice(0, visibleRows[panel])" :key="rowKey(item)">
            <div class="tools">
              <small>{{ String(i+1).padStart(2,'0') }}</small>
              <el-switch v-if="panel !== 'filters'" v-model="item.visible" active-text="展示" />
              <div class="order">
                <el-button link :disabled="!i" @click="moveRow(form[panel],i,-1)">上移</el-button>
                <el-button link :disabled="i===form[panel].length-1" @click="moveRow(form[panel],i,1)">下移</el-button>
                <el-button link type="danger" :disabled="uploading" @click="form[panel].splice(i,1)">移除</el-button>
              </div>
            </div>
            <div class="fields" v-if="panel === 'filters'">
              <el-input aria-label="筛选名称" v-model="item.label" maxlength="24" placeholder="按钮名称" />
              <el-select-v2 aria-label="匹配主题" v-model="item.topic" :options="topics || []" :persistent="false"
                filterable allow-create default-first-option placeholder="匹配分类或标签" />
            </div>
            <template v-else-if="panel === 'columns'">
              <div class="fields">
                <el-input v-model="item.name" maxlength="60" aria-label="专栏名称" placeholder="专栏名称" />
                <el-input v-model="item.slug" maxlength="48" aria-label="专栏标识" placeholder="固定标识，如 spring-boot，发布后请勿修改" />
              </div>
              <el-input v-model="item.description" maxlength="240" placeholder="专栏简介" aria-label="专栏简介" />
              <el-select-v2 v-model="item.posts" multiple filterable collapse-tags :loading="articleLoading"
                :options="published" :multiple-limit="100" placeholder="搜索并选择已发布文章" aria-label="章节文章" />
              <div class="tools" v-for="(post,j) in item.posts" :key="post">
                <span>{{ j+1 }}. {{ articleNames.get(post) || post }}</span>
                <div class="order">
                  <el-button link :disabled="!j" @click="moveRow(item.posts,j,-1)">上移</el-button>
                  <el-button link :disabled="j===item.posts.length-1" @click="moveRow(item.posts,j,1)">下移</el-button>
                  <el-button link type="danger" @click="item.posts.splice(j,1)">移除</el-button>
                </div>
              </div>
            </template>
            <template v-else>
              <div class="fields">
                <el-input aria-label="项目名称" v-model="item.name" maxlength="60" placeholder="项目名称" />
                <el-input v-if="panel === 'libraries'" aria-label="仓库路径" v-model="item.repo" maxlength="150" placeholder="GitHub 用户名/仓库名" />
                <el-input v-else aria-label="项目演示地址" v-model="item.path" maxlength="500" placeholder="演示地址，如 /archive 或 https://…" />
              </div>
              <div :class="{fields:panel==='cards'}">
                <el-select-v2 v-if="panel==='cards'" v-model="item.icon" aria-label="项目图标" :options="iconOptions" :persistent="false">
                  <template #prefix><img :src="item.icon === 'resume' ? resumeLogo : blog + '/trail/design/' + item.icon + '.png'" alt=""></template>
                </el-select-v2>
                <el-input aria-label="项目简介" v-model="item.description" maxlength="240" placeholder="一句话介绍项目" />
              </div>
              <template v-if="panel === 'cards'">
                <div v-if="item.icon === 'resume' || item.action != null || item.tags" class="fields">
                  <el-input v-model="item.action" maxlength="4" aria-label="按钮文案" placeholder="按钮文案，最多 4 字" />
                  <el-input-tag v-model="item.tags" :max="8" :maxlength="24" save-on-blur
                    aria-label="功能标签" placeholder="输入功能标签后按回车，最多 8 个" />
                </div>
                <div class="fields">
                  <MediaUpload ref="coverUploads" folder="site" label="上传项目封面" @uploaded="item.cover = $event" />
                  <el-input v-model="item.cover" clearable maxlength="500" aria-label="项目封面" placeholder="HTTPS 封面地址，留空使用原动效或图标" />
                </div>
                <div class="fields">
                  <el-checkbox v-model="item.onOpenSource">同时在开源页展示</el-checkbox>
                  <el-input-tag v-model="item.techStack" :max="8" :maxlength="24" save-on-blur
                    aria-label="技术栈" placeholder="输入技术栈后按回车，最多 8 个" />
                </div>
                <details class="editor" @toggle="$event.currentTarget.open && openedEditors.add(item)">
                  <summary>项目详情与截图</summary>
                  <template v-if="openedEditors.has(item)">
                    <el-input v-model="item.detail.status" maxlength="16" placeholder="维护状态（可选）" aria-label="维护状态" />
                    <el-input v-model="item.detail.overview" type="textarea" :rows="3" maxlength="2000" placeholder="关于项目，留空沿用简介" aria-label="关于项目" />
                    <el-input v-model="item.detail.architecture" type="textarea" :rows="3" maxlength="4000" placeholder="技术架构" aria-label="技术架构" />
                    <p class="review-guide">项目复盘（可选，留空不展示）</p>
                    <el-input v-model="item.detail.retrospective" type="textarea" :rows="5" :maxlength="retrospectiveLimit"
                      show-word-limit aria-label="项目复盘" placeholder="项目背景是什么？你负责哪部分？为什么选择这套技术方案？用什么数据或实例验证了结果？回头看，哪些地方可以改进？" />
                    <el-input v-model="item.detail.changes" type="textarea" :rows="3" maxlength="4000" placeholder="更新日志，本站项目留空使用站点日志" aria-label="更新日志" />
                    <MediaUpload v-if="item.detail.screenshots.length < 6" ref="screenshotUploads" folder="site" label="添加展示截图"
                      @uploaded="src => { if (!item.detail.screenshots.includes(src)) item.detail.screenshots.push(src) }" />
                    <div v-for="(src,j) in item.detail.screenshots" :key="src" class="tools">
                      <img :src="src" alt="项目截图" width="100" loading="lazy" decoding="async" />
                      <el-button link type="danger" @click="item.detail.screenshots.splice(j,1)">移除</el-button>
                    </div>
                  </template>
                </details>
              </template>
            </template>
          </article>
          <div v-if="visibleRows[panel] < form[panel].length" aria-hidden="true" class="row-placeholder"
            :class="panel" :style="{ '--pending': form[panel].length - visibleRows[panel] }"></div>
        </template>
        <template v-if="panel === 'support'">
          <el-form-item label="支持页介绍"><el-input type="textarea" :rows="3" maxlength="500" v-model="form.supportText" /></el-form-item>
          <div class="fields">
            <el-form-item label="链接名称（可选）"><el-input v-model="form.supportLabel" maxlength="40" /></el-form-item>
            <el-form-item label="外部链接"><el-input v-model="form.supportUrl" maxlength="500" placeholder="https://…" /></el-form-item>
          </div>
          <h2>收款码</h2>
          <p>上传微信支付或支付宝的标准收款二维码，单张 JPG、PNG 不超过 1 MB。保存后生效，关闭展示会保留已上传的图片。</p>
          <p v-if="codeError" role="alert">{{ codeError }} <el-button text @click="loadCodes">重试</el-button></p>
          <div v-else-if="codes" class="channels">
            <article v-for="(name,id) in channels" :key="id">
              <div class="tools">
                <strong>{{ name }}</strong>
                <el-switch v-model="drafts[id].enabled" :aria-label="'展示' + name + '收款码'"
                  :disabled="!drafts[id].image" :active-text="drafts[id].enabled ? '已开启' : '已关闭'" />
              </div>
              <div class="preview">
                <img v-if="drafts[id].image" :src="drafts[id].image" :alt="name + '收款码预览'">
                <span v-else>暂未上传</span>
              </div>
              <div class="actions">
                <small>{{ drafts[id].file ? '待保存' : codes[id] ? '已上传' : '请先选择图片' }}</small>
                <input :id="'upload-' + id" class="picker" type="file" accept="image/jpeg,image/png"
                  :aria-label="'上传' + name + '收款码'" @change="chooseImage(id, $event)">
                <label :for="'upload-' + id">{{ drafts[id].file || codes[id] ? '更换图片' : '上传图片' }}</label>
              </div>
            </article>
          </div>
          <p v-else>正在读取收款码…</p>
          <el-form-item label="支持图片或二维码（可选）"><MediaUpload ref="supportUploads" folder="site" @uploaded="form.supportImage = $event" />
            <el-input v-model="form.supportImage" maxlength="500" placeholder="https://…" /></el-form-item>
          <p>此图片单独展示，不受上方开关控制。图片和链接保存后对访客公开。请勿填写私有地址、密钥或临时授权链接。此页只展示信息，不处理支付。</p>
        </template>
        <template v-if="panel === 'reading'">
          <h2>内容来源</h2>
          <p>归档、全文检索和封面画廊来自 <router-link to="/article">已发布文章</router-link>，更换封面后同步更新。普通相册仍在 <router-link to="/albums">相册管理</router-link> 编辑。</p>
          <p>生活随笔同时展示匹配主题的文章和 <router-link to="/talk">说说</router-link>。个人简介、项目案例、评论地址及访客 AI 权限在 <router-link to="/studio">站点配置中心</router-link> 管理。</p>
        </template>
      </div>
      <footer>
        <span>{{ dirty ? '有未保存的更改' : '已与后台同步' }}</span>
        <el-button :disabled="!dirty || uploading" @click="discard">撤销更改</el-button>
        <el-button type="primary" :disabled="!dirty || uploading" @click="save">保存全部设置</el-button>
      </footer>
    </el-form>
  </section>
</template>

<style scoped>
.editor img{width:120px;height:64px;object-fit:cover;border-radius:5px}
.editor summary{cursor:pointer;font-weight:600}
.editor > *{margin-top:10px}
.review-guide{margin-bottom:0}
.tools > span{overflow-wrap:anywhere}
.showcase{color:var(--ink);min-width:0}
header,.title,.tools,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
header{margin-bottom:12px}
h2{font-size:17px;font-weight:600}
.title{margin:16px 0 10px}
small,footer span{font:12px var(--mono);color:var(--quiet)}
p,.visit{font-size:14px;color:var(--quiet)}
p{margin:6px 0 12px}
.visit{text-underline-offset:3px;font-size:13px}
.visit:hover{color:var(--note)}
p a{color:var(--ink);text-underline-offset:4px}
[role=alert]{color:var(--el-color-danger)}
.toggles{display:flex;flex-wrap:wrap;gap:6px 22px;border-bottom:1px dashed var(--rule);padding-bottom:10px;margin:0 0 12px}
.toggles :deep(.el-checkbox){margin:0;white-space:normal;height:auto;min-height:32px}
.fields,.topics{display:grid;gap:12px;grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
.topics{grid-template-columns:repeat(3,minmax(0,1fr))}
.row-placeholder{--row:152px;height:calc(var(--pending) * var(--row));background:repeating-linear-gradient(var(--wash) 0 calc(var(--row) - 12px),transparent 0 var(--row));border-radius:var(--card-radius)}
.row-placeholder.cards{--row:268px}
.row-placeholder.filters{--row:100px}
@media(max-width:640px){
  .row-placeholder.cards{--row:432px}
  .row-placeholder.filters{--row:136px}
}
article{border:1px solid var(--rule);padding:var(--panel-padding);border-radius:var(--card-radius);margin-bottom:12px}
.tools{margin-bottom:8px}
.order{margin-left:auto}
.fields+.fields,.fields+div{margin-top:10px}
img{height:24px;width:24px;object-fit:contain}
footer{position:sticky;bottom:0;padding:10px 0;border-top:1px solid var(--rule);background:var(--base);justify-content:flex-end;z-index:2;margin-top:12px}
footer span{margin-right:auto}
footer .el-button{margin:0}
.channels{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));margin:12px 0}
.channels article{margin:0}
.preview{height:220px;display:grid;place-items:center;border-radius:8px;background:var(--wash);color:var(--quiet)}
.preview img{height:200px;width:100%;object-fit:contain}
.life-editor{display:grid;grid-template-columns:minmax(260px,2fr) minmax(0,3fr);gap:24px;align-items:center}
.life-editor :deep(.el-textarea__inner){padding-bottom:24px}
.life-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.life-actions .el-button{margin:0}
.life-preview{
  position:relative;isolation:isolate;overflow:clip;display:flex;flex-direction:column;justify-content:flex-end;
  min-height:224px;border-radius:16px;background:#172c35;color:#fff;overflow-wrap:anywhere
}
.life-preview img{position:absolute;z-index:-2;left:-1%;top:-1.5%;width:104%;height:104.5%;object-fit:cover;object-position:74% 30%}
.life-copy{position:relative;display:grid;gap:8px;align-self:flex-start;padding:24px;text-shadow:0 1px 3px #0005}
.life-copy::before{
  content:'';position:absolute;z-index:-1;inset:-50px -70px 0 0;
  background:linear-gradient(transparent,rgba(4,13,17,.57) 60px,rgba(4,13,17,.74));
  mask-image:linear-gradient(to left,transparent,#000 80px)
}
.life-preview strong{font-size:24px;line-height:1.3}
.life-preview span{font-size:14px;line-height:1.6}
@media(max-width:900px){.life-editor{grid-template-columns:minmax(0,1fr);gap:18px}}
.actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px}
.picker{position:absolute;clip-path:inset(50%);width:1px;height:1px}
.actions label{cursor:pointer;border:1px solid var(--rule);border-radius:8px;padding:6px 13px;font-size:14px}
.picker:focus-visible+label,.actions label:hover{outline:2px solid var(--ink)}
@media(max-width:640px){.fields,.topics,.channels{grid-template-columns:minmax(0,1fr);gap:8px}.topics :deep(.el-form-item){margin:0}.order :deep(.el-button){margin-left:4px}footer span{width:100%}}
</style>
