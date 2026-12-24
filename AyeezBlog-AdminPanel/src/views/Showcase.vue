<script setup>
import MediaUpload from '@/components/MediaUpload.vue'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/utils/request'
import { getCategoryList, getTagList } from '@/api'
import { lists, moveRow, validateShowcase } from '@/utils/showcase'

const tabs = {
  filters: ['首页与主题', '/'], cards: ['项目展示', '/projects'], libraries: ['开源清单', '/open-source'],
  support: ['支持作者', '/support-me'], reading: ['阅读与相册', '/albums'],
}
const icons = { rocket:'火箭', compass:'指南针', bezier:'钢笔', image:'照片', 'coffee-cup':'咖啡',
  lamp:'台灯', hourglass:'沙漏', battery:'电池', game:'手柄', weather:'天气' }
const topicFields = { writingTopic:'技术笔记', journalTopic:'生活随笔', projectTopic:'项目手记' }
const switches = {
  filters: { wall:'技术栈和留言滚动区', trail:'鼠标图标拖尾', guestPreview:'本地未接入评论时显示示例留言' },
  libraries: { github:'展示 GitHub 公开原创仓库' },
  reading: { gallery:'自动汇集文章封面到相册', adjacent:'文章底部上一篇和下一篇',
    sharing:'文章与支持页复制链接', authorWork:'关于与简历页的写作主题和近期作品', print:'简历打印与保存 PDF 按钮' },
}
const blog = import.meta.env.DEV ? location.protocol + '//' + location.hostname + ':45173' : ''
const initial = useRoute().query.tab
const tab = ref(Object.hasOwn(tabs, initial) ? initial : 'filters')
const endpoint = '/admin/studio/showcase'
const form = ref(null)
const original = ref('')
const busy = ref(false)
const issue = ref('')
const topics = ref([])
const topicError = ref(false)
const list = computed(() => lists[tab.value])
function addRow() {
  form.value[tab.value].unshift(structuredClone(list.value.blank))
}
const channels = { wechat: '微信支付', alipay: '支付宝' }
const codes = ref(null)
const codeError = ref('')
const drafts = ref({})
const contentDirty = computed(() => !!form.value && original.value !== JSON.stringify(form.value))
const codesDirty = computed(() => Object.keys(channels).some(id =>
  drafts.value[id]?.file || drafts.value[id]?.enabled !== Boolean(codes.value?.[id]?.enabled)
) && !!codes.value)
const dirty = computed(() => contentDirty.value || codesDirty.value)

function releasePreviews() {
  for (const item of Object.values(drafts.value)) {
    if (item.file) URL.revokeObjectURL(item.image)
  }
}
onBeforeUnmount(releasePreviews)

function resetCodes(value) {
  releasePreviews()
  codes.value = value
  drafts.value = Object.fromEntries(Object.keys(channels).map(id => [id, {
    enabled: Boolean(value[id]?.enabled), image: value[id]?.image, file: null,
  }]))
}
async function loadCodes() {
  codeError.value = ''
  try { resetCodes(await request.get('/admin/studio/support-codes')) }
  catch (e) { codeError.value = e.message || '收款码读取失败' }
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
  accept(form.value)
}
function accept(value) {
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
  topicError.value = false
  try {
    const results = await Promise.all([getCategoryList(), getTagList()])
    topics.value = [...new Set(results.flat().map(x => x.name).filter(Boolean))]
  } catch { topicError.value = true }
}
async function save() {
  if (!dirty.value || busy.value) return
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
    ElMessage.success('前台内容已保存，刷新博客即可查看')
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
  if (!dirty.value) return true
  return ElMessageBox.confirm('前台内容尚未保存，离开会丢失本次改动。', '离开页面',
    { confirmButtonText:'放弃并离开', cancelButtonText:'继续编辑' }).then(() => true, () => false)
}
onBeforeRouteLeave(confirmLeave)
onMounted(() => { load(); loadTopics(); loadCodes() })
</script>

<template>
  <section class="page-card showcase" v-loading="busy">
    <header>
      <div><span class="edition">PUBLISHING</span><h1>前台内容</h1></div>
      <a class="visit" :href="blog + tabs[tab][1]" target="_blank" rel="noopener">查看前台 ↗</a>
    </header>
    <el-tabs v-model="tab">
      <el-tab-pane v-for="([name],id) in tabs" :key="id" :label="name" :name="id" />
    </el-tabs>
    <p v-if="issue" role="alert">{{ issue }} <el-button v-if="!form" text @click="load">重新加载</el-button></p>
    <el-form v-if="form" label-position="top" @submit.prevent>
      <el-checkbox-group v-if="switches[tab]" v-model="form.sections" class="toggles">
        <el-checkbox v-for="(label,id) in switches[tab]" :value="id" :key="id">{{ label }}</el-checkbox>
      </el-checkbox-group>
      <template v-if="tab === 'filters'">
        <h2>栏目与文章的对应关系</h2>
        <p>按分类或标签的完整名称匹配已发布文章。可从下拉列表选择，也可以输入新主题后按回车。</p>
        <p v-if="topicError" role="alert">主题列表加载失败，仍可手动输入。<el-button text @click="loadTopics">重试</el-button></p>
        <div class="topics">
          <el-form-item v-for="(label,id) in topicFields" :key="id" :label="label">
            <el-select v-model="form[id]" filterable allow-create default-first-option>
              <el-option v-for="t in topics" :value="t" :key="t" />
            </el-select>
          </el-form-item>
        </div>
        <p>首页「全部」和「推荐」固定显示。下方单独设置其余筛选按钮及顺序。</p>
        <p><router-link to="/category">分类管理</router-link> · <router-link to="/tag">标签管理</router-link> · <router-link to="/article">文章与推荐</router-link></p>
      </template>
      <template v-if="tab === 'cards'">
        <el-form-item label="项目分组标题"><el-input v-model="form.projectHeading" maxlength="40" /></el-form-item>
        <p>演示地址支持站内路径或 HTTPS 链接。展示中的内容对访客公开，请勿填写私有仓库地址或密钥。关闭封面相册后，指向该画廊的卡片自动隐藏。</p>
      </template>
      <template v-if="tab === 'libraries'">
        <p>通过「项目展示」勾选的卡片将单独显示在「精选项目」，不计入 GitHub 统计。下方维护搭建本站用到的开源项目。个人仓库由 <router-link to="/studio">站点配置中心</router-link> 的 GitHub 账号自动同步。</p>
      </template>
      <template v-if="list">
        <div class="title">
          <h2>{{ list.title }} <small>{{ form[tab].length }} / {{ list.max }}</small></h2>
          <el-button :disabled="form[tab].length >= list.max" @click="addRow">＋ 新增{{ list.title }}</el-button>
        </div>
        <p v-if="!form[tab].length">尚未添加{{ list.title }}。</p>
        <article v-for="(item,i) in form[tab]" :key="tab + i">
          <div class="tools">
            <small>{{ String(i+1).padStart(2,'0') }}</small>
            <el-switch v-if="tab !== 'filters'" v-model="item.visible" active-text="展示" />
            <div class="order">
              <el-button link :disabled="!i" @click="moveRow(form[tab],i,-1)">上移</el-button>
              <el-button link :disabled="i===form[tab].length-1" @click="moveRow(form[tab],i,1)">下移</el-button>
              <el-button link type="danger" @click="form[tab].splice(i,1)">移除</el-button>
            </div>
          </div>
          <div class="fields" v-if="tab === 'filters'">
            <el-input aria-label="筛选名称" v-model="item.label" maxlength="24" placeholder="按钮名称" />
            <el-select aria-label="匹配主题" v-model="item.topic" filterable allow-create default-first-option placeholder="匹配分类或标签">
              <el-option v-for="t in topics" :value="t" :key="t" />
            </el-select>
          </div>
          <template v-else>
            <div class="fields">
              <el-input aria-label="项目名称" v-model="item.name" maxlength="60" placeholder="项目名称" />
              <el-input v-if="tab === 'libraries'" aria-label="仓库路径" v-model="item.repo" maxlength="150" placeholder="GitHub 用户名/仓库名" />
              <el-input v-else aria-label="项目演示地址" v-model="item.path" maxlength="500" placeholder="演示地址，如 /archive 或 https://…" />
            </div>
            <div :class="{fields:tab==='cards'}">
              <el-select v-if="tab==='cards'" v-model="item.icon" aria-label="项目图标">
                <template #prefix><img :src="blog + '/trail/design/' + item.icon + '.png'" alt=""></template>
                <el-option v-for="(name,key) in icons" :value="key" :label="name" :key="key" />
              </el-select>
              <el-input aria-label="项目简介" v-model="item.description" maxlength="240" placeholder="一句话介绍项目" />
            </div>
            <template v-if="tab === 'cards'">
              <div class="fields">
                <MediaUpload folder="site" label="上传项目封面" @uploaded="item.cover = $event" />
                <el-input v-model="item.cover" clearable maxlength="500" aria-label="项目封面" placeholder="HTTPS 封面地址，留空使用原动效或图标" />
              </div>
              <div class="fields">
                <el-checkbox v-model="item.onOpenSource">同时在开源页展示</el-checkbox>
                <el-input-tag v-model="item.techStack" :max="8" :maxlength="24" save-on-blur
                  aria-label="技术栈" placeholder="输入技术栈后按回车，最多 8 个" />
              </div>
            </template>
          </template>
        </article>
      </template>
      <template v-if="tab === 'support'">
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
        <el-form-item label="支持图片或二维码（可选）"><MediaUpload folder="site" @uploaded="form.supportImage = $event" />
          <el-input v-model="form.supportImage" maxlength="500" placeholder="https://…" /></el-form-item>
        <p>此图片单独展示，不受上方开关控制。图片和链接保存后对访客公开。请勿填写私有地址、密钥或临时授权链接。此页只展示信息，不处理支付。</p>
      </template>
      <template v-if="tab === 'reading'">
        <h2>内容来源</h2>
        <p>归档、全文检索和封面画廊来自 <router-link to="/article">已发布文章</router-link>，更换封面后同步更新。普通相册仍在 <router-link to="/albums">相册管理</router-link> 编辑。</p>
        <p>生活随笔同时展示匹配主题的文章和 <router-link to="/talk">说说</router-link>。个人简介、项目案例、评论地址及访客 AI 权限在 <router-link to="/studio">站点配置中心</router-link> 管理。</p>
      </template>
      <footer>
        <span>{{ dirty ? '有未保存的更改' : '已与后台同步' }}</span>
        <el-button :disabled="!dirty" @click="discard">撤销更改</el-button>
        <el-button type="primary" :disabled="!dirty" @click="save">保存全部设置</el-button>
      </footer>
    </el-form>
  </section>
</template>

<style scoped>
.showcase{max-width:1000px;margin:auto;padding:clamp(14px,3vw,34px);color:var(--ink);min-width:0}
header,.title,.tools,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
header{margin-bottom:20px}
h2{font-size:17px;font-weight:600}
.title{margin:24px 0 12px}
small,footer span{font:12px var(--mono);color:var(--quiet)}
p,.visit{font-size:14px;color:var(--quiet);margin:8px 0 14px}
p a{color:var(--ink);text-underline-offset:4px}
[role=alert]{color:var(--el-color-danger)}
.toggles{display:flex;flex-wrap:wrap;gap:6px 22px;border-bottom:1px dashed var(--rule);padding-bottom:16px;margin:0 0 20px}
.toggles :deep(.el-checkbox){margin:0;white-space:normal;height:auto;min-height:32px}
.fields,.topics{display:grid;gap:12px;grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
.topics{grid-template-columns:repeat(3,minmax(0,1fr))}
article{border:1px solid var(--rule);padding:12px 18px 16px;border-radius:12px;margin-bottom:12px}
.tools{margin-bottom:8px}
.order{margin-left:auto}
.fields+.fields,.fields+div{margin-top:10px}
img{height:24px;width:24px;object-fit:contain}
footer{position:sticky;bottom:0;padding:14px 0;border-top:1px solid var(--rule);background:var(--base);justify-content:flex-end;z-index:2;margin-top:22px}
footer span{margin-right:auto}
footer .el-button{margin:0}
.channels{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr));margin:18px 0}
.channels article{margin:0;padding:18px}
.preview{height:220px;display:grid;place-items:center;border-radius:8px;background:var(--wash);color:var(--quiet)}
.preview img{height:200px;width:100%;object-fit:contain}
.actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px}
.picker{position:absolute;clip-path:inset(50%);width:1px;height:1px}
.actions label{cursor:pointer;border:1px solid var(--rule);border-radius:20px;padding:7px 14px;font-size:14px}
.picker:focus-visible+label,.actions label:hover{outline:2px solid var(--ink)}
@media(max-width:640px){.fields,.topics,.channels{grid-template-columns:minmax(0,1fr);gap:8px}.topics :deep(.el-form-item){margin:0}article{padding:10px}.order :deep(.el-button){margin-left:4px}footer span{width:100%}}
</style>
