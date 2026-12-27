<template>
  <div class="comments">
    <div class="comments-inner page-width">
      <div class="comments-header">
        <div class="comments-tagline section-label">GUESTBOOK</div>
        <h1 class="comments-title-gradient">{{ $t($route.meta.title) }}</h1>
      </div>

      <p v-if="!twikooEnvId" class="comments-subtitle">{{ $t('评论服务尚未开启。') }}<router-link to="/support-me">{{ $t('其他交流方式 ↗') }}</router-link></p>
      <template v-else>
      <p class="comments-subtitle">
        {{ $t('这里会把') }} <span class="highlight">{{ $t('全站所有评论') }}</span>{{ $t('汇总到一起，欢迎在这里留言交流。') }}
      </p>

      <div class="comment-card comment-card--all">
        <div class="card-header">
          <h2 class="card-title">{{ $t('全站评论汇总') }}</h2>
          <div class="card-actions">
            <button
              class="seg-btn"
              type="button"
              :class="{ 'seg-btn--active': viewMode === 'recent' }"
              @click="viewMode = 'recent'"
            >
              {{ $t('最新') }}
            </button>
            <button
              class="seg-btn"
              type="button"
              :class="{ 'seg-btn--active': viewMode === 'tree' }"
              @click="viewMode = 'tree'"
            >
              {{ $t('按页面/层级') }}
            </button>
            <button class="refresh-btn" type="button" @click="loadAllSiteComments" :disabled="loadingAll">
              {{ loadingAll ? $t('加载中 ', 'Loading ') + progressText : $t('刷新') }}
            </button>
          </div>
        </div>

        <div class="recent-meta">
          <span class="meta-pill">{{ $t('页面数：') }}{{ siteUrls.length }}</span>
          <span class="meta-pill">{{ $t('评论总数：') }}{{ flatComments.length }}</span>
          <span v-if="loadError" class="meta-error">{{ $t('加载失败：') }}{{ loadError }}</span>
          <span v-else-if="loadingAll" class="meta-muted">{{ $t('正在拉取全站评论，数量多时会稍慢…') }}</span>
        </div>

        <div v-if="!loadingAll && !loadError && !flatComments.length" class="empty-state">
          {{ $t('暂无评论数据。') }}
        </div>

        <div v-if="viewMode === 'recent' && flatComments.length" class="recent-list">
          <a
            v-for="item in recentComments"
            :key="item.id"
            class="recent-item"
            :href="item._href"
            target="_blank"
            rel="noopener"
            :title="item.url || ''"
          >
            <img class="recent-avatar" :src="item.avatar || fallbackAvatar(item)" alt="" />
            <div class="recent-body">
              <div class="recent-top">
                <span class="recent-nick">{{ item.nick || $t('匿名') }}</span>
                <span class="recent-time">{{ formatTime(item.created, item.relativeTime) }}</span>
              </div>
              <div class="recent-url">
                {{ displayPath(item.url) }}
                <span v-if="item._replyToNick" class="reply-tag">{{ $t('回复 @') }}{{ item._replyToNick }}</span>
              </div>
              <div class="recent-text">{{ item.commentText || '' }}</div>
            </div>
          </a>
        </div>

        <div v-if="viewMode === 'tree' && siteGroups.length" class="tree-groups">
          <div v-for="g in siteGroups" :key="g.url" class="tree-group">
            <div class="group-head">
              <a class="group-link" :href="toHref(g.url)" target="_blank" rel="noopener">
                {{ displayPath(g.url) }}
              </a>
              <span class="group-count">{{ g.count }} {{ $t('条', g.count === 1 ? 'comment' : 'comments') }}</span>
            </div>
            <div v-if="!g.items.length" class="group-empty">{{ $t('该页面暂无评论') }}</div>
            <div v-else class="tree-list">
              <CommentNode
                v-for="node in g.items"
                :key="node.id"
                :node="node"
                :depth="0"
                :to-href="toHref"
                :format-time="formatTime"
                :display-path="displayPath"
                :fallback-avatar="fallbackAvatar"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="comment-card">
        <div class="card-header">
          <h2 class="card-title">{{ $t('留言区') }}</h2>
          <span class="meta-muted">{{ $t('提示：这里发表的是本页（/comments）评论') }}</span>
        </div>
        <TwikooEmbed id="tcomment" class="twikoo-wrap" path="/comments" />
      </div>
      </template>
    </div>
  </div>
</template>

<script>
import CommentNode from '@/components/CommentNode.vue';
import TwikooEmbed from '@/components/TwikooEmbed.vue';
import { getTwikooEnvId, mapCommentPathToPagePath } from '@/utils/twikoo';
import { loadCommentUrls, loadSiteComments } from '@/utils/siteComments';

export default {
  name: 'Comments',
  components: { CommentNode, TwikooEmbed },
  data() {
    return {

      viewMode: 'recent', // recent | tree

      loadingAll: false,
      listErrors: [],
      pageFailures: [],
      loadedUrls: 0,
      siteUrls: ['/comments', '/link'],
      commentRequest: null,
      siteCommentMap: new Map()
    };
  },
  computed: {
    /** 生产直连云函数；localhost 走 Vite 代理 /twikoo-proxy，避免 CORS */
    twikooEnvId() {
      return getTwikooEnvId();
    },
    progressText() {
      return `${this.loadedUrls}/${this.siteUrls.length}`;
    },
    // 未离开页面就切换语言时，复用失败详情，不重新请求评论。
    loadError() {
      const errors = this.listErrors.map(message => this.$t(message));
      const failures = this.pageFailures;
      if (failures.length) {
        const sample = failures.slice(0, 3).map(({ url, message }) => {
          const detail = this.$t(message).replace(/^Twikoo 请求失败：/, this.$t('Twikoo 请求失败：', 'Twikoo request failed: '));
          return this.$t(`${url}（${detail}）`, `${url} (${detail})`);
        }).join(this.$t('；', ', '));
        const count = `${failures.length}/${this.siteUrls.length}`;
        errors.push(this.$t(`部分页面抓取失败：${count}，例如：${sample}`, `Failed to load ${count} pages, including ${sample}`));
      }
      return errors.join(this.$t('；', ', '));
    },
    siteGroups() {
      const arr = [];
      for (const url of this.siteUrls) {
        const g = this.siteCommentMap.get(url);
        if (g) arr.push(g);
        else arr.push({ url, items: [], count: 0 });
      }
      arr.sort((a, b) => (b.count || 0) - (a.count || 0));
      return arr;
    },
    flatComments() {
      const out = [];
      const walk = (node, url, parentNick) => {
        if (!node) return;
        const copy = { ...node, url: node.url || url };
        if (parentNick) copy._replyToNick = parentNick;
        copy._href = this.toHref(copy.url);
        out.push(copy);
        const reps = Array.isArray(node.replies) ? node.replies : [];
        reps.forEach((r) => walk(r, url, node.nick || this.$t('匿名')));
      };
      this.siteGroups.forEach((g) => {
        (g.items || []).forEach((n) => walk(n, g.url, ''));
      });
      return out;
    },
    recentComments() {
      return this.flatComments
        .slice()
        .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0));
    }
  },
  mounted() {
    if (this.twikooEnvId) this.loadAllSiteComments();
  },
  beforeUnmount() {
    this.commentRequest?.abort();
  },
  methods: {
    toHref(raw) {
      const origin = (window && window.location && window.location.origin) ? window.location.origin : '';
      const s = mapCommentPathToPagePath((raw || '').toString());
      if (!s) return origin || '#';
      if (/^https?:\/\//i.test(s)) return s;
      return `${origin}${s}`;
    },
    async loadAllSiteComments() {
      if (!this.twikooEnvId || this.loadingAll) return;
      this.commentRequest = new AbortController();
      const { signal } = this.commentRequest;
      this.loadingAll = true;
      this.listErrors = [];
      this.pageFailures = [];
      this.loadedUrls = 0;
      try {
        const { urls, errors } = await loadCommentUrls(signal);
        this.siteUrls = urls;
        const failures = [];
        const groups = await loadSiteComments(urls, () => this.twikooEnvId, failure => {
          if (failure) failures.push(failure);
          this.loadedUrls += 1;
        }, signal);
        if (signal.aborted) return;
        this.siteCommentMap = groups;
        this.listErrors = errors;
        this.pageFailures = failures;
      } catch (e) {
        if (signal.aborted) return;
        this.listErrors = [e?.message || '未知错误'];
        this.siteCommentMap = new Map();
      } finally {
        if (!signal.aborted) {
          this.loadingAll = false;
          this.commentRequest = null;
        }
      }
    },
    displayPath(u) {
      const s = mapCommentPathToPagePath((u || '').toString());
      if (!s) return this.$t('未知页面');
      try {
        const parsed = new URL(s, window.location.origin);
        return parsed.pathname || s;
      } catch (_) {
        return s;
      }
    },
    formatTime(created, relativeTime) {
      if (relativeTime && this.$locale !== 'en') return relativeTime;
      const ts = typeof created === 'number' ? created : Number(created);
      if (!ts || Number.isNaN(ts)) return '';
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString(this.$locale, { hour12: false });
    },
    fallbackAvatar(item) {
      const md5 = item && item.mailMd5 ? String(item.mailMd5) : '';
      if (!md5) return 'https://www.weavatar.com/avatar/?d=mp&s=96';
      return `https://www.weavatar.com/avatar/${md5}?d=mp&s=96`;
    }
  }
};
</script>

<style scoped>
.comments {
  width: 100%;
  box-sizing: border-box;
  color: var(--ink);
  background: var(--paper);
  display: flex;
  justify-content: center;
  min-height: calc(100vh - 68px);
  padding-block: 20px;
  --indent-step: 16px;
}

.comments-header {
  font-family: var(--mono);
  margin-bottom: 8px;
}

.comments-tagline {
  font-size: 12px;
  letter-spacing: 2px;
  color: var(--quiet);
}

.comments-title-gradient {
  font-size: 46px;
  letter-spacing: 6px;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.comments-subtitle {
  margin-bottom: 18px;
  color: var(--quiet);
}

.sub-link {
  color: var(--note);
  text-decoration: none;
}

.sub-link:hover {
  text-decoration: underline;
}

.highlight {
  color: var(--note);
  font-weight: 600;
}

.comment-card {
  margin-top: 20px;
  border-radius: 12px;
  padding: 18px 18px;
  width: 100%;
  background: var(--base);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.comment-card--all {
  margin-left: auto;
  margin-right: auto;
  background: var(--base);
  border: 1px solid var(--rule);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.card-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.seg-btn {
  height: 32px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--rule);
  background: var(--wash);
  color: var(--ink);
  cursor: pointer;
  transition: transform 0.15s ease, border 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.seg-btn:hover {
  transform: translateY(-1px);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.seg-btn:focus-visible {
  outline: none;
  border: 1px solid var(--rule);
  box-shadow: none;
}

.seg-btn--active {
  border: 1px solid var(--rule);
  background: var(--tint);
}

.refresh-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--rule);
  background: var(--base);
  color: var(--ink);
  cursor: pointer;
  transition: transform 0.15s ease, border 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.refresh-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.refresh-btn:focus-visible {
  outline: none;
  border: 1px solid var(--rule);
  box-shadow: none;
}

.refresh-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.recent-meta {
  margin-top: 10px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.meta-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--tint);
  border: 1px solid var(--rule);
  color: var(--ink);
  font-size: 12px;
}

.meta-muted {
  font-size: 12px;
  color: var(--quiet);
}

.meta-error {
  font-size: 12px;
  color: var(--danger);
}

.empty-state {
  margin-top: 18px;
  padding: 18px 0 4px;
  text-align: center;
  color: var(--quiet);
}

.recent-list {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.recent-item {
  display: flex;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  text-decoration: none;
  color: inherit;
  border: 1px solid var(--rule);
  background: var(--base);
  transition: transform 0.15s ease, border 0.15s ease, box-shadow 0.15s ease;
}

.recent-item:hover {
  transform: translateY(-1px);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.recent-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--rule);
  flex: 0 0 auto;
}

.recent-body {
  overflow: hidden;
  flex: 1;
}

.recent-top {
  display: flex;
  gap: 10px;
  align-items: baseline;
  justify-content: space-between;
}

.recent-nick {
  font-weight: 700;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 60%;
}

.recent-time {
  font-size: 12px;
  color: var(--quiet);
  white-space: nowrap;
  flex: 0 0 auto;
}

.recent-url {
  margin-top: 2px;
  font-size: 12px;
  color: var(--note);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reply-tag {
  margin-left: 8px;
  font-size: 12px;
  color: var(--quiet);
}

.recent-text {
  margin-top: 6px;
  font-size: 13px;
  color: var(--quiet);
  line-height: 1.4;
  display: -webkit-box;
  line-clamp: 3;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tree-groups {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tree-group {
  border-radius: 10px;
  border: 1px solid var(--rule);
  background: var(--base);
  padding: 12px;
}

.group-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.group-link {
  color: var(--note);
  text-decoration: none;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-link:hover {
  text-decoration: underline;
}

.group-count {
  font-size: 12px;
  color: var(--quiet);
  white-space: nowrap;
}

.group-empty {
  margin-top: 10px;
  color: var(--quiet);
  font-size: 12px;
}

.tree-list {
  margin-top: 10px;
}

#tcomment {
  color: var(--ink);
  min-height: 120px;
}

/* Twikoo：用 :deep 覆盖内部样式，贴合站点黑金/绿色调 */
.twikoo-wrap :deep(.tk-comments) {
  color: var(--quiet);
}

.twikoo-wrap :deep(.tk-submit) {
  background: var(--wash);
  border: 1px solid var(--rule);
  border-radius: 12px;
  padding: 14px 14px;
}

.twikoo-wrap :deep(.tk-submit .tk-row) {
  flex-wrap: wrap;
  gap: 10px;
}

.twikoo-wrap :deep(.tk-preview) {
  overflow-wrap: anywhere;
  word-break: break-word;
}

.twikoo-wrap :deep(.tk-avatar),
.twikoo-wrap :deep(.tk-avatar img) {
  border-radius: 50%;
}

.twikoo-wrap :deep(textarea),
.twikoo-wrap :deep(input),
.twikoo-wrap :deep(.tk-input) {
  color: var(--ink);
  background: var(--wash);
  border: 1px solid var(--rule);
  border-radius: 10px;
  outline: none;
}

.twikoo-wrap :deep(textarea:focus),
.twikoo-wrap :deep(input:focus),
.twikoo-wrap :deep(.tk-input:focus) {
  border: 1px solid var(--rule);
  box-shadow: none;
}

.twikoo-wrap :deep(.tk-row.actions),
.twikoo-wrap :deep(.tk-row.actions > *) {
  color: var(--quiet);
}

.twikoo-wrap :deep(.tk-send),
.twikoo-wrap :deep(button),
.twikoo-wrap :deep(.tk-button) {
  border-radius: 10px;
  border: 1px solid var(--rule);
  background: var(--base);
  color: var(--ink);
  transition: transform 0.15s ease, border 0.15s ease, box-shadow 0.15s ease;
}

.twikoo-wrap :deep(.tk-send:hover),
.twikoo-wrap :deep(button:hover),
.twikoo-wrap :deep(.tk-button:hover) {
  transform: translateY(-1px);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.twikoo-wrap :deep(.tk-comment) {
  border-radius: 12px;
  border: 1px solid var(--rule);
  background: var(--wash);
  padding: 12px 12px;
}

.twikoo-wrap :deep(.tk-content) {
  color: var(--quiet);
}

.twikoo-wrap :deep(.tk-nick) {
  color: var(--ink);
  font-weight: 700;
}

.twikoo-wrap :deep(.tk-time) {
  color: var(--quiet);
  font-size: 12px;
}

.twikoo-wrap :deep(.tk-action) {
  color: var(--note);
}

.twikoo-wrap :deep(.tk-action:hover) {
  text-decoration: underline;
}

@media (max-width: 768px) {
  .comments {
    padding-block: 16px;
    --indent-step: 14px;
  }

  .comments-title-gradient {
    font-size: 38px;
  }

  .comment-card {
    padding: 16px 14px;
  }
}

@media (max-width: 520px) {
  .comments-tagline {
    font-size: 18px;
    letter-spacing: 3px;
  }

  .comments-title-gradient {
    font-size: 34px;
    letter-spacing: 4px;
  }

  .comments-subtitle {
    margin-bottom: 14px;
    font-size: 13px;
    line-height: 1.6;
  }

  .card-header {
    align-items: flex-start;
  }

  .card-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .seg-btn {
    flex: 1 1 auto;
  }

  .refresh-btn {
    flex: 1 1 100%;
  }

  .recent-item {
    padding: 12px 10px;
    gap: 10px;
  }

  .recent-avatar {
    width: 34px;
    height: 34px;
  }

  .recent-top {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .recent-nick {
    max-width: 100%;
  }

  .recent-url {
    white-space: normal;
    overflow: visible;
    text-overflow: initial;
    word-break: break-word;
  }

  .reply-tag {
    display: inline-block;
    margin-left: 0;
    margin-top: 4px;
  }

  .group-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .group-link {
    white-space: normal;
    word-break: break-word;
  }

  .comments {
    --indent-step: 12px;
  }

  .twikoo-wrap :deep(.tk-submit) {
    padding: 12px 12px;
  }

  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col),
  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col-lg),
  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col-md),
  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col-sm),
  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col-xs) {
    flex: 1 1 100%;
    width: 100%;
    max-width: 100%;
  }

  .twikoo-wrap :deep(.tk-submit .tk-row .tk-col + .tk-col) {
    margin-left: 0;
  }

  .twikoo-wrap :deep(.tk-send),
  .twikoo-wrap :deep(.tk-button) {
    width: 100%;
  }
}

@media (max-width: 360px) {
  .comments {
    padding-block: 12px;
  }

  .comment-card {
    padding: 14px 12px;
  }

  .comments-title-gradient {
    font-size: 30px;
    letter-spacing: 3px;
  }
}
</style>
