<script setup>
import { t } from '../../i18n/index.js'
import { computed } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import { formatMetric, simulate } from './engine.js'

const props = defineProps({ lab: Object, record: Object, next: Object })
defineEmits(['retry'])
const fault = computed(() => simulate(props.lab.id, props.record.value, 'fault').result)
const fixed = computed(() => simulate(props.lab.id, props.record.value, 'fixed').result)
</script>

<template>
  <div class="review">
    <div class="row crumb">
      <RouterLink class="back" :to="'/tools/fault-lab/run/' + lab.id"
        ><ToolIcon n="chevron-left" :s="16" />{{ $t('返回实验') }}</RouterLink
      >
      <RouterLink class="bare" to="/tools/fault-lab/runs">{{ $t('我的实验') }}<ToolIcon n="arrow-up-right" :s="16" /></RouterLink>
    </div>
    <div class="summary">
      <div>
        <span class="passed"><ToolIcon n="circle-check" :s="17" />{{ $t('修复验证通过') }}</span>
        <h1>{{ $t(lab.name) }}<span class="period">.</span></h1>
        <p>
          {{ $t('相同条件下重放，', 'Under the same conditions, the metric “') }}{{ $t(fault[lab.metric].label) }}{{ $t('从', '” dropped from') }} <b>{{ formatMetric(fault[lab.metric], t) }}</b> {{ $t('降至', 'to') }}
          <strong>{{ formatMetric(fixed[lab.metric], t) }}</strong>{{ $t('。', '.') }}
        </p>
        <small
          >{{ $t('本次实验 ·') }} {{ record.hint ? $t('查看过提示') : $t('未使用提示') }} ·
          {{ record.misses ? $t(`尝试调整 ${record.misses} 次`, `Retries · ${record.misses}`) : $t('首次判断正确') }}</small
        >
      </div>
      <img src="@/assets/imgs/fault-lab-debug.webp" :alt="$t('放大镜在电脑波形图上定位程序故障')" />
    </div>
    <div class="wrap-table surface">
      <div class="row">
        <h2>{{ $t('修复前后对比') }}</h2>
        <span>{{ $t(lab.slider) }} {{ record.value }} {{ $t(lab.unit) }}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>{{ $t('指标') }}</th>
            <th>{{ $t('注入故障后') }}</th>
            <th>{{ $t('应用修复后') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(m, k) in fixed" :key="m.label">
            <td>{{ $t(m.label) }}</td>
            <td :class="{ red: fault[k].bad }">{{ formatMetric(fault[k], t) }}</td>
            <td :class="{ green: fault[k].bad }">{{ formatMetric(m, t) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="lessons">
      <h2>{{ $t('故障复盘') }}</h2>
      <p>{{ $t(lab.feedback[lab.culprit]) }}{{ $t('', ' ') }}{{ $t(lab.fixes[0].reason) }}</p>
      <div class="pair">
        <div v-for="(code, k) in [lab.before, lab.after]" :key="k" class="surface codeblock">
          <small>{{ k ? $t('修复后') : $t('修复前') }} · {{ $t(lab.language) }}</small>
          <pre>{{ code }}</pre>
        </div>
      </div>
      <h3>{{ $t(lab.insight) }}</h3>
      <p>{{ $t(lab.tradeoff) }}</p>
    </div>
    <div class="actions review-actions">
      <button class="btn" @click="$emit('retry')"><ToolIcon n="rotate-clockwise" :s="17" />{{ $t('再做一次') }}</button>
      <RouterLink class="btn primary" :to="next ? '/tools/fault-lab/run/' + next.id : '/tools/fault-lab/runs'"
        >{{ next ? $t('下一个实验') : $t('我的实验') }}<ToolIcon n="arrow-right" :s="17"
      /></RouterLink>
    </div>
  </div>
</template>
