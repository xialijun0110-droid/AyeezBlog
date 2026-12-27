<script setup>
import { computed, ref, watch } from 'vue'
import { center, settings } from './member'
const current = new Date().getFullYear(),
  year = ref(current),
  report = ref(),
  error = ref('')
async function load(value) {
  report.value = null
  error.value = ''
  try {
    const data = await center('report?year=' + value)
    if (year.value === value) report.value = data
  } catch (e) {
    if (year.value === value) error.value = e.message
  }
}
watch(year, load, { immediate: true })
const totals = computed(() => {
  const result = { read: 0, comment: 0, note: 0, write: 0 }
  for (const d of report.value.days) result[d.kind] += Number(d.amount)
  return result
})
const days = computed(() => {
  const amounts = {}
  for (const d of report.value.days)
    amounts[d.dateKey] =
      (amounts[d.dateKey] || 0) + (d.kind === 'read' ? Math.ceil(d.amount / 60) : Number(d.amount))
  const first = Date.UTC(year.value, 0, 1)
  const all = Array(new Date(first).getUTCDay()).fill(null)
  for (let t = first; t < Date.UTC(year.value + 1, 0, 1); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10)
    const n = amounts[date] || 0
    all.push({ date, n, level: n > 20 ? 4 : n > 8 ? 3 : n > 2 ? 2 : n ? 1 : 0 })
  }
  return all
})
const active = computed(() => days.value.filter((d) => d?.n).length)
const reading = computed(() => report.value.days
  .filter(d => d.kind === 'read' && d.amount > 0)
  .sort((a, b) => b.dateKey.localeCompare(a.dateKey)))
const badges = computed(() => ({
  初次摘录: totals.value.note > 0,
  阅读一小时: totals.value.read >= 3600,
  热心交流: totals.value.comment >= 5,
  '活跃 30 天': active.value >= 30,
  开始创作: totals.value.write > 0,
}))
</script>
<template>
  <section class="panel">
    <div class="row">
      <h2>{{ $t('阅读与创作') }}</h2>
      <select :aria-label="$t('年份')" v-model="year">
        <option v-for="i in 10" :key="i" :value="current + 1 - i">{{ current + 1 - i }}</option>
      </select>
    </div>
    <p v-if="error" role="alert">{{ $t(error) }} <button @click="load(year)">{{ $t('重试') }}</button></p>
    <template v-else-if="report">
      <div class="numbers settings-group">
        <div
          v-for="(value, key) in {
            活跃天数: active,
            阅读分钟: Math.floor(totals.read / 60),
            新增笔记: totals.note,
            评论回复: totals.comment,
            文章保存: totals.write,
          }"
          :key="key"
        >
          <strong>{{ value }}</strong
          ><small>{{ $t(key) }}</small>
        </div>
      </div>
      <div class="settings-group year-map">
        <div class="calendar" tabindex="0" :aria-label="$t('每日活跃热力图，颜色越深活动越多')">
          <i
            v-for="(d, i) in days"
            :key="i"
            :data-level="d?.level"
            :title="d ? d.date + ' · ' + d.n + $t(' 点', d.n === 1 ? ' point' : ' points') : ''"
          ></i>
        </div>
        <small
          >{{ $t('按北京时间统计，每日阅读分钟向上取整，与新增笔记、评论和文章保存次数相加。仅统计启用后发生的活动。') }}</small
        >
        <p v-if="settings.history !== '1'">
          <router-link to="/account?tab=preferences">{{ $t('开启阅读记录，查看时间和主题 ↗') }}</router-link>
        </p>
      </div>
      <h2>{{ $t('阅读主题') }}</h2>
      <div class="settings-group">
        <p v-if="!report.topics.length">{{ $t('这一年暂无阅读记录。') }}</p>
        <div v-for="t in report.topics" :key="t.topic" class="line">
          {{ t.topic }} <strong>{{ t.total }} {{ $t('篇', Number(t.total) === 1 ? 'post' : 'posts') }}</strong>
        </div>
        <details v-if="reading.length">
          <summary>{{ $t('阅读时间轴') }}</summary>
          <div class="reading-days" data-lenis-prevent>
            <div v-for="day in reading" :key="day.dateKey" class="line">
              <time>{{ day.dateKey }}</time>
              <span>{{ Math.ceil(day.amount / 60) }} {{ $t('分钟', 'min') }}</span>
            </div>
          </div>
        </details>
      </div>
      <h2>{{ $t('年度徽章') }}</h2>
      <div class="actions badges">
        <span v-for="(ok, name) in badges" :key="name" :class="{ earned: ok }"
          >{{ ok ? '✓' : '○' }} {{ $t(name) }}</span
        >
      </div>
    </template>
    <div v-else class="member-loading" role="status">{{ $t('正在统计…') }}</div>
  </section>
</template>
<style scoped>
summary { font-size: 18px; font-weight: 600; cursor: pointer; padding-block: 14px; }
.reading-days { max-height: 280px; overflow-y: auto; }
.numbers {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
  text-align: center;
  margin: 20px 0;
}
.numbers strong {
  font: 650 26px system-ui;
  font-variant-numeric: tabular-nums;
}
.calendar {
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  grid-auto-flow: column;
  gap: 3px;
  grid-auto-columns: minmax(9px, 1fr);
  overflow: auto;
  padding-bottom: 12px;
}
i {
  aspect-ratio: 1;
  border-radius: 2px;
}
i[data-level] {
  background: var(--wash);
}
i[data-level='1'] {
  background: color-mix(in srgb, var(--spot) 22%, var(--wash));
}
i[data-level='2'] {
  background: color-mix(in srgb, var(--spot) 46%, var(--wash));
}
i[data-level='3'] {
  background: color-mix(in srgb, var(--spot) 72%, var(--wash));
}
i[data-level='4'] {
  background: color-mix(in srgb, var(--spot) 100%, var(--wash));
}
.badges span {
  padding: 6px 12px;
  border: 1px solid var(--rule);
  border-radius: 99px;
  color: var(--quiet);
}
.earned {
  background: var(--tint);
  color: var(--ink);
}
@container (max-width: 530px) {
  .numbers { grid-template-columns: repeat(6, 1fr); gap: 14px 0; }
  .numbers div { grid-column: span 2; }
  .numbers div:nth-child(-n+2) { grid-column: span 3; }
  .numbers strong { font-size: 22px; }
  .calendar { gap: 2px; grid-auto-columns: minmax(3px, 1fr); }
}
</style>
