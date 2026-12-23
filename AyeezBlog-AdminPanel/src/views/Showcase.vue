<script setup>
import { computed, onMounted, ref } from 'vue'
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
const dirty = computed(() => !!form.value && original.value !== JSON.stringify(form.value))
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
    accept(await request.put(endpoint, form.value))
    ElMessage.success('前台内容已保存，刷新博客即可查看')
  } catch (error) {
    issue.value = error.response?.data?.message || error.message || '保存失败'
    ElMessage.error(issue.value)
  } finally { busy.value = false }
}
function discard() {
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
onMounted(() => { load(); loadTopics() })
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
        <p>支持站内路径和外部 HTTPS 链接。关闭封面相册后，指向该画廊的卡片自动隐藏。</p>
      </template>
      <template v-if="tab === 'libraries'">
        <p>这里维护搭建本站用到的开源项目。个人仓库由 <router-link to="/studio">站点配置中心</router-link> 的 GitHub 账号自动同步。</p>
      </template>
      <template v-if="list">
        <div class="title">
          <h2>{{ list.title }} <small>{{ form[tab].length }} / {{ list.max }}</small></h2>
          <el-button :disabled="form[tab].length >= list.max" @click="form[tab].unshift({...list.blank})">＋ 新增{{ list.title }}</el-button>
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
              <el-input v-else aria-label="项目地址" v-model="item.path" maxlength="500" placeholder="/archive 或 https://…" />
            </div>
            <div :class="{fields:tab==='cards'}">
              <el-select v-if="tab==='cards'" v-model="item.icon" aria-label="项目图标">
                <template #prefix><img :src="blog + '/trail/design/' + item.icon + '.png'" alt=""></template>
                <el-option v-for="(name,key) in icons" :value="key" :label="name" :key="key" />
              </el-select>
              <el-input aria-label="项目简介" v-model="item.description" maxlength="240" placeholder="一句话介绍项目" />
            </div>
          </template>
        </article>
      </template>
      <template v-if="tab === 'support'">
        <el-form-item label="支持页介绍"><el-input type="textarea" :rows="3" maxlength="500" v-model="form.supportText" /></el-form-item>
        <div class="fields">
          <el-form-item label="链接名称（可选）"><el-input v-model="form.supportLabel" maxlength="40" /></el-form-item>
          <el-form-item label="外部链接"><el-input v-model="form.supportUrl" maxlength="500" placeholder="https://…" /></el-form-item>
        </div>
        <el-form-item label="支持图片或二维码（可选）"><el-input v-model="form.supportImage" maxlength="500" placeholder="https://…" /></el-form-item>
        <p>图片和链接保存后对访客公开。请勿填写私有地址、密钥或临时授权链接。此页只展示信息，不处理支付。</p>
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
@media(max-width:640px){.fields,.topics{grid-template-columns:minmax(0,1fr);gap:8px}.topics :deep(.el-form-item){margin:0}article{padding:10px}.order :deep(.el-button){margin-left:4px}footer span{width:100%}}
</style>
