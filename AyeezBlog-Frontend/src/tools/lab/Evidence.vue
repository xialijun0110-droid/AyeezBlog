<script setup>
import { computed, ref, watch } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import { traceAt } from './engine.js'

const props = defineProps({ lab: Object, run: Object, time: Number, phase: String })
defineEmits(['seek'])
const tabs = { 系统日志: 'terminal-2', 请求明细: 'table', 代码片段: 'code' }
const tab = ref('系统日志')
const logArea = ref(null)
const logs = computed(() => props.run.logs.filter((row) => row.at <= props.time))
const rows = computed(() => traceAt(props.run, props.time))
watch(
  [logArea, () => logs.value.length],
  () => {
    if (logArea.value) logArea.value.scrollTop = logArea.value.scrollHeight
  },
  { flush: 'post' }
)
</script>

<template>
  <section class="surface evidence">
    <div class="row evidence-head">
      <div class="tabs" role="group" :aria-label="$t('排查工具')">
        <button v-for="(_, name) in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name">
          {{ $t(name) }}
        </button>
      </div>
      <ToolIcon :n="tabs[tab]" :s="17" />
    </div>
    <div v-if="tab === '系统日志'" ref="logArea" class="logs" data-lenis-prevent>
      <button v-for="({ at, text, level }, i) in logs" :key="i" :title="$t('回到这个时间点')" @click="$emit('seek', at)">
        <time>{{ Math.round(at * 10) / 10 }} ms</time><b :class="level">{{ level }}</b
        ><span>{{ text }}</span>
      </button>
    </div>
    <div v-else-if="tab === '请求明细'" class="tracearea" data-lenis-prevent>
      <table>
        <thead>
          <tr>
            <th v-for="col in run.cols" :key="col">{{ col === '返回' ? $t(col, 'Received') : $t(col) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in rows" :key="i">
            <td v-for="(value, k) in row" :key="k">{{ $t(value) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="codeblock" data-lenis-prevent>
      <small>{{ phase === 'fixed' ? $t('修复后') : $t('当前实现') }} · {{ $t(lab.language) }}</small>
      <pre>{{ phase === 'fixed' ? lab.after : lab.before }}</pre>
    </div>
  </section>
</template>
