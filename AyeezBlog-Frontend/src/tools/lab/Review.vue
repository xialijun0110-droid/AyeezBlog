<script setup>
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
        ><ToolIcon n="chevron-left" :s="16" />返回实验</RouterLink
      >
      <RouterLink class="bare" to="/tools/fault-lab/runs">我的实验<ToolIcon n="arrow-up-right" :s="16" /></RouterLink>
    </div>
    <div class="summary">
      <div>
        <span class="passed"><ToolIcon n="circle-check" :s="17" />修复验证通过</span>
        <h1>{{ lab.name }}<span class="period">.</span></h1>
        <p>
          相同条件下重放，{{ fault[lab.metric].label }}从 <b>{{ formatMetric(fault[lab.metric]) }}</b> 降至
          <strong>{{ formatMetric(fixed[lab.metric]) }}</strong>。
        </p>
        <small
          >本次实验 · {{ record.hint ? '查看过提示' : '未使用提示' }} ·
          {{ record.misses ? '尝试调整 ' + record.misses + ' 次' : '首次判断正确' }}</small
        >
      </div>
      <img src="@/assets/imgs/fault-lab-debug.webp" alt="放大镜在电脑波形图上定位程序故障" />
    </div>
    <div class="wrap-table surface">
      <div class="row">
        <h2>修复前后对比</h2>
        <span>{{ lab.slider }} {{ record.value }} {{ lab.unit }}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>指标</th>
            <th>注入故障后</th>
            <th>应用修复后</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(m, k) in fixed" :key="m.label">
            <td>{{ m.label }}</td>
            <td :class="{ red: fault[k].bad }">{{ formatMetric(fault[k]) }}</td>
            <td :class="{ green: fault[k].bad }">{{ formatMetric(m) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="lessons">
      <h2>故障复盘</h2>
      <p>{{ lab.feedback[lab.culprit] }}{{ lab.fixes[0].reason }}</p>
      <div class="pair">
        <div v-for="(code, k) in [lab.before, lab.after]" :key="k" class="surface codeblock">
          <small>{{ k ? '修复后' : '修复前' }} · {{ lab.language }}</small>
          <pre>{{ code }}</pre>
        </div>
      </div>
      <h3>{{ lab.insight }}</h3>
      <p>{{ lab.tradeoff }}</p>
    </div>
    <div class="actions review-actions">
      <button class="btn" @click="$emit('retry')"><ToolIcon n="rotate-clockwise" :s="17" />再做一次</button>
      <RouterLink class="btn primary" :to="next ? '/tools/fault-lab/run/' + next.id : '/tools/fault-lab/runs'"
        >{{ next ? '下一个实验' : '我的实验' }}<ToolIcon n="arrow-right" :s="17"
      /></RouterLink>
    </div>
  </div>
</template>
