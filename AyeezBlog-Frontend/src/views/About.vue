<template>
  <div class="about-page">
    <div class="about-inner">
      <!-- 顶部：头像 + 标题 -->
      <section class="hero">
        <div class="hero-top">
          <img :src="avatarUrl" alt="头像" class="hero-avatar" />
          <div class="hero-titles">
            <h1 class="hero-title" ref="animatedTitle"></h1>
            <h2 class="hero-subtitle" ref="animatedSubtitle"></h2>
          </div>
        </div>

        <div v-if="tags.length" class="tags-container" aria-label="标签列表">
          <span
            v-for="t in tags"
            :key="t"
            class="about-tag"
          >
            {{ t }}
          </span>
        </div>
      </section>

      <!-- 个人简介 -->
      <section class="section-card">
        <h2 class="section-title">个人简介</h2>
        <p>{{ $site.bio }}</p>
        <router-link to="/projects">项目展示</router-link> ·
        <router-link to="/resume">个人简历</router-link> ·
        <router-link to="/open-source">开源项目</router-link>
        <a v-if="$site.github" :href="'https://github.com/' + $site.github" target="_blank" rel="noopener"> · GitHub ↗</a>
      </section>

      <!-- 技术栈 -->
      <section v-if="$site.skills" class="section-card">
        <h2 class="section-title">我的技术栈</h2>
        <p>{{ $site.skills }}</p>
        <div v-if="techIcons.length" class="tech-marquee" aria-label="技术栈图标">
          <div class="tech-marquee-row tech-marquee-row--left">
            <img v-for="item in techIcons" :key="item.src" :src="item.src" :alt="item.name" width="42" height="42" @error="techIconError" />
          </div>
        </div>
      </section>
      <AuthorWork v-if="$site.showcase.sections.includes('authorWork')" />
      <!-- 追番 -->
      <section v-if="animeList.length" class="section-card">
        <div class="anime-title-row">
          <h2 class="section-title">追番列表</h2>
          <button
            type="button"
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
    </div>
  </div>
</template>

<script>
import AuthorWork from '@/components/AuthorWork.vue';
import { fetchAboutAnimeList } from '@/api';

export default {
  name: 'About',
  components: { AuthorWork },
  data() {
    return {
      avatarUrl: this.$site.logo || '/mark.svg',
      subtitleText: this.$site.name,

      // 技术栈图标：本地 assets/imgs/icon
      techIconFiles: [
        'java-original.svg',
        'python-original.svg',
        'html5-original.svg',
        'css3-original.svg',
        'javascript-original.svg',
        'cplusplus-original.svg',
        'vuejs-original.svg',
        'git-original.svg',
        'intellij-original.svg',
        'vscode-original.svg',
        'pycharm-original.svg',
        'astro-original.svg',
        'mysql-original.svg',
        'maven-original.svg',
        'spring-original.svg',
        'uniapp.png'
      ],


      /** @type {{ id: number|null, imageUrl: string, title: string|null, linkUrl: string|null }[]} */
      animeList: [],
      animeCollapsed: true,
      animeRowsToShow: 2,
      animeVisibleCount: 0,
      animeCardMinWidth: 130,
      animeGridGap: 6,
    };
  },
  watch: {
    titleText() { this.initAnimatedTitles() }
  },
  computed: {
    titleText() { return this.$site.owner || this.$site.name },
    tags() { return this.$site.skills?.split(/[,，、]/).filter(Boolean) || [] },
    techIcons() {
      return (this.techIconFiles || [])
        .filter(file => this.$site.skills?.toLowerCase().includes(file.split('-')[0].split('.')[0]))
        .map((file) => ({
          src: this.getTechIconSrc(file),
          name: this.getTechIconName(file)
        }))
        .filter((it) => it.src);
    },
    techIconFallback() {
      // 兜底占位图：避免个别图标找不到时整排缺图
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="14" fill="rgba(0,184,40,0.12)" stroke="rgba(0,184,40,0.28)" /><text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="#7af58f">?</text></svg>';
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    },
    animeDisplayedItems() {
      if (!this.animeCollapsed) return this.animeList;
      const count = this.animeVisibleCount || this.animeRowsToShow;
      return (this.animeList || []).slice(0, count);
    }
  },
  mounted() {

    this.initAnimatedTitles();
    this.loadAnimeList();
    // 图片列表初始化后，计算当前网格可容纳列数，用于折叠显示“两行”
    this.$nextTick(() => {
      this.updateAnimeVisibleCount();
    });
    window.addEventListener('resize', this.onAnimeResize);
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.onAnimeResize);
  },
  methods: {
    getTechIconSrc(file) {
      // 统一用 Vite 的静态资源打包方式，避免运行时相对路径在路由下失效
      switch (file) {
        case 'java-original.svg':
          return new URL('../assets/imgs/icon/java-original.svg', import.meta.url).href;
        case 'python-original.svg':
          return new URL('../assets/imgs/icon/python-original.svg', import.meta.url).href;
        case 'html5-original.svg':
          return new URL('../assets/imgs/icon/html5-original.svg', import.meta.url).href;
        case 'css3-original.svg':
          return new URL('../assets/imgs/icon/css3-original.svg', import.meta.url).href;
        case 'javascript-original.svg':
          return new URL('../assets/imgs/icon/javascript-original.svg', import.meta.url).href;
        case 'cplusplus-original.svg':
          return new URL('../assets/imgs/icon/cplusplus-original.svg', import.meta.url).href;
        case 'vuejs-original.svg':
          return new URL('../assets/imgs/icon/vuejs-original.svg', import.meta.url).href;
        case 'git-original.svg':
          return new URL('../assets/imgs/icon/git-original.svg', import.meta.url).href;
        case 'intellij-original.svg':
          return new URL('../assets/imgs/icon/intellij-original.svg', import.meta.url).href;
        case 'vscode-original.svg':
          return new URL('../assets/imgs/icon/vscode-original.svg', import.meta.url).href;
        case 'pycharm-original.svg':
          return new URL('../assets/imgs/icon/pycharm-original.svg', import.meta.url).href;
        case 'astro-original.svg':
          return new URL('../assets/imgs/icon/astro-original.svg', import.meta.url).href;
        case 'mysql-original.svg':
          return new URL('../assets/imgs/icon/mysql-original.svg', import.meta.url).href;
        case 'maven-original.svg':
          return new URL('../assets/imgs/icon/maven-original.svg', import.meta.url).href;
        case 'spring-original.svg':
          return new URL('../assets/imgs/icon/spring-original.svg', import.meta.url).href;
        case 'uniapp.png':
          return new URL('../assets/imgs/icon/uniapp.png', import.meta.url).href;
        default:
          return '';
      }
    },
    getTechIconName(file) {
      // 用文件名映射到更“像人”的技术栈名称（用于 title/alt）
      switch (file) {
        case 'java-original.svg':
          return 'Java';
        case 'python-original.svg':
          return 'Python';
        case 'html5-original.svg':
          return 'HTML5';
        case 'css3-original.svg':
          return 'CSS3';
        case 'javascript-original.svg':
          return 'JavaScript';
        case 'cplusplus-original.svg':
          return 'C++';
        case 'vuejs-original.svg':
          return 'Vue';
        case 'git-original.svg':
          return 'Git';
        case 'intellij-original.svg':
          return 'IntelliJ IDEA';
        case 'vscode-original.svg':
          return 'VS Code';
        case 'pycharm-original.svg':
          return 'PyCharm';
        case 'astro-original.svg':
          return 'Astro';
        case 'mysql-original.svg':
          return 'MySQL';
        case 'maven-original.svg':
          return 'Maven';
        case 'spring-original.svg':
          return 'Spring';
        case 'uniapp.png':
          return 'UniApp';
        default:
          return file;
      }
    },
    hideImage(e) {
      const target = e && e.target ? e.target : null;
      if (target) target.style.display = 'none';
    },

    techIconError(e) {
      const target = e && e.target ? e.target : null;
      if (!target) return;
      const fallback = this.techIconFallback;
      if (target.src !== fallback) target.src = fallback;
      target.style.display = 'block';
    },

    initAnimatedTitles() {
      const titleEl = this.$refs.animatedTitle;
      const subtitleEl = this.$refs.animatedSubtitle;
      if (!titleEl || !subtitleEl) return;

      const buildChars = (el, text, className) => {
        el.innerHTML = '';
        const safe = String(text || '');
        for (let i = 0; i < safe.length; i += 1) {
          const span = document.createElement('span');
          span.className = className;
          span.textContent = safe[i] === ' ' ? '\u00A0' : safe[i];
          span.style.animationDelay = `${i * 0.08}s`;
          el.appendChild(span);
        }
      };

      buildChars(titleEl, this.titleText, 'title-char');
      buildChars(subtitleEl, this.subtitleText, 'subtitle-char');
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

      if (gridEl && typeof window !== 'undefined') {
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
.about-page {
  width: 100%;
  min-height: calc(100vh - 68px);
  padding: 20px;
  box-sizing: border-box;
  color: var(--ink);
  display: flex;
  justify-content: center;
  background: var(--paper);
}

.about-inner {
  width: 100%;
  max-width: 1100px;
}

.hero {
  text-align:center;
  padding: 20px 0 26px;
}
.hero-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 15px;
}
.hero-avatar {
  width: 76px;
  height: 76px;
  border-radius:50%;
  object-fit:cover;
}
.hero-titles {overflow-wrap:anywhere;max-width:100%}
.hero-title {
  margin: 0;
  font-size: 46px;
  line-height: 1.05;
  letter-spacing: 0.06em;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.hero-subtitle {
  margin: 10px 0 0;
  font-size: 16px;
  font-weight: 500;
  color: var(--quiet);
}

.title-char,
.subtitle-char {
  display: inline-block;
  opacity: 0;
  animation: titleCharIn 0.65s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
}

.subtitle-char {
  animation-name: subtitleCharIn;
}

@keyframes titleCharIn {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.45);
    filter: blur(1px);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: blur(0);
  }
}

@keyframes subtitleCharIn {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.6);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.tags-container {
  justify-content:center;
  margin-top: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.about-tag {
  background: var(--wash);
  display: inline-flex;
  align-items: center;
  padding: 7px 12px;
  border-radius: 999px;
  font-size: 13px;
  color: var(--ink);
  border: 1px solid var(--rule);
  box-shadow: none;
}

.section-card {
  margin-top: 18px;
  padding: 20px 18px;
  border-radius: 16px;
  border: 1px solid var(--rule);
  background: var(--base);
  box-shadow: none;
}

.section-title {
  margin: 0 0 12px;
  font-size: 24px;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.muted {
  margin: 0 0 14px;
  color: var(--quiet);
}

.stats-card {
  margin-top: 14px;
  padding: 16px 14px;
}

.stats-inline {
  margin-top: 14px;
}

.stats-title-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.section-title--stats {
  margin-bottom: 0;
  font-size: 22px;
}

.muted--stats {
  margin-bottom: 10px;
  font-size: 12px;
  color: var(--quiet);
}

.stats-images.stats-images--stats {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(0, max-content);
  row-gap: 8px;
  column-gap: 12px;
  align-items: start;
  justify-items: start;
  justify-content: flex-start;
  width: 100%;
  margin-top: 8px;
}

.stats-img--stats {
  /* “很小”：缩到你主页信息卡片那种密度 */
  max-width: 320px;
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
}

.stats-img--badge {
  max-width: 180px;
  margin-left: 0 !important;
  margin-right: 0 !important;
}

.info-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 10px;
}

.info-list li {
  line-height: 1.65;
  color: var(--quiet);
  padding-left: 14px;
  position: relative;
}

.info-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.6em;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--tint);
  box-shadow: none;
}

.accent-text {
  color: var(--note);
  font-weight: 600;
}

.social-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.social-button {
  text-decoration: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 14px 12px;
  border-radius: 14px;
  border: 1px solid var(--rule);
  background: var(--wash);
  box-shadow: none;
  color: var(--ink);
  transition: transform 0.15s ease, box-shadow 0.15s ease, border 0.15s ease, background 0.15s ease;
}

.social-button i {
  font-size: 18px;
  color: var(--note);
}

.social-button span {
  font-weight: 700;
  letter-spacing: 0.02em;
}

.social-button:hover {
  transform: translateY(-2px);
  border: 1px solid var(--rule);
  background: var(--tint);
  box-shadow: none;
}

.stats-images {
  display: flex;
  /* flex-direction: column; */
  
  gap: 14px;
}

.stats-img {
  /* width: 100%; */
  margin: 0 auto;
  border-radius: 12px;
  border: 1px solid var(--rule);
  background: var(--wash);
}

.tech-marquee {
  --tech-marquee-bg: rgba(0, 0, 0, 0.25);
  --tech-marquee-bg: rgba(255, 255, 255, 0.07);
  --tech-marquee-border: rgba(255, 255, 255, 0.22);
  --tech-icon-bg: rgba(0, 184, 40, 0.22);
  --tech-icon-border: rgba(0, 184, 40, 0.5);
  --tech-icon-shadow: rgba(0, 184, 40, 0.24);

  border-radius: 10px;
  border: 1px solid var(--tech-marquee-border);
  background: var(--tech-marquee-bg);
  overflow: hidden;
  padding: 22px 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tech-marquee-row {
  width: max-content;
  display: flex;
  gap: 22px;
  padding: 0 18px;
  align-items: center;
  animation: techMarquee 55s linear infinite;
}

@keyframes techMarquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

.tech-marquee-row--right {
  animation: techMarqueeReverse 55s linear infinite;
}

@keyframes techMarqueeReverse {
  from {
    transform: translateX(-50%);
  }
  to {
    transform: translateX(0);
  }
}

.anime-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.anime-title-row .section-title {
  margin: 0;
}

.anime-collapse-btn {
  flex: 0 0 auto;
  background: var(--tint);
  border: 1px solid var(--rule);
  color: var(--quiet);
  padding: 8px 12px;
  border-radius: 12px;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}

.anime-collapse-btn:hover {
  border-color: var(--rule);
  box-shadow: none;
}

.anime-collapse-btn:focus {
  outline: none;
  box-shadow: none;
}

.tech-icon {
  width: 106px;
  height: 106px;
  display: block;
  box-sizing: border-box;
  padding: 14px;
  border-radius: 16px;
  background: var(--tech-icon-bg);
  border: 1px solid var(--tech-icon-border);
  object-fit: contain;
  opacity: 0.95;
  filter: drop-shadow(0 8px 20px var(--tech-icon-shadow));
}

.anime-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 6px;
  padding: 0;
}

.anime-card {
  position: relative;
  border-radius: 10px;
  border: 1px solid var(--rule);
  background: var(--wash);
  overflow: hidden;
  box-shadow: none;
  transition: transform 0.15s ease, border 0.15s ease, box-shadow 0.15s ease;
  text-decoration: none;
}

.anime-card::before {
  content: '';
  position: absolute;
  left: -20%;
  top: -30%;
  width: 140%;
  height: 55px;
  background: var(--rule);
  transform: translateY(-60px);
  opacity: 0;
  transition: opacity 0.15s ease, transform 0.25s ease;
  pointer-events: none;
}

.anime-card:hover {
  transform: translateY(-3px);
  border-color: var(--rule);
  box-shadow: none;
}

.anime-card:hover::before {
  opacity: 1;
  transform: translateY(160px);
}

.anime-card-img {
  width: 100%;
  /* 强制展示框比例：29:32；用 cover 填满避免留白 */
  aspect-ratio: 125 / 176;
  height: auto;
  object-fit: cover;
  display: block;
  filter: grayscale(30%);
  transition: filter 0.2s ease, transform 0.2s ease;
  background: transparent;
}

.anime-card:hover .anime-card-img {
  filter: grayscale(0%);
  transform: scale(1.02);
}

@media (max-width: 980px) {
  .hero-title {
    font-size: 42px;
  }
}

@media (max-width: 520px) {
  .about-page {
    padding: 14px;
  }

  .hero-top {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .hero-avatar {
    width: 62px;
    height: 62px;
  }

  .hero-title {
    font-size: 34px;
  }

  .hero-subtitle {
    font-size: 15px;
  }

  .social-grid {
    grid-template-columns: 1fr 1fr;
  }

  .section-card {
    padding: 18px 14px;
  }

  .anime-title-row {
    margin-bottom: 10px;
  }

  .stats-images.stats-images--stats {
    grid-template-columns: 1fr;
    justify-items: center;
    justify-content: center;
  }

  .stats-title-row {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .section-title--stats {
    width: 100%;
    text-align: left;
  }

  .stats-img--stats {
    max-width: min(100%, 320px);
  }

  .stats-img--badge {
    margin-left: auto !important;
    margin-right: auto !important;
  }
}
</style>