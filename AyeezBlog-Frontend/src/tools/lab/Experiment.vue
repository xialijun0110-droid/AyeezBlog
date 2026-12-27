<script setup>
import { t } from '../../i18n/index.js'
import { computed, ref, onBeforeUnmount, onMounted } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import { formatMetric, metricUnit, newRun, simulate } from './engine.js'
import Scope from './Scope.vue'
import Evidence from './Evidence.vue'

const props = defineProps({ lab: Object, record: Object, pinned: Boolean })
const emit = defineEmits(['pin', 'save'])
const phases = { base: '正常基线', fault: '故障回放', fixed: '修复验证' }
const phase = computed(() => props.record.phase)
const all = computed(() =>
  Object.fromEntries(Object.keys(phases).map((key) => [key, simulate(props.lab.id, props.record.value, key)]))
)
const run = computed(() => all.value[phase.value])
const previous = computed(() => (phase.value === 'fixed' ? all.value.fault.result : all.value.base.result))
const time = ref(props.record.time)
const frame = computed(() => run.value.frame(time.value, t))
const playing = ref(false)
const speed = computed(() => props.record.speed)
const reset = ref(null)
const hint = computed(() => props.record.hintOpen)
const pick = computed(() => props.record.pick)
const stage = computed(() =>
  phase.value === 'base' ? 0 : phase.value === 'fixed' ? 3 : props.record.diagnosed ? 2 : 1
)
const error = computed(() => {
  if (!props.record.rejected) return ''
  return stage.value === 1 ? props.lab.feedback[pick.value] : props.lab.fixes[pick.value].reason
})
const status = computed(() =>
  props.record.completed
    ? '已修复'
    : phase.value === 'fault' && time.value >= run.value.total
      ? '故障已复现'
      : phases[phase.value]
)
const replayDuration = 5300
const checkpointInterval = 1000
let animation
let lastFrame

// 进度与阶段一次写入。路由切换时父页面可能已指向下一个实验，始终带上原实验 ID。
function save(patch = {}) {
  const snapshot = { time: time.value, playing: playing.value, ...patch }
  if (Object.keys(snapshot).some((key) => props.record[key] !== snapshot[key])) {
    emit('save', snapshot, props.lab.id)
  }
}

function pause() {
  playing.value = false
  cancelAnimationFrame(animation)
}

// 只有播放或拖动到终点，才允许继续诊断或记录通过。
function advance(ms) {
  time.value = Math.max(0, Math.min(ms, run.value.total))
  if (time.value >= run.value.total) {
    pause()
    save(phase.value === 'base' ? {} : { watched: true, completed: phase.value === 'fixed' })
  }
}

function play() {
  if (playing.value) {
    pause()
    save()
    return
  }
  if (time.value >= run.value.total) time.value = 0
  resume()
}
function resume(patch) {
  playing.value = true
  save(patch)
  lastFrame = performance.now()
  let lastSave = lastFrame
  function tick(now) {
    const amount = ((now - lastFrame) * speed.value) / replayDuration
    if (!document.hidden && amount >= 0.004) {
      lastFrame = now
      advance(time.value + amount * run.value.total)
      if (playing.value && now - lastSave >= checkpointInterval) {
        lastSave = now
        save()
      }
    }
    if (playing.value) animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}
function checkpoint() {
  // 恢复标签页时跳过不可见期间的时间，避免用户还没观察到故障就直接播放到结尾。
  lastFrame = performance.now()
  save()
}
onMounted(() => {
  window.addEventListener('pagehide', checkpoint)
  document.addEventListener('visibilitychange', checkpoint)
  if (props.record.playing) resume()
})
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', checkpoint)
  document.removeEventListener('visibilitychange', checkpoint)
  save()
  pause()
})

function seek(ms) {
  pause()
  // 毫秒直接定位，保留日志时间的小数精度。
  advance(ms)
  save()
}
function start(next) {
  pause()
  time.value = 0
  resume({ phase: next, watched: false, pick: null, rejected: false, hintOpen: false })
}
function setParam(value) {
  pause()
  time.value = newRun(props.lab, value).time
  save({ value })
}
function select(index) {
  save({ pick: index, rejected: false })
}
function choose() {
  if (pick.value === null) return
  const { lab, record } = props
  if (stage.value === 1 && pick.value === lab.culprit) {
    save({ diagnosed: true, pick: null, rejected: false, hintOpen: false })
  } else if (stage.value === 2 && pick.value === 0) {
    start('fixed')
  } else {
    const attempt = stage.value + '-' + pick.value
    save({ rejected: true, attempt, misses: record.misses + Number(record.attempt !== attempt) })
  }
}
function toggleHint() {
  save({ hint: true, hintOpen: !hint.value })
}
function confirmReset() {
  pause()
  save()
  reset.value.showModal()
}
function resetRun() {
  const initial = newRun(props.lab)
  time.value = initial.time
  save(initial)
  reset.value.close()
}
</script>

<template>
  <div class="bench">
    <div class="row crumb">
      <RouterLink class="back" to="/tools/fault-lab"><ToolIcon n="chevron-left" :s="16" />{{ $t('实验大厅') }}</RouterLink>
      <div class="actions">
        <button class="bare" :class="{ pinned }" :aria-pressed="pinned" @click="$emit('pin')">
          <ToolIcon :n="pinned ? 'saved' : 'bookmark'" :s="16" />{{ pinned ? $t('已收藏') : $t('收藏', 'Save') }}
        </button>
        <button class="bare" @click="confirmReset"><ToolIcon n="rotate-clockwise" :s="16" />{{ $t('重置') }}</button>
      </div>
    </div>
    <div class="row bench-heading">
      <h1>{{ $t(lab.name) }}</h1>
      <span class="status" :class="phase" role="status"
        ><ToolIcon
          :n="phase === 'fixed' ? 'circle-check' : phase === 'fault' ? 'alert-triangle' : 'activity'"
          :s="16"
        />{{ $t(status) }}</span
      >
    </div>
    <section class="measurements" :aria-label="$t('运行指标')">
      <div v-for="(m, i) in frame.metrics" :key="m.label" class="measure">
        <div>{{ $t(m.label) }}</div>
        <strong :class="{ red: m.bad, green: phase === 'fixed' && previous[i].bad && !m.bad }"
          >{{ m.value }}<small>{{ metricUnit(m.unit, t) }}</small></strong
        >
        <span v-if="phase !== 'base'">{{ phase === 'fixed' ? $t('故障时') : $t('基线') }} {{ formatMetric(previous[i], t) }}</span>
      </div>
    </section>
    <div class="bench-grid">
      <Scope
        :lab="lab"
        :phase="phase"
        :run="run"
        :frame="frame"
        :time="time"
        :playing="playing"
        :speed="speed"
        @play="play"
        @seek="seek"
        @speed="save({ speed: speed === 1 ? 2 : speed === 2 ? 0.5 : 1 })"
      />
      <aside class="surface task">
        <div class="stepper" :aria-label="$t('实验进度')">
          <div
            v-for="(name, i) in ['复现', '诊断', '修复', '验证']"
            :key="name"
            :class="{ now: i === stage, past: i < stage }"
          >
            <b
              ><ToolIcon v-if="i < stage" n="check" :s="13" /><template v-else>{{ i + 1 }}</template></b
            >{{ $t(name) }}
          </div>
        </div>
        <template v-if="stage === 0">
          <h2>{{ $t('复现故障') }}</h2>
          <p>{{ $t(lab.goal) }}</p>
          <label for="lab-param" class="row param"
            >{{ $t(lab.slider) }}<b>{{ record.value }} {{ $t(lab.unit) }}</b></label
          >
          <input
            id="lab-param"
            type="range"
            :min="lab.range[0]"
            :max="lab.range[1]"
            :step="lab.range[2]"
            :value="record.value"
            @input="setParam(+$event.target.value)"
          />
          <div class="row limits">
            <span>{{ lab.range[0] }}</span><span>{{ lab.range[1] }}</span>
          </div>
          <p class="desc">{{ $t(lab.desc) }}</p>
          <button class="btn yellow" @click="start('fault')"><ToolIcon n="bolt" />{{ $t('注入故障') }}</button>
        </template>
        <template v-else-if="stage === 3">
          <h2>{{ record.completed ? $t('修复验证通过') : $t('验证修复') }}</h2>
          <p>{{ $t(lab.fixes[0].reason) }}</p>
          <div class="comparison">
            <span>{{ $t(run.result[lab.metric].label) }}</span>
            <b
              >{{ formatMetric(previous[lab.metric], t) }}<ToolIcon n="arrow-right" /><strong class="green">{{
                record.completed ? formatMetric(run.result[lab.metric], t) : $t('验证中')
              }}</strong></b
            >
          </div>
          <RouterLink v-if="record.completed" class="btn yellow" :to="'/tools/fault-lab/report/' + lab.id"
            >{{ $t('查看实验复盘') }}<ToolIcon n="arrow-right" :s="17"
          /></RouterLink>
          <button v-else class="btn" @click="seek(run.total)">
            {{ $t('查看回放终点') }}<ToolIcon n="player-skip-forward" :s="15" />
          </button>
        </template>
        <template v-else-if="!record.watched">
          <h2>{{ $t('观察故障') }}</h2>
          <p>{{ $t(lab.goal) }}</p>
          <p class="desc">{{ $t('注意指标变化。可以暂停回放，或者拖动下方的时间轴。') }}</p>
          <button class="btn" @click="seek(run.total)">{{ $t('跳到诊断') }}<ToolIcon n="player-skip-forward" :s="15" /></button>
        </template>
        <template v-else>
          <h2>{{ stage === 1 ? $t('定位原因') : $t('选择修复方案') }}</h2>
          <p v-if="stage === 2" class="success"><ToolIcon n="circle-check" :s="17" />{{ $t('诊断正确') }}</p>
          <p>{{ $t(stage === 1 ? lab.question : lab.feedback[lab.culprit]) }}</p>
          <div class="options" role="group" :aria-label="stage === 1 ? $t('故障原因') : $t('修复方式')">
            <button
              v-for="(index, i) in stage === 1 ? [0, 1, 2] : lab.order"
              :key="index"
              :aria-pressed="pick === index"
              @click="select(index)"
            >
              <b>{{ 'ABC'[i] }}</b><span>{{ $t(stage === 1 ? lab.choices[index] : lab.fixes[index].label) }}</span>
            </button>
          </div>
          <p v-if="error" class="explain" role="alert">{{ $t(error) }}</p>
          <button class="btn yellow" :disabled="pick === null || !!error" @click="choose">
            {{ stage === 1 ? $t('确认诊断') : $t('应用修复并回放') }}<ToolIcon n="arrow-right" :s="17" />
          </button>
          <template v-if="stage === 1">
            <button class="bare hint" :aria-expanded="hint" @click="toggleHint">
              <ToolIcon n="bulb" :s="16" />{{ hint ? $t('收起提示') : $t('给我一点提示') }}
            </button>
            <p v-if="hint" class="hint-text">{{ $t(lab.hint) }}</p>
          </template>
        </template>
      </aside>
      <Evidence :lab="lab" :run="run" :time="time" :phase="phase" @seek="seek" />
    </div>
    <dialog ref="reset" class="dialog-inner" aria-labelledby="lab-reset-title" data-lenis-prevent>
      <div class="row">
        <h2 id="lab-reset-title">{{ $t('重新开始这次实验？') }}</h2>
        <button class="square" :aria-label="$t('关闭')" @click="reset.close()"><ToolIcon n="x" /></button>
      </div>
      <p>{{ $t('将恢复默认参数并清除这次实验的进度。其他实验和收藏不受影响。') }}</p>
      <div class="actions end">
        <button class="btn" @click="reset.close()">{{ $t('取消') }}</button
        ><button class="btn primary" @click="resetRun">{{ $t('确认重置') }}</button>
      </div>
    </dialog>
  </div>
</template>
