<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { motionEnabled } from '@/utils/motion'
import PingIcon from './PingIcon.vue'

const { job } = defineProps({ job: { type: Object, required: true } })
const emit = defineEmits(['exit', 'result'])
const phase = ref('sending')
const summary = ref(null)
const plans = ref(null)
const scopes = ['仅电脑端', '仅手机端', '全部设备']
const steps = job.read ? ['模拟发送', '只读分析'] : ['模拟发送', '审批', '验收']
const descriptions = {
  sending: ['正在模拟发送', '正在整理标注和修改范围。'],
  analysis: ['只读分析完成', '仅提供检查建议，不会改动页面。'],
  approval: ['等待你审批', '同意后只更新预览，不会改动项目。'],
  applying: ['正在生成模拟效果', '按已批准的范围更新预览。'],
  result: ['请验收修改', job.visual ? '可切换前后效果，交互逻辑仍需验证。' : '已整理验收要点，未模拟页面变化。'],
  done: ['已验收 · 演示结束', '仅在演示中验收，未写入项目或部署。']
}
const pending = computed(() => ['sending', 'applying'].includes(phase.value))
const results = computed(() => ['result', 'done'].includes(phase.value))
const step = computed(() => ({ sending: 0, approval: 1, applying: 2, result: 2, analysis: 2, done: 3 })[phase.value])
const adjust = computed(() => {
  if (pending.value) return '取消演示'
  if (['approval', 'result'].includes(phase.value)) return '退回调整'
  return '返回标注'
})
const raw = job.body + '\n\n核对要点\n' + job.rows.map(row => `#${row.index + 1} ${row.context} ${row.guard}`).join('\n')

// 计时仅用于呈现原型中的处理过程，返回标注或离开页面时一起取消。
let timer
onMounted(() => {
  timer = setTimeout(() => { phase.value = job.read ? 'analysis' : 'approval' }, 850)
})
onBeforeUnmount(() => clearTimeout(timer))

function approve() {
  if (phase.value !== 'approval') return
  phase.value = 'applying'
  timer = setTimeout(() => {
    phase.value = 'result'
    emit('result')
  }, 650)
}

watch(phase, next => {
  if (!motionEnabled()) return
  const frames = [{ opacity: 0.3, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }]
  summary.value.animate?.(frames, { duration: 190, easing: 'ease-out' })
  if (next === 'result') plans.value.animate?.(frames, { duration: 230, easing: 'ease-out' })
}, { flush: 'post' })
</script>

<template>
  <aside id="sp-review" class="editor" aria-label="Codex 模拟处理">
    <div id="sp-steps" class="progress-steps" aria-label="模拟任务进度">
      <template v-for="(title, i) in steps" :key="title">
        <i v-if="i"></i>
        <span :class="{ completed: i < step, current: i === step }">
          <b><PingIcon v-if="i < step" name="tick" /><template v-else>{{ i + 1 }}</template></b>{{ title }}
        </span>
      </template>
    </div>
    <div class="line"></div>
    <div id="sp-summary" ref="summary" aria-live="polite">
      <h3 id="sp-phase" class="flow-title"><span v-if="pending" class="spin-disc"></span>{{ descriptions[phase][0] }}</h3>
      <div id="sp-sub" class="flow-text">{{ descriptions[phase][1] }}</div>
    </div>
    <div class="flow-links">
      <div class="flow-item">
        <span><PingIcon name="folder" /></span><b id="sp-runrepo">{{ job.project }}</b>
        <span id="sp-runcount" class="muted">{{ job.rows.length }} 条标注 · {{ job.isShot ? '1 张截图' : job.view ? '手机预览' : '电脑预览' }}</span>
      </div>
    </div>
    <div class="line"></div>
    <div id="sp-plans" ref="plans">
      <template v-for="row in job.rows" :key="row.index">
        <div v-if="row.index" class="line"></div>
        <section class="sp-plan">
          <div class="flex">
            <span class="bubble">{{ row.index + 1 }}</span>
            <b class="grow">{{ row.title }}</b>
            <span class="sample">{{ scopes[row.scope] }}</span>
          </div>
          <div v-if="job.read" class="mono muted">{{ row.locate }}</div>
          <div v-if="results && row.details.length" class="change-lines">
            <div v-for="(type, i) in ['remove-line', 'add-line']" :key="type" :class="['diffline', type]">
              <b>{{ i ? '+' : '−' }}</b><span>{{ row.details.map(pair => pair[i]).join(' · ') }}</span>
            </div>
          </div>
          <p v-else class="annotation">{{ row.note }}</p>
          <div v-if="job.read" class="proof-note">{{ row.context }} {{ row.guard }}</div>
          <div v-else-if="results && !row.details.length" class="proof-note">
            {{ row.shown ? '这条要求需结合源码验证，演示只标出位置，未模拟画面变化。' : '修改范围未包含当前设备，预览保持原样。' }}
          </div>
        </section>
      </template>
    </div>
    <details id="sp-payload" :open="job.custom && phase === 'approval'">
      <summary>查看任务详情</summary>
      <div id="sp-runsource" class="mono muted">{{ job.origin }}</div>
      <div id="sp-raw" class="review-text" data-lenis-prevent>{{ raw }}</div>
    </details>
    <div class="bottom">
      <button v-if="!job.read && !results" id="sp-approve" class="primary" :disabled="pending" @click="approve">
        <template v-if="pending"><span class="spin-disc"></span>{{ phase === 'sending' ? '整理标注中' : '生成预览中' }}</template>
        <template v-else><PingIcon name="tick" />同意并模拟修改</template>
      </button>
      <button v-if="phase === 'result'" id="sp-accept" class="primary" @click="phase = 'done'">
        <PingIcon name="tick" />{{ job.visual ? '验收通过' : '确认验收清单' }}
      </button>
      <button id="sp-adjust" class="plain" @click="emit('exit')">{{ adjust }}</button>
    </div>
  </aside>
</template>
