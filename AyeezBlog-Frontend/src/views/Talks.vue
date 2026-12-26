<template>
  <div class="talks">
    <div class="talks-layout">
      <div class="talks-main">
        <div v-if="journalLoading && reserved.journals !== null" class="journals motion-loading" role="status"
          :style="{ minHeight: reserved.journals }">正在读取随笔…</div>
        <p v-else-if="journalError" role="alert">随笔加载失败。<button @click="loadJournal">重试</button></p>
        <section v-else-if="journals.length" ref="journalSection" class="journals">
          <div class="journal-heading">
            <h2>生活随笔</h2>
            <router-link :to="{path:'/archive',query:{topic:$site.showcase.journalTopic}}">查看全部随笔 ↗</router-link>
          </div>
          <PostRows :posts="journals.slice(0,5)" />
        </section>
        <div v-if="loading" class="state motion-loading" role="status">加载中…</div>
        <div v-else-if="error" class="state state--error" role="alert">说说加载失败。<button @click="load">重试</button></div>
        <div v-else-if="!items.length && !journals.length && !journalLoading && !journalError" class="state" role="status">还没有说说。</div>

        <div v-else-if="items.length" class="talk-list">
          <h2>说说</h2>
          <article v-for="t in items" :key="t.id" class="talk-card project-glass"
            data-no-trail v-on="posterEvents" @click="goDetail(t.id)">
            <div class="moment">
              <img class="avatar" :src="authorAvatar" alt="" />
              <div class="moment-main">
                <div class="moment-head">
                  <div class="nick">{{ authorName }}</div>
                  <div class="meta">
                    <span class="time">{{ formatTime(t.createdAt) }}</span>
                    <router-link
                      class="id"
                      :to="{ name: 'TalkDetail', params: { id: t.id } }"
                      @click.stop
                    >#{{ t.id }}</router-link>
                  </div>
                </div>

                <div class="content">{{ t.content || '' }}</div>

                <div
                  v-if="parseImages(t.images).length"
                  class="images"
                  :class="imageLayoutClass(parseImages(t.images).length)"
                >
                  <img
                    v-for="(url, idx) in parseImages(t.images).slice(0, 9)"
                    :key="url + idx"
                    :src="url"
                    alt=""
                    class="img"
                    loading="lazy"
                    @click.stop="openPreview(url)"
                  />
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      <aside ref="sidebar" class="talks-side" :style="sidebarLoading && !sidebarCompact ? { minHeight: reserved.sidebar } : null">
        <button class="side-toggle-btn" type="button" :aria-expanded="!sidebarCompact" @click="toggleSidebarCompact">
          {{ sidebarCompact ? '展开状态栏（待办）' : '缩略状态栏（待办）' }}
        </button>

        <p v-if="sidebarLoading && !sidebarCompact" class="motion-loading" role="status">正在读取状态…</p>
        <p v-else-if="sidebarError && !sidebarCompact" role="alert">状态加载失败。<button @click="loadSidebar">重试</button></p>
        <div v-else-if="!sidebarCompact" class="side-panel" data-no-trail>
          <section v-if="myStatus || myMood || myDoing" class="project-glass" v-on="posterEvents">
            <div class="status-row">
              <h2>我的状态</h2>
              <span v-if="myStatus" class="status-text"><i class="dot" :class="statusDotClass"></i>{{ myStatus }}</span>
            </div>
            <dl v-if="myMood || myDoing">
              <template v-if="myMood"><dt>心情</dt><dd>{{ myMood }}</dd></template>
              <template v-if="myDoing"><dt>在做</dt><dd>{{ myDoing }}</dd></template>
            </dl>
          </section>
          <section class="project-glass" v-on="posterEvents">
            <h2>待办<span>（{{ todos.length }}）</span></h2>
            <p v-if="!todos.length">暂无待办</p>
            <ul v-else class="todo-list">
              <li v-for="(t, i) in todos" :key="i">{{ t }}</li>
            </ul>
          </section>
          <section v-if="sideNotes.length" class="project-glass" v-on="posterEvents">
            <h2>碎碎念</h2>
            <ul>
              <li v-for="(x, i) in sideNotes" :key="i">{{ x }}</li>
            </ul>
          </section>
        </div>
      </aside>
    </div>

    <div v-if="previewOpen" class="img-preview" data-lenis-prevent @click.self="closePreview" role="dialog" aria-modal="true">
      <button class="preview-close" type="button" @click="closePreview" aria-label="关闭">×</button>
      <img class="preview-img" :src="previewUrl" alt="" />
    </div>

    <div v-if="!loading && total > pageSize" class="pager">
      <button class="pager-btn" :disabled="page <= 1" @click="changePage(page - 1)">上一页</button>
      <span class="pager-text">{{ page }} / {{ totalPages }}</span>
      <button class="pager-btn" :disabled="page >= totalPages" @click="changePage(page + 1)">下一页</button>
    </div>
  </div>
</template>

<script>
import { scrollPageTo } from '@/plugins/smoothScroll'
import { readPublications } from '@/usePublications'
import PostRows from '@/components/PostRows.vue'
import { fetchTalks, fetchTalkSidebar } from '@/api'
import { usePosterMotion } from '@/usePosterMotion'
import '@/assets/css/project-glass.css'

export default {
  name: 'Talks',
  components: { PostRows },
  setup() {
    return { posterEvents: usePosterMotion() }
  },
  data() {
    const saved = history.state?.talksLayout
    return {
      reserved: saved?.path === this.$route.fullPath && saved.width === window.innerWidth ? saved : {},
      authorName: this.$site.owner,
      authorAvatar: this.$site.logo || '/mark.svg',
      myStatus: '',
      myMood: '',
      myDoing: '',
      sideNotes: [],
      todos: [],
      loading: true,
      loadId: 0,
      error: '',
      items: [],
      journals: [],
      journalLoading: true,
      journalError: false,
      sidebarError: false,
      total: 0,
      pageSize: 10,
      previewOpen: false,
      previewUrl: '',
      sidebarLoading: true,
      isMobile: window.innerWidth <= 980
    }
  },
  computed: {
    page() {
      const page = this.$route.query.page
      // 接口页码是正整数，重复参数或超出后端 Integer 范围时回到第一页。
      return typeof page === 'string' && /^[1-9]\d*$/.test(page) && Number(page) <= 2_147_483_647 ? Number(page) : 1
    },
    sidebarCompact() {
      return this.isMobile && this.$route.query.sidebar !== 'open'
    },
    totalPages() {
      return Math.max(1, Math.ceil((this.total || 0) / this.pageSize))
    },
    statusDotClass() {
      const s = String(this.myStatus || '').toLowerCase()
      if (s.includes('离线') || s.includes('offline')) return 'dot--offline'
      if (s.includes('忙') || s.includes('busy')) return 'dot--busy'
      return 'dot--online'
    }
  },
  watch: {
    page() {
      if (this.$route.name === 'Talks') this.load()
    }
  },
  mounted() {
    this.load()
    this.loadJournal()
    this.loadSidebar()
    window.addEventListener('keydown', this.onKeydown, { passive: true })
    window.addEventListener('resize', this.handleResize, { passive: true })
  },
  beforeRouteLeave(_, from) {
    // 返回时先为随笔和手机状态栏留出原有空间，避免异步内容把已定位的说说挤下去。
    if (history.state?.current !== from.fullPath) return
    const talksLayout = {
      path: from.fullPath,
      width: window.innerWidth,
      journals: this.$refs.journalSection ? `${this.$refs.journalSection.offsetHeight}px` : null,
      sidebar: !this.sidebarCompact && this.$refs.sidebar ? `${this.$refs.sidebar.offsetHeight}px` : undefined
    }
    history.replaceState({ ...history.state, talksLayout }, '')
  },
  beforeUnmount() {
    this.loadId++
    window.removeEventListener('keydown', this.onKeydown)
    window.removeEventListener('resize', this.handleResize)
  },
  methods: {
    handleResize() {
      this.isMobile = window.innerWidth <= 980
    },
    // 切换页码和状态栏只更新当前记录，避免返回时逐次回放列表操作。
    setQuery(values) {
      return this.$router.replace({ name: 'Talks', query: { ...this.$route.query, ...values }, hash: this.$route.hash })
    },
    toggleSidebarCompact() {
      if (!this.isMobile) return
      this.setQuery({ sidebar: this.sidebarCompact ? 'open' : undefined })
    },
    parseJsonArray(jsonStr) {
      if (!jsonStr) return []
      try {
        const arr = JSON.parse(jsonStr)
        if (!Array.isArray(arr)) return []
        return arr.map((x) => String(x || '').trim()).filter(Boolean)
      } catch (_) {
        return []
      }
    },
    parseImages(images) {
      if (!images) return []
      try {
        const arr = JSON.parse(images)
        if (!Array.isArray(arr)) return []
        return arr.map((x) => String(x || '').trim()).filter(Boolean)
      } catch (_) {
        return []
      }
    },
    imageLayoutClass(count) {
      if (!count) return ''
      if (count === 1) return 'images--single'
      if (count <= 4) return 'images--grid-2'
      return 'images--grid-3'
    },
    formatTime(v) {
      if (!v) return ''
      const d = new Date(v)
      if (Number.isNaN(d.getTime())) return String(v)
      // 朋友圈风格：更紧凑一些
      return d.toLocaleString('zh-CN', { hour12: false })
    },
    async load() {
      const request = ++this.loadId
      this.loading = true
      this.error = ''
      try {
        const resp = await fetchTalks(this.page, this.pageSize, 'created_at', 'desc')
        if (request !== this.loadId || this.$route.name !== 'Talks') return
        const rows = resp?.data?.rows ?? resp?.rows
        if (!Array.isArray(rows)) throw new Error(resp?.message || '说说列表加载失败')
        const total = resp?.data?.total ?? resp?.total ?? 0
        this.total = Number(total) || 0
        if (this.page > this.totalPages) {
          await this.changePage(this.totalPages)
          return
        }
        this.items = rows
      } catch (e) {
        if (request !== this.loadId) return
        const msg = e?.message ? String(e.message) : String(e)
        this.error = msg
      } finally {
        if (request === this.loadId) this.loading = false
      }
    },
    async loadJournal() {
      this.journalLoading = true
      this.journalError = false
      try {
        const posts = await readPublications()
        this.journals = posts.filter(post => post.topics.includes(this.$site.showcase.journalTopic))
      } catch {
        this.journalError = true
      } finally {
        this.journalLoading = false
      }
    },
    async loadSidebar() {
      this.sidebarLoading = true
      this.sidebarError = false
      try {
        const resp = await fetchTalkSidebar()
        const d = resp?.data || {}
        this.myStatus = String(d.status || '').trim()
        this.myMood = String(d.mood || '').trim()
        this.myDoing = String(d.doing || '').trim()
        this.todos = this.parseJsonArray(d.todos)
        this.sideNotes = this.parseJsonArray(d.notes)
      } catch {
        this.sidebarError = true
      } finally {
        this.sidebarLoading = false
      }
    },
    onKeydown(e) {
      if (!this.previewOpen) return
      if (e && (e.key === 'Escape' || e.key === 'Esc')) {
        this.closePreview()
      }
    },
    openPreview(url) {
      const u = String(url || '').trim()
      if (!u) return
      this.previewUrl = u
      this.previewOpen = true
    },
    closePreview() {
      this.previewOpen = false
      this.previewUrl = ''
    },
    goDetail(id) {
      this.$router.push({ name: 'TalkDetail', params: { id } })
    },
    async changePage(page) {
      if (page < 1 || page > this.totalPages || page === this.page) return
      const failure = await this.setQuery({ page: page > 1 ? String(page) : undefined })
      if (!failure && this.$route.name === 'Talks' && this.page === page) scrollPageTo(0)
    }
  }
}
</script>

<style scoped>
.talks-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(244px, 22vw, 300px);
  gap: clamp(24px, 4vw, 60px);
  align-items: start;
}

.talks-main { min-width: 0; }
h2 { margin: 0; font-size: 19px; font-weight: 600; }
.journals { margin-bottom: 28px; }
.journal-heading, .status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.journal-heading a { color: var(--quiet); font-size: 13px; text-decoration: none; }
.journal-heading a:is(:hover, :focus-visible) { color: var(--note); }
.state { margin-top: 18px; color: var(--quiet); }
.state--error { color: var(--danger); }

.talks-side {
  min-width: 0;
  font-size: 14px;
  color: var(--quiet);
  overflow-wrap: anywhere;
}
.side-toggle-btn { display: none; }
.project-glass {
  --glow-strength: 0%;
  --card-filter: blur(12px);
  --glass-depth: 0 9px 22px -14px;
  border-radius: 20px;
}
.side-panel { display: grid; gap: 16px; }
.side-panel section { padding: 16px 20px; }
.side-panel h2 { color: var(--ink); font-size: 15px; }
.status-row h2 { flex: none; }
.side-panel h2 span, .status-text { font-size: 13px; font-weight: 400; color: var(--quiet); }
.status-text { display: flex; align-items: center; gap: 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.dot--online { background: #22c55e; }
.dot--busy { background: #f59e0b; }
.dot--offline { background: #94a3b8; }
.side-panel :is(p, dl, ul) { margin: 10px 0 0; }
.side-panel dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 16px; }
.side-panel dd { margin: 0; color: var(--ink); }
.side-panel ul { padding-left: 1.1em; }
.side-panel li + li { margin-top: 6px; }
.todo-list { list-style: circle; }

.talk-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.talk-card {
  padding: 18px;
  cursor: pointer;
}

@media (min-width: 981px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .talk-card {
    transition: transform .18s var(--motion-out);
    &:hover { transform: translateY(-1px); }
  }
}

.moment {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.avatar {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  object-fit: cover;
  border: 1px solid var(--rule);
  flex: 0 0 auto;
}

.moment-main {
  flex: 1;
  min-width: 0;
  text-align: left;
}

.moment-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 10px;
}

.nick {
  font-weight: 700;
  color: var(--note);
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 60%;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--quiet);
  white-space: nowrap;
}

.meta .id {
  color: inherit;
  text-decoration: none;
}

.content {
  margin-top: 6px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--quiet);
  white-space: pre-wrap;
  word-break: break-word;
  text-align: left;
  padding: 0;
}

.images {
  margin-top: 10px;
  display: grid;
  gap: 6px;
  width: fit-content;
  max-width: 100%;
  /* 电脑端缩略图更小：大概之前的 1/3 观感 */
  --cell: 112px;
}

.images--grid-2 {
  grid-template-columns: repeat(2, var(--cell));
}

.images--grid-3 {
  grid-template-columns: repeat(3, minmax(0, var(--cell)));
}

.images--grid-3 .img {
  width: 100%;
  height: auto;
  aspect-ratio: 1;
}

.images--single {
  grid-template-columns: minmax(0, 260px);
}

.img {
  width: var(--cell);
  height: var(--cell);
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--rule);
  cursor: zoom-in;
}

.pager {
  margin-top: 18px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
}

.pager-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--rule);
  background: var(--wash);
  color: var(--ink);
  cursor: pointer;
}

.pager-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pager-text {
  font-size: 13px;
  color: var(--quiet);
}

@media (max-width: 520px) {
  .talk-card { padding: 14px; }

  .avatar {
    width: 34px;
    height: 34px;
    border-radius: 8px;
  }

  .nick {
    max-width: 50%;
  }

  .images {
    gap: 5px;
    width: 100%;
    max-width: 100%;
    --cell: auto;
  }

  .images--grid-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }

  .images--grid-3 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    width: 100%;
  }

  .images--single {
    grid-template-columns: minmax(0, min(100%, 280px));
  }

  .img {
    width: 100%;
    height: auto;
    aspect-ratio: 1 / 1;
  }
}

@media (max-width: 980px) {
  .talks-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .talks-side { order: -1; }
  .side-toggle-btn {
    display: block;
    min-height: 44px;
    padding: 0;
    border: none;
    background: none;
    font-size: 13px;
  }
  .side-panel { margin: 4px 0 12px; }
  .side-panel section { padding: 16px; }
}

.img-preview {
  position: fixed;
  inset: 0;
  z-index: 5000;
  background: rgba(0,0,0,.85);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  box-sizing: border-box;
}

.preview-img {
  max-width: min(1100px, 96vw);
  max-height: 92vh;
  object-fit: contain;
  border-radius: 12px;
  box-shadow: none;
}

.preview-close {
  position: fixed;
  top: 14px;
  right: 14px;
  z-index: 5001;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  background: rgba(0,0,0,.85);
  color: #fff;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}
</style>

