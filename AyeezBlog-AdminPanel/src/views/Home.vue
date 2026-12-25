<template>
  <div class="dashboard">
    <div class="dashboard-head">
      <div class="head-left">
        <span class="edition">OVERVIEW</span>
        <h2 class="head-title">管理控制台</h2>
      </div>

      <div class="head-right">
        <el-date-picker
          v-model="dateRange"
          size="default"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          format="YYYY-MM-DD"
          unlink-panels
          :shortcuts="rangeShortcuts"
          class="date-range"
          @change="loadDashboard"
        />
        <el-button type="primary" size="default" :loading="loadingDashboard" @click="loadDashboard">
          刷新流量
        </el-button>
      </div>
    </div>

    <el-alert v-if="dashboardFailed" type="error" :closable="false" title="流量数据加载失败，请点击「刷新流量」重试。" />
    <el-skeleton v-else-if="loadingDashboard && !loaded" :rows="4"/>
    <div class="metric-row" v-show="!dashboardFailed && loaded">
      <el-card shadow="never" class="metric-card">
        <div class="metric-label">总访问量（PV）</div>
        <div class="metric-value">{{ pageViews || 0 }}</div>
        <div class="metric-extra">今日 PV：{{ todayPoint.pageViews }}</div>
      </el-card>

      <el-card shadow="never" class="metric-card">
        <div class="metric-label">总访客量（UV）</div>
        <div class="metric-value">{{ uniqueVisitors || 0 }}</div>
        <div class="metric-extra">今日 UV：{{ todayPoint.uniqueVisitors }}</div>
      </el-card>
    </div>

    <p class="chart-empty" v-if="!dashboardFailed && !loadingDashboard && !history.length">所选日期暂无访问趋势</p>
    <el-alert v-if="chartFailed && !dashboardFailed" type="error" :closable="false" title="图表加载失败，请点击「刷新流量」重试。" />
    <el-row :gutter="16" class="chart-row" v-show="!dashboardFailed && !chartFailed && history.length">
      <el-col :span="24" :lg="12">
        <el-card shadow="never" class="chart-card">
          <template #header>
            <span>累计 PV/UV（可叠加）</span>
          </template>
          <div class="chart-controls">
            <el-checkbox-group v-model="legendSelectedTotal" @change="updateTotalLegend">
              <el-checkbox value="累计 PV">累计 PV</el-checkbox>
              <el-checkbox value="累计 UV">累计 UV</el-checkbox>
              <el-checkbox value="PV（日）">PV（日）</el-checkbox>
              <el-checkbox value="UV（日）">UV（日）</el-checkbox>
            </el-checkbox-group>
          </div>
          <div ref="totalChartRef" class="chart"></div>
        </el-card>
      </el-col>

      <el-col :span="24" :lg="12">
        <el-card shadow="never" class="chart-card">
          <template #header>
            <span>每日 PV/UV（可叠加）</span>
          </template>
          <div class="chart-controls">
            <el-checkbox-group v-model="legendSelectedDaily" @change="updateDailyLegend">
              <el-checkbox value="PV（日）">PV（日）</el-checkbox>
              <el-checkbox value="UV（日）">UV（日）</el-checkbox>
              <el-checkbox value="累计 PV">累计 PV</el-checkbox>
              <el-checkbox value="累计 UV">累计 UV</el-checkbox>
            </el-checkbox-group>
          </div>
          <div ref="dailyChartRef" class="chart"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="comments-card">
      <template #header>
        <div class="comments-head">
          <span>最新评论列表</span>
          <div class="head-actions">
            <el-button text size="small" :loading="loadingComments" @click="loadLatestComments">
              刷新
            </el-button>
          </div>
        </div>
      </template>

      <div v-if="loadingComments" class="loading-wrap">
        <el-skeleton :rows="8" animated />
      </div>

      <el-alert v-else-if="commentsFailed" type="error" :closable="false" title="最新评论加载失败，请刷新重试。" />
      <el-table v-else :data="latestComments" max-height="320" empty-text="暂无最新评论数据" style="width: 100%;">
        <el-table-column prop="nick" label="昵称" width="130" />
        <el-table-column prop="timeText" label="时间" width="190" />
        <el-table-column prop="page" label="页面" width="180" />
        <el-table-column label="内容">
          <template #default="scope">
            <div class="comment-text" :title="scope.row.text">
              {{ scope.row.text }}
            </div>
          </template>
        </el-table-column>
      </el-table>

    </el-card>
  </div>
</template>

<script>
import { ElCard, ElCol, ElDatePicker, ElRow, ElTable, ElTableColumn } from 'element-plus'
import { markRaw } from 'vue'
import request from '@/utils/request'
import { setCommentsUrl } from '@/utils/twikoo'
import { readPageState, savePageState } from '@/utils/navigation'
import { getAdminDashboardStats, getPostList } from '@/api'
import { htmlToText, mapCommentPathToPagePath, twikooKeysForUrl, twikooCommentGet } from '@/utils/twikoo'

const pad2 = (n) => (n < 10 ? `0${n}` : `${n}`)
const formatYmd = (d) => {
  const x = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`
}
const lastNDaysRange = (n) => {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - (n - 1))
  return [formatYmd(start), formatYmd(end)]
}

let initChart

export default {
  components: { ElCard, ElCol, ElDatePicker, ElRow, ElTable, ElTableColumn },
  name: 'Home',
  data() {
    const saved = readPageState()
    return {
      dateRange: saved.dateRange || lastNDaysRange(14),
      disposed: false,
      statsRequest: 0,
      loaded: false,
      chartFailed: false,

      loadingDashboard: true,
      dashboardFailed: false,
      commentsFailed: false,
      loadingComments: false,

      pageViews: 0,
      uniqueVisitors: 0,
      history: [],

      totalChart: null,
      dailyChart: null,
      // 图表图例选中状态（用于手动控制叠加）
      legendSelectedTotal: saved.totalLegend || ['累计 PV', '累计 UV'],
      legendSelectedDaily: saved.dailyLegend || ['PV（日）', 'UV（日）'],

      latestComments: [],

      rangeShortcuts: [
        {
          text: '最近 7 天',
          value: () => lastNDaysRange(7),
        },
        {
          text: '最近 14 天',
          value: () => lastNDaysRange(14),
        },
        {
          text: '最近 30 天',
          value: () => lastNDaysRange(30),
        },
      ],
    }
  },
  computed: {
    todayPoint() {
      const list = Array.isArray(this.history) ? this.history : []
      if (!list.length) return { pageViews: 0, uniqueVisitors: 0 }
      const last = list[list.length - 1] || {}
      return {
        pageViews: last.pageViews || 0,
        uniqueVisitors: last.uniqueVisitors || 0,
      }
    },
  },
  mounted() {
    this.themeObserver = new MutationObserver(() => this.renderCharts())
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    this.loadDashboard()
    this.loadLatestComments()
    window.addEventListener('resize', this.handleResize)
  },
  beforeRouteLeave(to, from) {
    savePageState(from, {
      dateRange: [...(this.dateRange || [])],
      totalLegend: [...this.legendSelectedTotal], dailyLegend: [...this.legendSelectedDaily],
    })
  },
  beforeUnmount() {
    this.statsRequest++
    this.disposed = true
    cancelAnimationFrame(this.resizeFrame)
    this.themeObserver?.disconnect()
    window.removeEventListener('resize', this.handleResize)
    if (this.totalChart) this.totalChart.dispose()
    if (this.dailyChart) this.dailyChart.dispose()
  },
  methods: {
    async loadDashboard() {
      const requestId = ++this.statsRequest
      this.loadingDashboard = true
      this.dashboardFailed = false
      this.chartFailed = false
      // 工作台挂载后再并行取趋势图与数据。图表下载失败不能阻塞指标，也不能在快速离开时产生未处理的拒绝。
      const charts = initChart ? null : import('@/utils/dashboardCharts').catch(error => ({ error }))
      try {
        const [startDate, endDate] = Array.isArray(this.dateRange) ? this.dateRange : []
        const params =
          startDate && endDate
            ? { startDate, endDate }
            : { days: 14 }
        const data = await getAdminDashboardStats(params)
        if (requestId !== this.statsRequest) return
        this.pageViews = data?.pageViews || 0
        this.uniqueVisitors = data?.uniqueVisitors || 0
        this.history = Array.isArray(data?.history) ? data.history : []
        this.loaded = true
      } catch (e) {
        if (requestId !== this.statsRequest) return
        this.dashboardFailed = true
        console.error('加载仪表盘流量失败:', e)
        return
      } finally {
        if (requestId === this.statsRequest) this.loadingDashboard = false
      }
      if (!this.history.length) return
      try {
        if (!initChart) {
          const result = await charts
          if (result.error) throw result.error
          initChart = result.init
        }
        await this.$nextTick()
        if (requestId === this.statsRequest) this.renderCharts()
      } catch (e) {
        if (requestId !== this.statsRequest) return
        this.chartFailed = true
        console.error('绘制访问趋势失败:', e)
      }
    },

    renderCharts() {
      if (!initChart || this.disposed || this.loadingDashboard || this.dashboardFailed || !this.history.length) return

      const totalEl = this.$refs.totalChartRef
      const dailyEl = this.$refs.dailyChartRef
      if (!totalEl || !dailyEl) return

      if (!this.totalChart) this.totalChart = markRaw(initChart(totalEl))
      if (!this.dailyChart) this.dailyChart = markRaw(initChart(dailyEl))

      const xData = this.history.map((i) => i.date)
      const pvData = this.history.map((i) => i.pageViews || 0)
      const uvData = this.history.map((i) => i.uniqueVisitors || 0)

      // 在前端把“日新增”转换成“累计总量趋势”
      const pvTotalData = []
      const uvTotalData = []
      let pvSum = 0
      let uvSum = 0
      for (let i = 0; i < this.history.length; i++) {
        pvSum += Number(pvData[i] || 0)
        uvSum += Number(uvData[i] || 0)
        pvTotalData.push(pvSum)
        uvTotalData.push(uvSum)
      }

      // 图表使用画布绘制，切换主题时需重新取色。
      const dark = document.documentElement.classList.contains('dark')
      const styles = getComputedStyle(document.documentElement)
      const ink = styles.getPropertyValue('--ink').trim()
      const muted = styles.getPropertyValue('--quiet').trim()
      const gold = dark ? '#ffda51' : '#bb8105'
      const baseLegend = {
        textStyle: { color: muted },
        show: true,
        type: 'scroll',
        orient: 'horizontal',
        top: 6,
        data: ['PV（日）', 'UV（日）', '累计 PV', '累计 UV'],
        // 曲线显隐由外部 checkbox 控制；禁用 legend 点击，避免交互偶发失效
        selectedMode: false,
      }

      const baseCommon = {
        animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationDuration: 220,
        animationDurationUpdate: 160,
        tooltip: { trigger: 'axis' },
        grid: { left: 10, right: 10, bottom: 0, top: 60, containLabel: true },
        xAxis: { type: 'category', data: xData, boundaryGap: false, axisLabel: { color: muted } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: dark ? '#363632' : '#eeede9' } }, axisLabel: { color: muted } },
        series: [
          {
            name: 'PV（日）',
            type: 'line',
            data: pvData,
            smooth: true,
            lineStyle: { width: 2 },
            itemStyle: { color: ink },
            areaStyle: { opacity: 0.03 },
          },
          {
            name: 'UV（日）',
            type: 'line',
            data: uvData,
            smooth: true,
            lineStyle: { width: 2 },
            itemStyle: { color: gold },
            areaStyle: { opacity: 0.03 },
          },
          {
            name: '累计 PV',
            type: 'line',
            data: pvTotalData,
            smooth: true,
            lineStyle: { width: 2 },
            itemStyle: { color: dark ? '#b9bab8' : '#707270' },
            areaStyle: { opacity: 0.08 },
          },
          {
            name: '累计 UV',
            type: 'line',
            data: uvTotalData,
            smooth: true,
            lineStyle: { width: 2 },
            itemStyle: { color: dark ? '#dba162' : '#996038' },
            areaStyle: { opacity: 0.08 },
          },
        ],
      }

      // 默认：累计图叠加累计两条；每日图叠加每日两条
      const totalOption = {
        ...baseCommon,
        legend: {
          ...baseLegend,
          selected: this.buildLegendSelected(this.legendSelectedTotal),
        },
      }

      const dailyOption = {
        ...baseCommon,
        legend: {
          ...baseLegend,
          selected: this.buildLegendSelected(this.legendSelectedDaily),
        },
      }

      this.resizeCharts()
      this.totalChart.setOption(totalOption)
      this.dailyChart.setOption(dailyOption)
    },

    buildLegendSelected(list) {
      const names = ['PV（日）', 'UV（日）', '累计 PV', '累计 UV']
      const selected = {}
      names.forEach((n) => {
        selected[n] = Array.isArray(list) ? list.includes(n) : false
      })
      return selected
    },

    updateTotalLegend() {
      if (!this.totalChart) return
      const selected = this.buildLegendSelected(this.legendSelectedTotal)
      this.totalChart.setOption({ legend: { selected } })
    },

    updateDailyLegend() {
      if (!this.dailyChart) return
      const selected = this.buildLegendSelected(this.legendSelectedDaily)
      this.dailyChart.setOption({ legend: { selected } })
    },

    handleResize() {
      if (this.resizeFrame) return
      this.resizeFrame = requestAnimationFrame(() => {
        this.resizeFrame = null
        this.resizeCharts()
      })
    },
    resizeCharts() {
      for (const chart of [this.totalChart, this.dailyChart]) {
        if (!chart) continue
        const el = chart.getDom()
        if (el.clientWidth && (el.clientWidth !== chart.getWidth() || el.clientHeight !== chart.getHeight())) chart.resize()
      }
    },

    formatTime(created) {
      const ts = typeof created === 'number' ? created : Number(created)
      if (!ts || Number.isNaN(ts)) return ''
      const d = new Date(ts)
      if (Number.isNaN(d.getTime())) return ''
      return d.toLocaleString('zh-CN', { hour12: false })
    },

    async fetchTopCommentsForUrl(rawUrl, limitPerUrl = 3) {
      const keys = twikooKeysForUrl(rawUrl)
      const dedup = new Map()

      for (const k of keys) {
        if (this.disposed || dedup.size >= limitPerUrl) break
        const res = await twikooCommentGet({ url: k })
        const data = Array.isArray(res?.data) ? res.data : []
        for (const c of data) {
          if (!c || !c.id) continue
          if (dedup.has(c.id)) continue

          const text = c.commentText || c.text || htmlToText(c.comment)
          dedup.set(c.id, {
            id: c.id,
            nick: c.nick || '匿名',
            created: c.created,
            page: mapCommentPathToPagePath(rawUrl),
            text,
          })
        }
      }

      return Array.from(dedup.values()).slice(0, limitPerUrl)
    },

    async loadLatestComments() {
      this.loadingComments = true
      this.commentsFailed = false
      this.latestComments = []
      try {
        const site = await request.get('/admin/studio/site')
        if (this.disposed) return
        if (!site.comments && !import.meta.env.VITE_TWIKOO_URL) return
        setCommentsUrl(site.comments)
        const resp = await getPostList({ page: 1, pageSize: 20, orderBy: 'update_time', orderType: 'desc' })
        const posts = resp?.rows || []

        // 为了避免拉全站所有页面，这里取“最新评论更可能出现的页面”：
        // 1) 留言页 /comments、友链页 /link
        // 2) 最近更新的若干篇文章（取前 8 篇）
        const urlKeys = ['/comments', '/link', ...posts.slice(0, 8).map((p) => `/posts/${p.id}`)]

        const out = []
        const concurrency = 3
        let idx = 0
        let failedPages = 0

        const worker = async () => {
          while (!this.disposed && idx < urlKeys.length) {
            const u = urlKeys[idx++]
            try {
              const items = await this.fetchTopCommentsForUrl(u, 3)
              out.push(...items)
            } catch (e) {
              failedPages++
              console.warn('拉取评论失败:', u, e)
            }
          }
        }

        const workers = Array.from({ length: Math.min(concurrency, urlKeys.length) }, () => worker())
        await Promise.all(workers)
        this.commentsFailed = failedPages === urlKeys.length

        const dedup = new Map()
        for (const c of out) {
          if (!c?.id) continue
          dedup.set(c.id, c)
        }

        const list = Array.from(dedup.values())
          .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
          .slice(0, 10)
          .map((x) => ({
            ...x,
            timeText: this.formatTime(x.created),
            text: x.text || '',
          }))

        this.latestComments = list
      } catch (e) {
        console.error('加载最新评论失败:', e)
        this.commentsFailed = true
      } finally {
        this.loadingComments = false
      }
    },
  },
}
</script>

<style scoped>
.dashboard {
  max-width: 1240px;
  margin: 0 auto;
}

.dashboard-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 26px;
}

.head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.date-range {
  width: 280px;
}

.metric-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 16px;
}

.metric-card {
  min-height: 110px;
  position:relative;
}

.metric-label {
  color: var(--quiet);
  font-size: 13px;
  margin-bottom: 8px;
}

.metric-value {
  font: 36px/1.15 var(--mono);
  font-weight: 700;
  color: var(--ink);
}

.metric-extra {
  margin-top: 8px;
  color: var(--quiet);
  font-size: 13px;
}

.chart-empty {text-align:center;padding:24px 0;color:var(--quiet)}
.chart-row {
  margin-bottom: 16px;
}

.chart {
  height: 320px;
  width: 100%;
}

.chart-controls {
  margin-bottom: 8px;
  font-size: 12px;
}
.chart-controls :deep(.el-checkbox-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
}
.chart-controls :deep(.el-checkbox) {
  margin-right: 0;
}

.comments-card {
  margin-top: 16px;
}

.comments-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.comment-text {
  max-width: 560px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.loading-wrap {
  padding: 6px 0;
}

.metric-card::after {
  content: '';
  position: absolute;
  right: 22px;
  top: 24px;
  width: 32px;
  height: 9px;
  background: repeating-linear-gradient(-45deg, currentColor 0 1px, transparent 1px 4px);
  color: var(--quiet);
}
.metric-card + .metric-card::after {color:var(--note)}
.chart-row{row-gap:16px}
@media (max-width: 960px) {
  .dashboard-head {align-items:flex-start;flex-direction:column}
  .head-right{width:100%;flex-wrap:wrap}
  .head-right :deep(.el-date-editor){max-width:100%;min-width:210px;width:auto;flex:1}
}
@media (max-width: 768px) {
  .metric-row { gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)) }
  .metric-row :deep(.el-card__body) { padding: 14px }
  .metric-card::after { display: none }
  .metric-value { font-size: 26px; overflow-wrap:anywhere }
  .chart {
    height: 260px;
  }
  .chart-row {
    margin-bottom: 12px;
  }

  :deep(.chart-controls .el-checkbox-group) {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
}
</style>
