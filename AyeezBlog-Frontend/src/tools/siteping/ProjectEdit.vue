<script setup>
import { t } from '../../i18n/index.js'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { connectLocal, LocalError, parseCode, requestLocal, sitePage, taskError, taskForm } from './localConnection.js'
import ChangeReview from './ChangeReview.vue'
import { chooseFolder as promptFolder } from './chooseFolder.js'
import VisualCompare from './VisualCompare.vue'
import PingIcon from './PingIcon.vue'

const props = defineProps({ text: String, image: Blob, shot: Boolean, before: String, automatic: Boolean, url: String, preview: Object })
const emit = defineEmits(['busy', 'exit'])
const panel = ref(null)
const code = ref(null)
const connected = ref(false)
const projects = shallowRef([])
const canChoose = ref(false)
const project = shallowRef(null)
const files = shallowRef([])
const truncated = ref(false)
const search = ref('')
const selected = ref([])
const consent = ref(false)
const confirm = ref(false)
const status = ref('')
const error = ref('')
const errorText = computed(() => typeof error.value === 'function' ? error.value() : t(error.value))
const notice = ref('')
const plan = shallowRef(null)
const applied = ref(false)
const comparison = shallowRef(null)
const processing = ref(false)
const pending = computed(() => !!plan.value?.approval && !applied.value)
const locked = computed(() => !!status.value || pending.value)
const blocked = computed(() => taskError(props))
const matches = computed(() => {
  const term = search.value.trim().toLowerCase()
  return files.value.filter(path => path.toLowerCase().includes(term))
})
let pair, controller, expiry

watch(locked, value => emit('busy', value), { flush: 'sync' })
watch([selected, () => props.text, () => props.image], () => { consent.value = false }, { flush: 'sync' })

function showPanel() {
  panel.value?.scrollIntoView({ block: 'start' })
}
onMounted(showPanel)
onBeforeUnmount(() => {
  clearTimeout(expiry)
  controller?.abort()
  releaseConnection()
})

function releaseConnection() {
  if (pair?.automatic && !status.value) {
    // 已超时或页面关闭时可能无法送达，连接器也会自行到期。
    requestLocal(pair, 'close', {}).catch(() => {})
  }
  pair = null
}

function resetSession(message) {
  clearTimeout(expiry)
  releaseConnection()
  connected.value = confirm.value = consent.value = false
  project.value = plan.value = null
  comparison.value = null
  projects.value = files.value = selected.value = []
  error.value = message
  notice.value = ''
}

async function run(message, work, timeout = 190000) {
  if (status.value) return
  error.value = ''
  notice.value = ''
  status.value = message
  controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    await work()
  } catch (cause) {
    const message = cause instanceof LocalError ? cause.message : '连接中断，请检查本机前台与 Codex 登录状态。'
    if (pending.value || !connected.value || !(cause instanceof LocalError) || cause.sessionEnded) {
      resetSession(pending.value ? () => t(message) + t(' 请检查项目文件，勿重复提交。') : message)
    } else error.value = message
  } finally {
    clearTimeout(timer)
    status.value = ''
  }
}

function request(action, data = {}) {
  return requestLocal(pair, action, data, controller.signal)
}

function switchProject(id) {
  const item = projects.value.find(p => p.id === id)
  run('正在读取文件列表…', () => selectProject(item))
}

async function selectProject(item) {
  selected.value = files.value = []
  project.value = item
  search.value = ''
  truncated.value = false
  if (!item) return
  const result = await request('files', { project: item.id })
  files.value = result.files
  truncated.value = result.truncated
}

function connect(manualCode = false) {
  if (locked.value) return
  pair = manualCode ? parseCode(code.value.value) : null
  code.value.value = ''
  if (manualCode && !pair) {
    error.value = '请粘贴终端显示的完整配对码。'
    return
  }
  run('正在连接本机…', async () => {
    if (!pair) pair = await connectLocal(controller.signal)
    const result = await request('projects')
    projects.value = result.projects
    canChoose.value = result.canChoose
    connected.value = true
    if (!manualCode && canChoose.value) await pickFolder()
    else if (projects.value.length === 1) await selectProject(projects.value[0])
  })
}

async function pickFolder() {
  status.value = '请选择本地项目目录…'
  await promptFolder(pair, 'manual', '', controller.signal)
  const { project: item } = await request('choose')
  if (!projects.value.some(p => p.id === item.id)) projects.value = [...projects.value, item]
  await selectProject(item)
}
function chooseFolder() {
  run('正在连接本机…', pickFolder)
}

function showPlan(result) {
  if (!result.files.length) {
    resetSession(() => result.summary + t(' 未生成可写入的修改。'))
  } else {
    plan.value = result
    expiry = setTimeout(() => {
      resetSession('方案已过期，未写入文件。请重新发送。')
    }, Math.max(0, result.expiresAt - Date.now()))
  }
  showPanel()
}

function projectForm() {
  const body = taskForm(props)
  // 预览参数单独交给本机连接器，不拼入提示词、标注图或写入请求。
  if (props.preview) body.append('preview', JSON.stringify(props.preview))
  return body
}

function sendAuto() {
  if (!props.automatic || locked.value || applied.value) return
  if (blocked.value || !props.image) {
    error.value = blocked.value || '请先生成标注图。'
    return
  }
  let page
  try { page = sitePage(props.url) } catch {
    error.value = '截图来源网址无效，请返回标注核对网址后再发送。'
    return
  }
  const body = projectForm()
  body.append('page', page)
  run('正在连接本机…', async () => {
    pair = await connectLocal(controller.signal)
    status.value = page ? '正在匹配本机项目，首次使用请选择目录。' : '未填网址，请为本次任务选择项目目录。'
    await promptFolder(pair, 'auto', page, controller.signal)
    status.value = 'Codex 正在定位源码并准备方案…'
    const result = await request('auto', body)
    project.value = result.project
    connected.value = true
    showPlan(result)
  }, 520000)
}
defineExpose({ sendAuto })

function generate() {
  if (locked.value || !consent.value || blocked.value || !selected.value.length || !project.value) return
  const body = projectForm()
  body.append('project', project.value.id)
  for (const path of selected.value) body.append('files', path)
  consent.value = false
  run('Codex 正在只读分析，尚未修改文件…', async () => {
    showPlan(await request('plan', body))
  })
}

// 审批只传回服务端的一次性编号，不允许在确认时替换项目、路径或代码。
function decide(write) {
  if (!pending.value || status.value || (write && !confirm.value)) return
  clearTimeout(expiry)
  const { approval, expiresAt, files } = plan.value
  if (Date.now() >= expiresAt) return resetSession('方案已过期，请重新发送。')
  processing.value = write && !!props.preview
  const message = processing.value ? '正在截取原页面、写入并刷新本地预览…' : '正在核对并写入本地文件…'
  run(write ? message : '正在放弃方案…', async () => {
    const result = await request(write ? 'apply' : 'discard', { approval })
    if (!write) {
      resetSession('')
      notice.value = '已放弃方案，未写入文件。'
      showPanel()
      return
    }
    if (result.applied?.length !== files.length || files.some(f => !result.applied.includes(f.path))) {
      throw new LocalError('未能核实全部写入结果。')
    }
    comparison.value = result.comparison || null
    applied.value = true
    pair = null
    if (!comparison.value?.before) showPanel()
  }).finally(() => { processing.value = false })
}
</script>

<template>
  <section id="sp-project-edit" ref="panel" :aria-label="$t('修改本地项目')">
    <div class="flex">
      <PingIcon name="folder" /><h3 class="section-title grow">{{ $t('修改本地项目') }}</h3>
      <button class="quiet" :disabled="locked" @click="emit('exit')">{{ applied ? $t('完成') : $t('退出本机修改') }}</button>
    </div>
    <template v-if="automatic && !plan">
      <button v-if="!locked" class="primary" :disabled="!!blocked" @click="sendAuto">{{ $t('重新发送给 Codex') }}</button>
    </template>
    <template v-else-if="!connected">
      <button id="sp-connect" class="solid" :disabled="locked" @click="connect()">{{ $t('选择本地项目') }}</button>
      <details>
        <summary>{{ $t('使用已有配对码') }}</summary>
        <p class="smnote">{{ $t('在前端目录运行') }} <code>{{ $t('npm run siteping:codex -- "/项目路径"') }}</code> {{ $t('后可手动连接。') }}</p>
        <form class="flex" @submit.prevent="connect(true)">
          <input id="sp-edit-code" ref="code" type="password" autocomplete="off" spellcheck="false" :aria-label="$t('本机修改配对码')" :placeholder="$t('一次性配对码')" :disabled="locked">
          <button class="solid" :disabled="locked">{{ $t('手动配对') }}</button>
        </form>
      </details>
    </template>
    <template v-else-if="!plan">
      <div class="project-controls">
        <select v-if="projects.length" id="sp-project-select" :aria-label="$t('选择本地项目')" :value="project?.id || ''" :disabled="locked"
          @change="switchProject($event.target.value)">
          <option value="" disabled>{{ $t('选择本地项目') }}</option>
          <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }} · {{ p.root }}</option>
        </select>
        <button v-if="canChoose" id="sp-choose" class="plain" :disabled="locked" @click="chooseFolder"><PingIcon name="folder" />{{ $t('选择本地文件夹') }}</button>
        <p v-else-if="!projects.length">{{ $t('请在启动命令后加上项目目录并重新配对。') }}</p>
        <button class="quiet" :disabled="locked" @click="resetSession('')">{{ $t('重新配对') }}</button>
      </div>
      <template v-if="project">
        <p class="mono">{{ project.root }}</p>
        <div class="fieldhead">{{ $t('选择源码') }} <span class="muted">{{ $t('已选') }} {{ selected.length }} {{ $t('/ 8 · 共限 160 KiB') }}</span></div>
        <input v-model="search" type="search" :aria-label="$t('筛选源码')" :placeholder="$t('输入文件名或路径筛选')" :disabled="locked">
        <div class="file-list" data-lenis-prevent>
          <label v-for="path in matches" :key="path" class="check">
            <input v-model="selected" type="checkbox" :value="path" :disabled="locked || (selected.length >= 8 && !selected.includes(path))">
            <bdi class="mono">{{ path }}</bdi>
          </label>
          <p v-if="!matches.length && !status" class="smnote">{{ $t('没有匹配的源码。请检查目录、文件大小或搜索条件。') }}</p>
        </div>
        <p v-if="truncated" class="smnote">{{ $t('仅列出部分文件，建议选择更小的子目录。') }}</p>
        <p v-if="selected.length" class="mono">{{ $t('将发送') }} {{ selected.join($t('、', ', ')) }}</p>
        <label class="check">
          <input id="sp-plan-consent" v-model="consent" type="checkbox" :disabled="locked || !selected.length || !!blocked">
          <span>{{ $t(`已检查敏感信息，同意将任务文字${image ? '、标注图' : ''}和所选文件全文发送给 Codex，使用本机账号额度。生成方案不会写入文件。`,
            `I have checked for sensitive information. I agree to send the task text${image ? ', annotated image' : ''} and full contents of the selected files to Codex using this device’s account quota. Generating a plan leaves files unchanged.`) }}</span>
        </label>
        <p v-if="blocked" class="warning">{{ $t(blocked) }}</p>
        <button id="sp-plan" class="primary" :disabled="locked || !consent || !!blocked" @click="generate">{{ $t('生成修改方案') }}</button>
      </template>
    </template>
    <template v-else>
      <p class="mono">{{ project.site ? project.site + ' → ' : '' }}{{ project.root }}</p>
      <p v-if="plan.sources" class="smnote">{{ $t('本次审阅的源码') }}　{{ plan.sources.join($t('、', ', ')) }}</p>
      <ChangeReview :plan="plan" :applied="applied" />
      <template v-if="pending">
        <p v-if="preview" class="smnote">{{ $t('确认后将用独立 Chrome 预览并对比') }} <bdi>{{ preview.url.split(/[?#]/)[0] }}</bdi>{{ $t(`（${preview.width} × ${preview.height}），不使用你的登录状态。`, ` (${preview.width} × ${preview.height}) without using your signed-in session.`) }}</p>
        <label class="check"><input id="sp-approve" v-model="confirm" type="checkbox" :disabled="!!status">
          <span>{{ $t('我已核对目录和全部差异，允许按上方方案修改本地文件。方案 10 分钟内有效。') }}</span>
        </label>
        <div class="project-controls">
          <button id="sp-discard" class="plain" :disabled="!!status" @click="decide(false)">{{ $t('放弃方案') }}</button>
          <button id="sp-apply" class="primary" :disabled="!!status || !confirm" @click="decide(true)">{{ $t(`确认写入 ${plan.files.length} 个文件`, `Write ${plan.files.length} ${plan.files.length === 1 ? 'file' : 'files'}`) }}</button>
        </div>
      </template>
      <p v-else id="sp-applied" role="status">{{ $t(`已写入并核对 ${plan.files.length} 个文件。未启动项目、提交或部署。`,
        `Wrote and verified ${plan.files.length} ${plan.files.length === 1 ? 'file' : 'files'}. No startup, commit or deployment was performed.`) }}</p>
    </template>
    <p v-if="status || notice" role="status">{{ $t(status || notice) }}</p>
    <p v-if="errorText" class="warning" role="alert">{{ errorText }}</p>
    <VisualCompare v-if="project" :before="before" :applied="applied" :key="project.id"
      :preview="preview" :comparison="comparison" :processing="processing" />
  </section>
</template>

<style scoped>
#sp-project-edit {
  min-width: 0;
  border-top: 1px solid var(--line);
  padding-top: 20px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  scroll-margin-top: 100px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
#sp-project-edit code { background: var(--track); padding: 2px 5px; border-radius: 5px; }
#sp-project-edit .project-controls { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
#sp-project-edit select { flex: 1 1 240px; }
#sp-project-edit .file-list {
  max-height: 220px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 4px;
}
#sp-project-edit .check { display: flex; gap: 9px; align-items: flex-start; cursor: pointer; line-height: 1.55; }
#sp-project-edit .file-list .check { padding: 8px; border-radius: 6px; }
#sp-project-edit .file-list .check:hover { background: var(--track); }
#sp-project-edit .check input[type=checkbox] {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 2px 0;
  padding: 0;
  accent-color: var(--focus);
}
#sp-project-edit > button { justify-self: start; }
#sp-project-edit form { max-width: 540px; }
@container sp (max-width: 360px) {
  #sp-project-edit:lang(en) form { flex-direction: column; align-items: stretch; }
}
#sp-project-edit #sp-applied { color: var(--focus); font-weight: 600; }
</style>
