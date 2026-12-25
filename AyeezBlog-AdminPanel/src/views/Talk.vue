<template>
  <div class="talk-list page-card">
    <div class="page-toolbar">
      <ListSearch v-model="searchKeyword" placeholder="搜索说说内容关键词"
        :filter="publishedFilter" :search="handleSearch" :busy="loading" @clear="handleSearch">
        <el-select v-model="publishedFilter" placeholder="发布状态" aria-label="发布状态" class="toolbar-select" clearable>
          <el-option label="已发布" :value="1" />
          <el-option label="草稿/下线" :value="0" />
        </el-select>
      </ListSearch>
      <el-button type="success" @click="goToAdd">发布说说</el-button>
    </div>

    <p v-if="failed" role="alert">
      获取说说列表失败 <el-button text @click="fetchRows">重试</el-button>
    </p>
    <div v-else class="table-wrap" :aria-busy="loading">
      <el-table :data="rows" :empty-text="loading ? '正在加载…' : '暂无数据'" stripe style="width: 100%;">
        <el-table-column prop="id" label="ID" width="90" />
        <el-table-column label="内容" min-width="380">
          <template #default="{ row }">
            <div class="talk-content" :title="row.content || ''">{{ row.content || '' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="图片" width="90" align="center">
          <template #default="{ row }">
            <span>{{ imageCount(row.images) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="row.published === 1 ? 'success' : 'info'">
              {{ row.published === 1 ? '已发布' : '草稿/下线' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column prop="updatedAt" label="更新时间" width="170" />
        <el-table-column label="操作" width="200">
          <template #default="{ row }">
            <div class="row-actions">
              <el-button size="small" type="primary" :disabled="loading" @click="editRow(row)">编辑</el-button>
              <el-button size="small" type="danger" :disabled="loading" @click="deleteRow(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-pagination
      v-if="!failed && total"
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :total="total"
      layout="prev, pager, next"
      @current-change="handlePageChange"
      class="page-pagination"
    />
  </div>
</template>

<script>
import { ElOption, ElPagination, ElSelect, ElTable, ElTableColumn } from 'element-plus'
import ListSearch from '@/components/ListSearch.vue'
import { getTalkList, deleteTalk } from '@/api'
import { readPageState, savePageState } from '@/utils/navigation'

export default {
  components: { ElOption, ElPagination, ElSelect, ElTable, ElTableColumn, ListSearch },
  name: 'Talk',
  data() {
    const { currentPage = 1, searchKeyword = '', publishedFilter, applied = {} } = readPageState()
    return {
      requestId: 0,
      loading: false,
      failed: false,
      rows: [],
      total: 0,
      currentPage,
      pageSize: 10,
      searchKeyword,
      applied,
      publishedFilter
    }
  },
  mounted() {
    this.fetchRows()
  },
  beforeRouteLeave(to, from) {
    savePageState(from, {
      currentPage: this.currentPage, searchKeyword: this.searchKeyword,
      publishedFilter: this.publishedFilter, applied: { ...this.applied }
    })
  },
  beforeUnmount() {
    this.requestId++
  },
  methods: {
    imageCount(images) {
      if (!images) return 0
      try {
        const arr = JSON.parse(images)
        return Array.isArray(arr) ? arr.length : 0
      } catch (_) {
        return 0
      }
    },
    async fetchRows() {
      const id = ++this.requestId
      this.loading = true
      this.failed = false
      try {
        const data = await getTalkList({
          page: this.currentPage,
          pageSize: this.pageSize,
          ...this.applied
        })
        if (id !== this.requestId) return
        const last = Math.max(1, Math.ceil(data.total / this.pageSize))
        if (this.currentPage > last) {
          this.currentPage = last
          return this.fetchRows()
        }
        this.rows = data.rows || []
        this.total = data.total || 0
        return data.total
      } catch (e) {
        if (id !== this.requestId) return
        this.failed = true
        console.error('获取说说列表失败:', e)
      } finally {
        if (id === this.requestId) this.loading = false
      }
    },
    handleSearch() {
      this.applied = { keyword: this.searchKeyword.trim() || undefined, published: this.publishedFilter }
      this.currentPage = 1
      return this.fetchRows()
    },
    handlePageChange(page) {
      this.currentPage = page
      this.fetchRows()
    },
    goToAdd() {
      this.$router.push('/add-talk')
    },
    editRow(row) {
      this.$router.push(`/edit-talk/${row.id}`)
    },
    deleteRow(row) {
      this.$confirm(`确定删除这条说说吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
        .then(async () => {
          await deleteTalk({ id: row.id })
          this.$message.success('删除成功')
          this.fetchRows()
        })
        .catch(() => {
          this.$message.info('已取消删除')
        })
    }
  }
}
</script>

<style scoped>
.talk-list {
  padding: 16px;
}

.page-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.toolbar-select {
  width: 160px;
}

.talk-content {
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--ink);
}
</style>

