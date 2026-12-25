<template>
  <AuthorProfile class="about-page">
    <!-- 追番 -->
    <section v-if="animeList.length" class="anime">
      <div class="anime-title-row">
        <h2 class="section-title">追番列表</h2>
        <button
          type="button"
          v-if="animeList.length > animeVisibleCount"
          class="anime-collapse-btn"
          @click="toggleAnimeCollapse"
          :aria-expanded="!animeCollapsed"
        >
          {{ animeCollapsed ? '展开全部' : '折叠' }}
        </button>
      </div>
      <div class="anime-grid" ref="animeGrid" aria-label="追番卡片列表">
        <a
          v-for="(item, i) in animeDisplayedItems"
          :key="animeItemKey(item, i)"
          :href="item.linkUrl || '#'"
          :target="item.linkUrl ? '_blank' : undefined"
          :rel="item.linkUrl ? 'noopener noreferrer' : undefined"
          class="anime-card"
          @click="onAnimeCardClick($event, item)"
          :title="item.title || `番剧 ${i + 1}`"
        >
          <img
            :src="item.imageUrl"
            :alt="item.title || `番剧 ${i + 1}`"
            class="anime-card-img"
            loading="lazy"
            @error="hideImage"
          />
        </a>
      </div>
    </section>
  </AuthorProfile>
</template>

<script>
import AuthorProfile from '@/components/AuthorProfile.vue';
import { fetchAboutAnimeList } from '@/api';

export default {
  name: 'About',
  components: { AuthorProfile },
  data() {
    return {
      /** @type {{ id: number|null, imageUrl: string, title: string|null, linkUrl: string|null }[]} */
      animeList: [],
      animeCollapsed: true,
      animeRowsToShow: 2,
      animeVisibleCount: 0,
      animeCardMinWidth: 130,
      animeGridGap: 6,
    };
  },
  computed: {
    animeDisplayedItems() {
      if (!this.animeCollapsed) return this.animeList;
      const count = this.animeVisibleCount || this.animeRowsToShow;
      return (this.animeList || []).slice(0, count);
    }
  },
  mounted() {
    this.loadAnimeList();
  },
  activated() {
    // 返回后按当前宽度重算两行，离开时不测量已移出文档的网格。
    this.updateAnimeVisibleCount();
    window.addEventListener('resize', this.onAnimeResize);
  },
  deactivated() {
    window.removeEventListener('resize', this.onAnimeResize);
    clearTimeout(this._animeResizeTimer);
  },
  methods: {
    hideImage(e) {
      const target = e && e.target ? e.target : null;
      if (target) target.style.display = 'none';
    },

    animeItemKey(item, i) {
      if (item && item.id != null) return `id-${item.id}`;
      if (item && item.imageUrl) return `u-${item.imageUrl}`;
      return `i-${i}`;
    },
    onAnimeCardClick(e, item) {
      if (!item || !item.linkUrl) {
        e.preventDefault();
      }
    },
    /** 从接口响应中取出数组（兼容 { data: [] } 或极少数直连数组） */
    unwrapAboutAnimePayload(res) {
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      return null;
    },
    normalizeAboutAnimeRow(r) {
      if (!r || typeof r !== 'object') return null;
      const imageUrl = r.imageUrl || r.image_url;
      if (!imageUrl || !String(imageUrl).trim()) return null;
      const sort = r.sort != null ? Number(r.sort) : 0;
      return {
        id: r.id != null ? r.id : null,
        imageUrl: String(imageUrl).trim(),
        title: r.title != null && String(r.title).trim() ? String(r.title).trim() : null,
        linkUrl:
          r.linkUrl || r.link_url
            ? String(r.linkUrl || r.link_url).trim() || null
            : null,
        sort: Number.isFinite(sort) ? sort : 0
      };
    },
    /** 与后端 ORDER BY sort ASC, id ASC 一致，避免网关/序列化导致顺序异常 */
    sortAboutAnimeRows(rows) {
      return [...rows].sort((a, b) => {
        if (a.sort !== b.sort) return a.sort - b.sort;
        const ida = a.id != null ? Number(a.id) : 0;
        const idb = b.id != null ? Number(b.id) : 0;
        return ida - idb;
      });
    },
    async loadAnimeList() {
      try {
        const res = await fetchAboutAnimeList();
        const raw = this.unwrapAboutAnimePayload(res);
        if (Array.isArray(raw) && raw.length > 0) {
          const normalized = raw.map((r) => this.normalizeAboutAnimeRow(r)).filter(Boolean);
          if (normalized.length > 0) {
            const ordered = this.sortAboutAnimeRows(normalized).map(({ id, imageUrl, title, linkUrl }) => ({
              id,
              imageUrl,
              title,
              linkUrl
            }));
            this.animeList = ordered;
            this.$nextTick(() => this.updateAnimeVisibleCount());
            return;
          }
        }
      } catch (err) {
        console.warn('追番列表接口不可用', err);
      }
      this.animeList = [];
    },
    onAnimeResize() {
      // 轻量 debounce，避免频繁计算
      clearTimeout(this._animeResizeTimer);
      this._animeResizeTimer = setTimeout(() => {
        this.updateAnimeVisibleCount();
      }, 150);
    },
    updateAnimeVisibleCount() {
      if (!this.animeList || this.animeList.length === 0) return;

      const gridEl = this.$refs.animeGrid;
      let colCount = 0;

      if (!gridEl?.isConnected) return;
      if (typeof window !== 'undefined') {
        const style = window.getComputedStyle(gridEl);
        const colsStr = style && style.gridTemplateColumns;

        // gridTemplateColumns 通常会被解析为实际的轨道宽度列表：例如 "140px 140px 140px"
        if (colsStr && colsStr.includes('px')) {
          const parts = colsStr.split(' ').filter(Boolean);
          colCount = parts.length;
        }

        // 兜底：按 minmax 估算列数
        if (!colCount) {
          const w = gridEl.clientWidth || 0;
          const min = this.animeCardMinWidth || 130;
          const gap = this.animeGridGap || 6;
          colCount = Math.max(1, Math.floor((w + gap) / (min + gap)));
        }
      }

      colCount = Math.max(1, colCount || 1);
      const nextCount = colCount * (this.animeRowsToShow || 2);
      this.animeVisibleCount = Math.min(nextCount, this.animeList.length);
    },
    toggleAnimeCollapse() {
      this.animeCollapsed = !this.animeCollapsed;
      // 展开/折叠后，grid 的实际列数基本不变，但这里仍可保证状态一致
      this.$nextTick(() => {
        this.updateAnimeVisibleCount();
      });
    },
  }
};
</script>

<style scoped>
.anime { border-top: 1px solid var(--rule); padding-top: 24px; }
.anime-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}
.section-title { margin: 0; font-size: 20px; }
.anime-collapse-btn {
  background: none;
  border: 0;
  color: var(--quiet);
  min-height: 44px;
  font-size: 14px;
}
.anime-collapse-btn:is(:hover, :focus-visible) {
  color: var(--note);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.anime-collapse-btn:focus-visible {
  outline: 2px solid var(--note);
  outline-offset: 3px;
}
.anime-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(130px, 100%), 1fr));
  gap: 6px;
}
.anime-card {
  border-radius: 8px;
  background: var(--wash);
  overflow: hidden;
}
.anime-card-img {
  width: 100%;
  aspect-ratio: 125 / 176;
  object-fit: cover;
  display: block;
  transition: transform .2s ease;
}
.anime-card:is(:hover,:focus-visible) .anime-card-img { transform: scale(1.03); }
</style>
