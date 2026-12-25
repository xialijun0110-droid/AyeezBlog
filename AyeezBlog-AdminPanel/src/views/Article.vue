<template>
  <section class="article-list page-card" :aria-busy="loading">
    <span class="edition">WRITING</span>
    <header>
      <h1>
        文章管理 <small v-if="!failed && (!loading || articles.length)">{{ total }} 篇</small>
      </h1>
      <el-button type="primary" @click="goToAddArticle">＋ 添加文章</el-button>
    </header>
    <div class="page-toolbar">
      <ListSearch v-model="searchKeyword" label="文章标题关键词" placeholder="请输入文章标题关键词"
        :search="handleSearch" :busy="loading" @clear="handleSearch" />
    </div>
    <el-skeleton v-if="loading && !articles.length" animated :rows="5" />
    <p v-else-if="failed" role="alert">
      获取文章列表失败 <el-button text @click="fetchArticles">重试</el-button>
    </p>
    <div class="empty" v-else-if="!articles.length">
      <el-empty :image-size="94" :description="appliedKeyword ? '没有匹配的文章' : '暂无文章'" />
    </div>
    <template v-else>
      <article v-for="row in articles" :key="row.id">
        <img v-if="row.cover" :src="normalizeCoverUrl(row.cover)" alt="封面" class="cover-img" loading="lazy" decoding="async" />
        <div class="details">
          <h2>{{ row.title }}</h2>
          <div class="badges" v-if="hasAnyBadge(row)">
            <span v-if="isTruthy(row.pinned)" class="pinned">置顶</span>
            <span v-if="isTruthy(row.featured)">推荐</span>
            <span v-if="isTruthy(row.editing)">正在编辑</span>
            <span v-if="isTruthy(row.water)">水</span>
          </div>
          <p class="time">
            <span>创建时间 {{ row.createTime || '—' }}</span>
            <span>更新时间 {{ row.updateTime || '—' }}</span>
          </p>
        </div>
        <div class="row-actions">
          <el-button size="small" :disabled="loading" @click="editArticle(row)">编辑</el-button>
          <el-button size="small" type="danger" text :disabled="loading" @click="deleteArticle(row)">删除</el-button>
        </div>
      </article>
    </template>
    <el-pagination
      v-if="!failed && total > effectivePageSize"
      v-model:current-page="currentPage"
      :page-size="effectivePageSize"
      :total="total"
      :pager-count="5"
      layout="prev, pager, next"
      @current-change="handlePageChange"
      class="page-pagination"
    />
  </section>
</template>

<script>
import { ElPagination } from 'element-plus'
import ListSearch from '@/components/ListSearch.vue'
import { getPostList, deletePost } from '@/api' // 引入接口
import { readPageState, savePageState } from '@/utils/navigation'

export default {
  components: { ElPagination, ListSearch },
  data() {
    const { currentPage = 1, searchKeyword = '', appliedKeyword = '' } = readPageState()
    return {
      requestId: 0,
      loading: false,
      failed: false,
      articles: [], // 文章列表
      total: 0, // 总数
      currentPage,
      pageSize: 10, // 每页条数
      effectivePageSize: 10, // 后端严格模式下可能覆盖请求值
      searchKeyword,
      appliedKeyword,
    }
  },
  mounted() {
    this.fetchArticles() // 初始化加载数据
  },
  beforeRouteLeave(to, from) {
    savePageState(from, {
      currentPage: this.currentPage, searchKeyword: this.searchKeyword, appliedKeyword: this.appliedKeyword
    })
  },
  beforeUnmount() {
    this.requestId++
  },
  methods: {
    async fetchArticles() {
      const id = ++this.requestId
      this.loading = true
      this.failed = false
      try {
        const data = await getPostList({
          page: this.currentPage,
          pageSize: this.pageSize,
          title: this.appliedKeyword || undefined,
        })

        if (id !== this.requestId) return
        this.effectivePageSize = data.pageSize || this.pageSize
        // 编辑或删除后最后一页可能已经消失，先回到有效页再更新列表。
        const last = Math.max(1, Math.ceil(data.total / this.effectivePageSize))
        if (this.currentPage > last) {
          this.currentPage = last
          return this.fetchArticles()
        }
        this.articles = data.rows
        this.total = data.total
        return data.total
      } catch (error) {
        if (id !== this.requestId) return
        console.error('获取文章列表失败:', error)
        this.failed = true
      } finally {
        if (id === this.requestId) this.loading = false
      }
    },
    handleSearch() {
      this.appliedKeyword = this.searchKeyword.trim()
      this.currentPage = 1
      return this.fetchArticles()
    },
    handlePageChange(page) {
      this.currentPage = page
      this.fetchArticles() // 切换页码重新加载数据
    },
    isTruthy(v) {
      return v === true || v === 1 || v === '1'
    },
    hasAnyBadge(row) {
      return (
        this.isTruthy(row?.pinned) ||
        this.isTruthy(row?.featured) ||
        this.isTruthy(row?.editing) ||
        this.isTruthy(row?.water)
      )
    },
    normalizeCoverUrl(url) {
      const raw = (url || '').trim()
      if (!raw) return ''
      if (raw.startsWith('/api/media/images/')) return raw
      if (/^https?:\/\//i.test(raw)) return raw
      if (/^\/\//.test(raw)) return `https:${raw}`
      return `https://${raw}`
    },
    editArticle(row) {
      this.$router.push(`/edit-article/${row.id}`)
    },
    deleteArticle(row) {
      this.$confirm(`确定删除文章 "${row.title}" 吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      })
        .then(async () => {
          try {
            await deletePost({ id: row.id })
            this.$message.success('删除成功')
            this.fetchArticles()
          } catch (error) {
            console.error('删除失败:', error)
            this.$message.error('删除失败，请稍后再试')
          }
        })
        .catch(() => {
          this.$message.info('已取消删除')
        })
    },
    goToAddArticle() {
      this.$router.push('/add-article') // 跳转到添加文章页面
    },
  },
}
</script>

<style scoped>
header,
article,
.time,
.badges {
  display: flex;
  align-items: center;
  gap: 16px;
}
header {
  margin: 12px 0 20px;
  justify-content: space-between;
}
h1 small {
  font: 13px var(--mono);
  color: var(--quiet);
  white-space: nowrap;
}
article,
.empty {
  border-top: 1px solid var(--thin);
  padding: 20px 0;
}
.cover-img {
  width: 102px;
  height: 70px;
  object-fit: cover;
  border-radius: 7px;
}
.details {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
h2 {
  font: 600 19px/1.4 var(--serif);
}
.time,
.badges {
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--quiet);
  margin-top: 7px;
  gap: 4px 12px;
}
.badges {
  gap: 6px;
}
.badges span {
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--wash);
}
.badges .pinned {
  background: var(--spot);
  color: #211c0e;
}
@media (max-width: 650px) {
  article {
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 10px;
  }
  .cover-img {
    width: 68px;
    height: 54px;
  }
  .row-actions {
    width: 100%;
    justify-content: flex-end;
  }
  .time {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
