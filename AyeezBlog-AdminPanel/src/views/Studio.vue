<script setup>
import MediaUpload from '@/components/MediaUpload.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/utils/request'

const menu = { explore:'搜索与问答', projects:'项目', resume:'简历', archive:'归档', talks:'说说',
  albums:'相册', logs:'更新日志', links:'友链', comments:'留言', about:'关于', 'open-source':'开源', 'support-me':'支持' }
const tab = ref('site')
const form = ref(null)
// 仅转换旧主题的默认色预览，未操作选择器时不修改站点配置。
const themeColor = computed({
  get: () => form.value?.accent?.toLowerCase() === '#91efc0' ? '#ffda51' : form.value?.accent,
  set: color => { form.value.accent = color }
})
const models = ref(null)
const selected = ref('')
const option = computed(() => models.value?.options.find(item => item.model.provider === selected.value))
const key = ref('')
const busy = ref(false)
const problem = ref('')
const report = ref(null)
const githubConfigured = ref(null)
const url = '/admin/studio/'
watch(selected, () => { key.value = '' })
async function run(fn) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try { await fn() }
  catch (e) { problem.value = e?.response?.data?.message || e.message || '操作失败，请重试' }
  finally { busy.value = false }
}
function load() {
  run(async () => {
    form.value = await request.get(url + 'site')
    request.get(url + 'github-token-configured').then(value => { githubConfigured.value = value })
      .catch(() => { githubConfigured.value = null })
    models.value = await request.get(url + 'models')
    selected.value = models.value.active
    report.value = await request.get(url + 'analytics')
  })
}
function save() {
  run(async () => {
    form.value = await request.put(url + 'site', form.value)
    ElMessage.success('已保存，刷新博客页面生效')
  })
}
function sync() {
  run(async () => {
    const data = await request.post(url + 'sync')
    if (data.stale) throw new Error('GitHub 同步失败，仍保留上次结果')
    ElMessage.success('已同步 ' + data.projects.length + ' 个公开原创项目')
  })
}
async function configure(remove) {
  if (remove && !await ElMessageBox.confirm('确认移除本机保存的 ' + selected.value + ' Key？').catch(() => false)) return
  run(async () => {
    models.value = await request.put(url + 'models', { model: option.value.model, key: key.value, remove })
    key.value = ''
    ElMessage.success(remove ? '已移除' : '默认模型已更新')
  })
}
function test() {
  run(async () => {
    await request.post(url + 'test')
    ElMessage.success('当前默认模型已返回响应')
  })
}
async function refreshReport() {
  run(async () => { report.value = await request.get(url + 'analytics') })
}
onMounted(load)
</script>
<template>
  <section class="page-card studio-admin" v-loading="busy">
    <span class="edition">SETTINGS</span>
    <h1>站点配置中心</h1>
    <p class="help">首页筛选、项目卡片、开源清单和支持页可在 <router-link to="/showcase">前台内容 ↗</router-link> 管理。</p>
    <p v-if="problem" role="alert">{{ problem }} <el-button v-if="!report" text @click="load">重试</el-button></p>
    <el-tabs v-model="tab">
      <el-tab-pane label="站点与导航" name="site" />
      <el-tab-pane label="个人简历" name="profile" />
      <el-tab-pane label="模型服务" name="models" />
      <el-tab-pane label="阅读分析" name="analytics" />
    </el-tabs>
    <el-form v-if="form && ['site','profile'].includes(tab)" label-position="top" @submit.prevent>
      <template v-if="tab === 'site'">
        <div class="duo">
          <el-form-item label="站点名称"><el-input v-model="form.name" maxlength="40"/></el-form-item>
          <el-form-item label="主题强调色"><el-color-picker v-model="themeColor"/><span class="hint">{{ themeColor }}</span></el-form-item>
        </div>
        <el-form-item label="Logo 地址"><MediaUpload folder="site" @uploaded="form.logo = $event" />
          <el-input v-model="form.logo" placeholder="https://… 留空使用默认图标"/></el-form-item>
        <el-form-item label="导航菜单">
          <el-checkbox-group v-model="form.menu">
            <el-checkbox v-for="(label,id) in menu" :key="id" :value="id">{{label}}</el-checkbox>
          </el-checkbox-group>
          <span class="hint">导航仅控制入口显示。简历从「更多」打开，关于、开源和支持可独立勾选。</span>
        </el-form-item>
        <el-form-item label="GitHub 用户名">
          <el-input v-model="form.github" placeholder="仅拉取公开原创仓库" maxlength="39"/>
          <span class="hint">仅同步最近更新的 100 个公开仓库中的原创项目，缓存 30 分钟。</span>
          <span class="hint">GitHub 同步 · {{ githubConfigured === null ? '配置状态未知' : githubConfigured ? '已配置 Token' : '匿名访问' }}。仅在服务端设置 BLOG_GITHUB_TOKEN，保存后可点击同步验证。</span>
        </el-form-item>
        <el-form-item label="Twikoo 公开评论地址（可选）">
          <el-input v-model="form.comments" maxlength="400" placeholder="https://… 仅填公开服务地址，不填密钥"/>
        </el-form-item>
        <p><el-switch v-model="form.analytics"/> 访问统计与阅读时长</p>
        <p><el-switch v-model="form.publicAi"/> 开放访客 AI 问答和语义搜索</p>
        <p class="help">打开后访客能使用默认模型，会产生 API 费用。问题和文章摘录会发送到该模型，全站每分钟最多 10 次公开模型调用。</p>
      </template>
      <template v-else>
        <el-form-item label="公开昵称"><el-input v-model="form.owner" maxlength="60"/></el-form-item>
        <el-form-item label="个人简介"><el-input v-model="form.bio" type="textarea" :rows="4" maxlength="300"/></el-form-item>
        <el-form-item label="技术栈（逗号分隔）"><el-input v-model="form.skills" maxlength="500"/></el-form-item>
        <el-form-item label="工作经历"><el-input v-model="form.experience" type="textarea" :rows="5" maxlength="5000"/></el-form-item>
        <el-form-item label="项目案例"><el-input v-model="form.cases" type="textarea" :rows="5" maxlength="5000"/></el-form-item>
        <p class="help">以上资料保存后可在公开简历页查看。隐藏导航不会将页面设为私密。</p>
      </template>
      <el-button type="primary" @click="save">保存站点配置</el-button>
      <el-button v-if="tab === 'site'" @click="sync">同步已保存的 GitHub 账号</el-button>
    </el-form>
    <el-form v-if="tab === 'models' && option" label-position="top" @submit.prevent>
      <h3>默认服务 · {{ models.active }}</h3>
      <el-form-item label="选择服务商">
        <el-radio-group v-model="selected">
          <el-radio-button v-for="s in models.options" :key="s.model.provider" :value="s.model.provider">
            {{s.model.provider === 'Qwen' ? '通义千问' : s.model.provider}} {{s.ready ? ' · 已配置' : ''}}
          </el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="模型 ID"><el-input v-model="option.model.model" maxlength="100"/></el-form-item>
      <el-form-item v-if="selected === 'Qwen'" label="北京地域工作空间 ID"><el-input v-model="option.model.workspace" placeholder="可选，留空使用 DashScope 兼容地址"/></el-form-item>
      <el-form-item label="API Key">
        <el-input v-model="key" type="password" autocomplete="new-password" maxlength="1024"
          :placeholder="option.ready ? '已配置，留空保留原 Key' : '请输入服务商的 API Key'"/>
      </el-form-item>
      <p class="help">Key 仅保存在后端用户私有目录的独立文件中。连接测试使用已保存的默认模型，会发送一条简短测试请求。图片生成仍使用独立的即梦和七牛云配置。</p>
      <el-button type="primary" @click="configure(false)">保存并设为默认</el-button>
      <el-button @click="test">测试默认模型</el-button>
      <el-button v-if="option.ready" type="danger" plain @click="configure(true)">移除 Key</el-button>
    </el-form>
    <section v-if="tab === 'analytics' && report">
      <el-button @click="refreshReport">刷新数据</el-button>
      <h3>热门文章 · 最近 30 天</h3>
      <el-table :data="report.posts" empty-text="暂无阅读数据">
        <el-table-column prop="title" label="文章标题"/>
        <el-table-column prop="views" label="阅读次数" width="105"/>
        <el-table-column prop="avgSeconds" label="平均可见时长（秒）" width="166"/>
      </el-table>
      <h3>访问来源</h3>
      <el-table :data="report.sources" empty-text="暂无来源记录">
        <el-table-column label="来源域名"><template #default="{row}">{{ ({direct:'直接访问',internal:'站内跳转'})[row.source] || row.source }}</template></el-table-column>
        <el-table-column prop="views" label="阅读次数"/>
      </el-table>
    </section>
  </section>
</template>
<style scoped>
.studio-admin{max-width:1000px;margin:auto;padding:clamp(16px,3vw,36px);color:var(--ink)}
h1{margin-bottom:20px}h3{margin:24px 0 12px}
.duo{display:grid;grid-template-columns:2fr 1fr;gap:24px}
.el-form{max-width:730px}.hint{padding-left:12px}
p{line-height:1.7}.help,.hint,.el-form-item span{font-size:13px;color:var(--quiet)}
[role=alert]{color:var(--el-color-danger)}
.el-button{margin:4px 8px 4px 0}
@media(max-width:580px){.duo{display:block}}
</style>
