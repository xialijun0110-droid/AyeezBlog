<script setup>
import MediaUpload from '@/components/MediaUpload.vue'
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ElColorPicker, ElMessage, ElMessageBox, ElRadioButton, ElRadioGroup, ElTabPane, ElTable, ElTableColumn, ElTabs } from 'element-plus'
import request from '@/utils/request'
import { readPageState, savePageState, vFadeOnChange } from '@/utils/navigation'

const menu = { explore:'搜索与问答', projects:'作品', resume:'简历制作', archive:'技术', talks:'生活',
  albums:'相册', logs:'更新日志', links:'友链', comments:'留言', about:'关于', 'open-source':'开源', 'support-me':'支持' }
const { tab: previousTab, provider: previousProvider } = readPageState()
const tab = ref(['site', 'profile', 'journey', 'models', 'analytics'].includes(previousTab) ? previousTab : 'site')
const form = ref(null)
const logoUpload = ref(null)
const emailInput = ref(null)
const emailError = ref('')
const emailPattern = /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/
// 仅转换旧主题的默认色预览，未操作选择器时不修改站点配置。
const themeColor = computed({
  get: () => form.value?.accent?.toLowerCase() === '#91efc0' ? '#ffda51' : form.value?.accent,
  set: color => { form.value.accent = color }
})
const models = ref(null)
const providerGroup = ref(null)
const selected = ref('')
const option = computed(() => models.value?.options.find(item => item.model.provider === selected.value))
const key = ref('')
const busy = ref(false)
const problem = ref('')
const alertBox = ref(null)
const report = ref(null)
const githubConfigured = ref(null)
const url = '/admin/studio/'
function canSwitchTab() {
  if (!logoUpload.value?.busy) return true
  ElMessage.warning('Logo 正在上传，请完成后再切换')
  return false
}
async function run(fn) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try { await fn() }
  catch (e) {
    problem.value = e?.response?.data?.message || e.message || '操作失败，请重试'
    if (e?.response?.status === 409) {
      await nextTick()
      alertBox.value?.focus()
    }
  }
  finally { busy.value = false }
}
// 站点与简历共用一份草稿。慢请求和重试只影响自己的标签，经历由 JourneyManager 读取。
const section = computed(() => tab.value === 'profile' ? 'site' : tab.value)
const journey = shallowRef(null)
const resources = { site: form, models, analytics: report, journey }
// 历史记录只保存界面选项，不写入表单或密钥。
let originalSite, originalModels
function modelChanged() {
  return !!key.value || (!!models.value && JSON.stringify(models.value) !== originalModels)
}
// 先阻止原生单选框切换，避免取消确认后只剩视觉高亮、实际没有选中项。
function guardProvider(event, provider) {
  if (selected.value === provider || !modelChanged()) return
  event.preventDefault()
  selectProvider(provider)
}
async function selectProvider(provider) {
  if (selected.value === provider || busy.value) return
  // 服务商单独保存。切换前明确处理未提交的参数，密钥不跨服务商复用。
  if (modelChanged()) {
    const discard = await ElMessageBox.confirm('当前服务商还有未保存的设置，切换后将丢失。', '切换服务商', {
      confirmButtonText: '放弃并切换', cancelButtonText: '继续编辑'
    }).then(() => true, () => false)
    if (!discard) {
      providerGroup.value?.$el.querySelector('input:checked')?.focus({ preventScroll: true })
      return
    }
    models.value = JSON.parse(originalModels)
  }
  key.value = ''
  selected.value = provider
}
onBeforeRouteLeave((to, from) => {
  if (to.name === 'Login') return true
  savePageState(from, { tab: tab.value, provider: selected.value })
  const uploading = logoUpload.value?.busy
  if (!uploading && !modelChanged() && (!form.value || JSON.stringify(form.value) === originalSite)) return true
  if (busy.value) {
    ElMessage.warning('正在处理站点配置，请稍候')
    return false
  }
  const message = uploading ? 'Logo 正在上传，离开将丢失上传结果和未保存的修改。' : '站点配置还有未保存的修改，离开后将丢失。'
  return ElMessageBox.confirm(message, '离开页面', {
    confirmButtonText: '放弃并离开', cancelButtonText: '继续编辑'
  }).then(() => true, () => false)
})
const loading = reactive({})
const readErrors = reactive({})
async function load(name) {
  if (!resources[name] || loading[name]) return
  loading[name] = true
  readErrors[name] = ''
  try {
    // 首次进入「毕业以后」再加载经历编辑器，复用标签页的加载和失败重试状态。
    const value = name === 'journey'
      ? (await import('@/components/JourneyManager.vue')).default
      : await request.get(url + name)
    resources[name].value = value
    if (name === 'models') {
      originalModels = JSON.stringify(value)
      selected.value = value.options.some(item => item.model.provider === previousProvider) ? previousProvider : value.active
    }
    if (name === 'site') {
      originalSite = JSON.stringify(value)
      request.get(url + 'github-token-configured').then(value => { githubConfigured.value = value })
        .catch(() => { githubConfigured.value = null })
    }
  } catch (e) {
    readErrors[name] = e?.response?.data?.message || e.message || '读取失败，请重试'
  } finally {
    loading[name] = false
  }
}
watch(section, name => {
  if (!resources[name]?.value) load(name)
}, { immediate: true })
function save() {
  run(async () => {
    // 两个标签页共用站点配置，从「站点与导航」保存时也要定位到有误的邮箱。
    const { profile } = form.value
    if (profile) {
      const email = profile.email?.trim() || ''
      if (profile.publishEmail && !email) emailError.value = '公开前请填写联系邮箱'
      else if (email && !emailPattern.test(email)) emailError.value = '请填写有效的邮箱地址'
      else emailError.value = ''
      if (emailError.value) {
        tab.value = 'profile'
        await nextTick()
        emailInput.value?.focus()
        return
      }
      profile.email = email
    }
    const saved = await request.put(url + 'site', form.value)
    if (profile && !saved?.profile) throw new Error('后端未返回个人资料，无法确认保存结果。当前填写的内容已保留，请检查后端版本。')
    form.value = saved
    originalSite = JSON.stringify(saved)
    ElMessage.success('已保存，刷新前台页面生效')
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
    originalModels = JSON.stringify(models.value)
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
</script>
<template>
  <section class="page-card studio-admin" v-loading="busy">
    <h1>站点配置中心</h1>
    <p class="help">首页筛选、项目卡片、开源清单和支持页可在 <router-link to="/showcase">前台内容 ↗</router-link> 管理。</p>
    <p v-if="problem" ref="alertBox" role="alert" tabindex="-1">{{ problem }}</p>
    <el-tabs v-model="tab" v-fade-on-change:tabs="tab === 'journey'" :before-leave="canSwitchTab">
      <el-tab-pane label="站点与导航" name="site" />
      <el-tab-pane label="个人简历" name="profile" />
      <el-tab-pane label="毕业以后" name="journey" lazy><component v-if="journey" :is="journey" /></el-tab-pane>
      <el-tab-pane label="模型服务" name="models" />
      <el-tab-pane label="阅读分析" name="analytics" />
    </el-tabs>
    <div v-fade-on-change="tab !== 'journey' && tab">
      <p v-if="readErrors[section]" role="alert">{{ readErrors[section] }} <el-button text @click="load(section)">重试</el-button></p>
      <p v-else-if="loading[section] && !(tab === 'analytics' && report)" class="help" role="status">正在读取…</p>
      <el-form v-if="form && ['site','profile'].includes(tab)" label-position="top" @submit.prevent>
        <template v-if="tab === 'site'">
          <div class="duo">
            <el-form-item label="站点名称"><el-input v-model="form.name" maxlength="40"/></el-form-item>
            <el-form-item label="主题强调色"><el-color-picker v-model="themeColor"/><span class="hint">{{ themeColor }}</span></el-form-item>
          </div>
          <el-form-item label="Logo 地址"><MediaUpload ref="logoUpload" folder="site" @uploaded="form.logo = $event" />
            <el-input v-model="form.logo" placeholder="https://… 留空使用默认图标"/></el-form-item>
          <el-form-item label="导航菜单">
            <el-checkbox-group v-model="form.menu">
              <el-checkbox v-for="(label,id) in menu" :key="id" :value="id">{{label}}</el-checkbox>
            </el-checkbox-group>
            <span class="hint">导航仅控制入口显示。「经历」随「关于」一起显示。「简历制作」进入在线制作工具介绍页，个人求职简历在「关于」里。</span>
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
          <p><el-switch v-model="form.publicAi"/> 开放访客 AI 问答、语义搜索和文章阅读助手</p>
          <p class="help">简历 AI 优化还需要登录并开启「个人 AI 问答」。只有用户确认的简历片段和岗位说明会发给默认模型。</p>
          <p class="help">打开后访客能使用默认模型，会产生 API 费用。问题、选区、上轮问答和公开文章内容会发送到该模型，全站每分钟最多 10 次公开模型调用。</p>
        </template>
        <template v-else>
          <p v-if="!form.profile" role="status" class="help">当前后端仅支持原有资料。更新后端并刷新页面后，可以填写近况、求职方向和联系方式。</p>
          <section class="profile-section">
            <h2>首页与关于</h2>
            <el-form-item label="公开昵称"><el-input v-model="form.owner" maxlength="60"/></el-form-item>
            <el-form-item label="个人简介"><el-input v-model="form.bio" type="textarea" :rows="3" maxlength="300"/></el-form-item>
            <template v-if="form.profile">
              <el-form-item label="近况">
                <el-input v-model="form.profile.now" type="textarea" :rows="3" maxlength="500" aria-describedby="now-hint"/>
                <span id="now-hint" class="hint">每行一项，首页最多展示前三项，「关于我」展示全部。<template v-if="form.profile.nowUpdated">上次更新于 {{ form.profile.nowUpdated }}。</template></span>
              </el-form-item>
              <el-form-item label="关于我的补充介绍">
                <el-input v-model="form.profile.about" type="textarea" :rows="4" maxlength="1200" placeholder="仅在「关于我」展示，可以写写自己的故事。"/>
              </el-form-item>
            </template>
          </section>
          <section class="profile-section">
            <h2>求职简历</h2>
            <p class="help">保存后可在公开简历页查看。隐藏导航不会将页面设为私密。</p>
            <template v-if="form.profile">
              <div class="duo">
                <el-form-item label="简历显示名"><el-input v-model="form.profile.resumeName" maxlength="60" placeholder="留空使用公开昵称"/></el-form-item>
                <el-form-item label="求职方向或职位"><el-input v-model="form.profile.role" maxlength="80"/></el-form-item>
              </div>
              <el-form-item label="简历简介">
                <el-input v-model="form.profile.summary" type="textarea" :rows="3" maxlength="500" placeholder="概括你的技术专长和项目经验。"/>
              </el-form-item>
            </template>
            <el-form-item label="技术栈（逗号分隔）"><el-input v-model="form.skills" maxlength="500"/></el-form-item>
            <el-form-item label="工作经历"><el-input v-model="form.experience" type="textarea" :rows="5" maxlength="5000"/></el-form-item>
            <el-form-item label="项目案例">
              <el-input v-model="form.cases" type="textarea" :rows="5" maxlength="5000"/>
              <span class="hint">留空时，简历会按「项目展示」的顺序显示前两个公开作品。关闭「作品」入口后不再自动展示。</span>
            </el-form-item>
          </section>
          <section v-if="form.profile" class="profile-section">
            <h2>联系方式</h2>
            <el-form-item label="联系邮箱" :error="emailError">
              <el-input ref="emailInput" v-model="form.profile.email" type="email" maxlength="254" autocomplete="off" :aria-invalid="!!emailError" @input="emailError = ''"/>
              <template #error="{ error }"><div role="alert">{{ error }}</div></template>
            </el-form-item>
            <el-checkbox v-model="form.profile.publishEmail" @change="emailError = ''">公开联系邮箱</el-checkbox>
            <p class="help">勾选并保存后，任何人都可以在前台页面和公开接口中读取此邮箱。</p>
          </section>
        </template>
        <el-button type="primary" :disabled="logoUpload?.busy" @click="save">保存站点配置</el-button>
        <el-button v-if="tab === 'site'" @click="sync">同步已保存的 GitHub 账号</el-button>
      </el-form>
      <el-form v-if="tab === 'models' && option" label-position="top" @submit.prevent>
        <h3>默认服务 · {{ models.active }}</h3>
        <el-form-item label="选择服务商">
          <el-radio-group ref="providerGroup" :model-value="selected" :disabled="busy" @update:model-value="selectProvider">
            <el-radio-button v-for="s in models.options" :key="s.model.provider" :value="s.model.provider"
              @click.capture="guardProvider($event, s.model.provider)">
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
        <p class="help">Key 仅保存在后端用户私有目录的独立文件中。连接测试使用已保存的默认模型，会发送一条简短测试请求。图片生成使用独立的即梦配置，保存方式由服务端的图片存储配置决定。</p>
        <el-button type="primary" @click="configure(false)">保存并设为默认</el-button>
        <el-button @click="test">测试默认模型</el-button>
        <el-button v-if="option.ready" type="danger" plain @click="configure(true)">移除 Key</el-button>
      </el-form>
      <section v-if="tab === 'analytics' && report">
        <el-button :loading="loading.analytics" @click="load('analytics')">刷新数据</el-button>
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
    </div>
  </section>
</template>
<style scoped>
.studio-admin{color:var(--ink)}
h1{margin-bottom:4px}h3{margin:16px 0 10px}
.duo{display:grid;grid-template-columns:2fr 1fr;gap:14px}
.el-form{max-width:760px}.hint{padding-left:10px}
.el-form-item .hint:not(.duo .hint){display:block;flex:0 0 100%;padding:4px 0 0;line-height:1.6}
.profile-section{margin:14px 0}
.profile-section + .profile-section{padding-top:14px;border-top:1px solid var(--rule)}
.profile-section h2{font-size:16px;margin:0 0 10px}
.profile-section .help{margin:0 0 14px}
.profile-section .hint{padding:6px 0 0;line-height:1.6}
.profile-section .duo{grid-template-columns:repeat(2,minmax(0,1fr))}
p{line-height:1.7}.help,.hint,.el-form-item span{font-size:13px;color:var(--quiet)}
[role=alert]{color:var(--el-color-danger)}
.el-button{margin:4px 8px 4px 0}
@media(max-width:580px){.duo{display:block}}
</style>
