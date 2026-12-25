<template>
  <div class="logs-view-page page-card">
    <div class="page-toolbar">
      <el-button type="primary" :loading="loading" @click="fetchList">刷新</el-button>
    </div>

    <div class="current-info">
      <span class="current-label">当前生效版本：</span>
      <el-tag v-if="currentVersion" type="success">
        {{ currentVersion.version }} ({{ currentVersion.date }})
      </el-tag>
      <el-tag v-else type="info">{{ loading ? '加载中…' : loadFailed ? '加载失败' : '暂无' }}</el-tag>
    </div>

    <div class="timeline">
      <div v-for="log in logs" :key="log.id" class="log-item">
        <div class="date">{{ log.date }}</div>
        <div class="content" :class="{ current: log.current }">
          <h2>
            {{ log.version }}
            <el-tag v-if="log.current" size="small" type="success" style="margin-left: 8px;">当前</el-tag>
          </h2>
          <ul>
            <li v-for="(change, i) in (log.changes || [])" :key="i">{{ change }}</li>
          </ul>
        </div>
      </div>
      <el-empty v-if="!loading && !logs.length" :description="loadFailed ? '加载失败，请刷新重试' : '暂无日志版本'" />
    </div>
  </div>
</template>

<script>
import { getLogList } from '@/api'

export default {
  name: 'LogsView',
  data() {
    return {
      loading: false,
      loadFailed: false,
      logs: [],
      currentVersion: null
    }
  },
  mounted() {
    this.fetchList()
  },
  beforeUnmount() {
    this.loading = false
  },
  methods: {
    async fetchList() {
      if (this.loading) return
      this.loading = true
      this.loadFailed = false
      try {
        const data = await getLogList({})
        if (!this.loading) return
        if (!Array.isArray(data)) throw new Error('日志内容格式异常')
        this.logs = data
        this.currentVersion = this.logs.find((i) => i.current) || null
      } catch (error) {
        if (!this.loading) return
        this.loadFailed = true
        console.error('获取日志内容失败:', error)
        this.$message.error('获取日志内容失败')
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.logs-view-page {
  padding: 16px;
}

.current-info {
  margin: 12px 0;
  padding: 10px 12px;
  background: var(--base);
  border: 1px solid var(--rule);
  border-radius: 8px;
}

.current-label {
  font-weight: 600;
  margin-right: 8px;
}

.timeline {
  margin-top: 14px;
  position: relative;
}

.timeline:before {
  content: '';
  position: absolute;
  left: 140px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--rule);
}

.log-item {
  position: relative;
  display: flex;
  gap: 18px;
  margin-bottom: 18px;
  padding-left: 0;
}

.date {
  width: 130px;
  text-align: right;
  color: #409eff;
  font-weight: 600;
  padding-right: 10px;
  flex: none;
}

.content {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  background: rgba(64, 158, 255, 0.06);
  border: 1px solid var(--rule);
  border-radius: 8px;
  padding: 12px 14px;
}

.content.current {
  border-color: #67c23a;
  background: rgba(103, 194, 58, 0.08);
}

.content h2 {
  margin: 0 0 8px 0;
  font-size: 16px;
  font-weight: 700;
}

.content ul {
  margin: 0;
  padding-left: 18px;
}

.content li {
  margin: 6px 0;
  color: var(--ink);
}

@media (max-width: 600px) {
  .timeline:before { display: none; }
  .log-item { flex-direction: column; gap: 6px; }
  .date { width: auto; text-align: left; }
}
</style>

