<template>
  <div class="post-container page-width" :class="{ 'with-assistant': assistantOpen }">
    <!-- 阅读模式：全屏、白底黑字、左右双滚动（文章/目录分离） -->
    <div
      v-if="isReadingMode"
      class="reader-overlay"
      data-lenis-prevent
      role="dialog"
      aria-label="阅读模式"
      @keydown.esc="exitReadingMode"
      aria-modal="true"
    >
      <button ref="exitReader" class="reader-exit" type="button" @click="exitReadingMode">退出阅读</button>
      <button
        v-if="headings.length"
        class="reader-toc-mobile-toggle"
        :aria-expanded="isMobileReaderTocOpen"
        type="button"
        @click="toggleMobileReaderToc"
      >
        目录
      </button>

      <div class="reader-shell">
        <!-- 目录（左侧） -->
        <aside
          v-if="headings.length"
          class="reader-toc"
          :class="{ 'reader-toc--mobile-open': isMobileReaderTocOpen }"
          ref="readerToc"
        >
          <div class="reader-toc-title">目录</div>
          <div class="reader-toc-content" ref="readerTocContent">
            <ul class="reader-toc-list">
              <li
                v-for="(h, index) in tocItems"
                :key="index"
                class="reader-toc-item"
                :class="{ 'reader-toc-item--active': h.anchor === activeReaderAnchor }"
                :style="{ marginLeft: (Math.min(h.level, 6) - 1) * 14 + 'px' }"
                v-show="!h.hidden"
                @click="scrollToAnchorReader(h)"
              >
                <span
                  v-if="h.hasChildren"
                  class="reader-toc-toggle"
                  @click.stop="toggleCollapse(index)"
                >
                  {{ h.collapsed ? '▶' : '▼' }}
                </span>
                <span v-else class="reader-toc-toggle reader-toc-toggle-placeholder"></span>

                <span class="reader-toc-link">{{ h.title }}</span>
              </li>
            </ul>
          </div>
        </aside>
        <div
          v-if="headings.length && isMobileReaderTocOpen"
          class="reader-toc-backdrop"
          @click="isMobileReaderTocOpen = false"
        ></div>

        <!-- 文章内容（右侧） -->
        <div class="reader-main">
          <div class="reader-content-scroller" ref="readerContentScroller">
            <article class="reader-article" ref="readerArticle">
              <h1 class="reader-title">{{ frontMatter.title || post.title }}</h1>

              <div class="reader-meta">
                <p v-if="frontMatter.tags?.length">标签：{{ frontMatter.tags.join(', ') }}</p>
                <p v-if="frontMatter.category?.length">分类：{{ frontMatter.category.join(', ') }}</p>
                <p>更新于 {{ formatDate(frontMatter.updated || post.updateTime || '') }}</p>
              </div>

              <div v-if="frontMatter.description" class="reader-description">
                <p>{{ frontMatter.description }}</p>
              </div>

              <hr class="reader-hr" />

              <div class="reader-post-content" v-html="renderedMarkdown"></div>
            </article>
          </div>
        </div>
      </div>
    </div>

    <!-- 文章内容（左侧） -->
    <main class="post-main">
      <div class="post-detail">
        <div class="post-links">
          <PageBack :fallback="column ? '/columns/' + column : '/archive'"
            :fallback-label="column ? '返回技术专栏' : '返回文章归档'" />
          <button type="button" v-if="post.id && !post.editing && !assistantOpen" class="ask" @click="setAssistantOpen(true)">✦ AI 阅读助手</button>
        </div>
        <div v-if="loadError" role="alert">文章加载失败。<button @click="loadPost(id)">重试</button></div>
        <div v-else-if="postNotFound" class="post-not-found">
          <h1>文章未找到</h1>
          <p class="post-not-found-desc">该文章可能已下线或链接地址有误。</p>
          <p><router-link to="/">返回首页</router-link> ｜ <router-link to="/archive">查看文章归档</router-link></p>
        </div>
        <p v-else-if="!post.id" role="status">正在加载文章…</p>
        <!-- 标题 -->
        <h1 v-if="post.id">{{ frontMatter.title || post.title }}</h1>

        <!-- 元信息 -->
        <div v-if="post.id" class="post-meta">
          <p v-if="frontMatter.tags?.length">标签：<router-link v-for="name in frontMatter.tags" :key="name"
            class="topic-link" :to="{path:'/archive',query:{topic:name}}">{{ name }}</router-link></p>
          <p v-if="frontMatter.category?.length">分类：<router-link v-for="name in frontMatter.category" :key="name"
            class="topic-link" :to="{path:'/archive',query:{topic:name}}">{{ name }}</router-link></p>
          <p>更新于 {{ formatDate(frontMatter.updated || post.updateTime || '') }}</p>
        </div>

        <!-- 描述 -->
        <div v-if="frontMatter.description" class="post-description">
          <p>{{ frontMatter.description }}</p>
        </div>

        <hr v-if="post.id" />

        <!-- 正文 -->
        <ReaderTools v-if="post.id && !post.editing" ref="readerTools" :key="post.id" :id="String(post.id)" :from-column="!!column" />
        <div v-if="post.id" ref="postContent" class="post-content" v-html="renderedMarkdown"></div>

        <div id="member-discussion"></div>
        <ReadingLinks v-if="post.id && !post.editing" :id="post.id" />
        <!-- 文章评论区域（Twikoo） -->
        <section v-if="post.id && commentsEnabled" id="comments" class="post-comments">
          <h2 class="post-comments-title">评论</h2>
          <div class="post-comment-card">
            <TwikooEmbed id="tcomment-post" :path="'/posts/' + id" />
          </div>
        </section>
      </div>
    </main>

    <ReadingAssistant v-if="post.id && !post.editing" :id="String(post.id)" :open="assistantOpen"
      @close="setAssistantOpen(false)" @noted="$refs.readerTools?.reloadNotes()" />
    <div v-if="headings.length" v-show="!assistantOpen" class="toc-sidebar-container">
    <!-- 目录（右侧，可折叠） -->
    <aside
      class="toc-sidebar"
      :class="{ 'toc-sidebar--mobile-open': isMobileTocOpen }"
      ref="tocSidebar"
      tabindex="0"
      @blur="onMobileTocBlur"
      @wheel.passive="onTocWheel"
    >
      <div class="toc-title">目录</div>
      <ul ref="tocList" class="toc-list">
        <li
          v-for="(h, index) in tocItems"
          :key="index"
          class="toc-item"
          :style="{ marginLeft: (Math.min(h.level, 6) - 1) * 14 + 'px' }"
          v-show="!h.hidden"
          @click="scrollToAnchor(h)"
        >
          <span
            v-if="h.hasChildren"
            class="toc-toggle"
            @click.stop="toggleCollapse(index)"
          >
            {{ h.collapsed ? '▶' : '▼' }}
          </span>
          <span
            v-else
            class="toc-toggle toc-toggle-placeholder"
          ></span>
          <span class="toc-link">
            {{ h.title }}
          </span>
        </li>
      </ul>
    </aside>
  </div>

    <!-- 文章操作共用一层玻璃，手机端随文章末尾收起。 -->
    <div class="float-buttons" role="group" aria-label="文章工具" v-if="!isReadingMode && !assistantOpen && post.id">
      <div v-if="showReaderGuide" class="reader-guide" role="status" aria-live="polite">
        <button
          class="reader-guide__close"
          type="button"
          aria-label="关闭阅读模式引导"
          @click="dismissReaderGuide"
        >
          ×
        </button>
        <p class="reader-guide__title">推荐使用阅读模式</p>
        <p class="reader-guide__desc">点击右侧「阅」按钮，全屏沉浸式阅读文章</p>
      </div>
      <button v-if="!post.editing" class="float-btn ai-toggle" type="button" aria-label="打开 AI 阅读助手" @click="setAssistantOpen(true)">AI</button>
      <button v-if="commentsEnabled" class="float-btn" aria-label="查看评论" @click="scrollToComments">
        评
      </button>
      <button class="float-btn" aria-label="返回顶部" @click="scrollToTop">
        顶
      </button>
      <!-- 按下按钮时保留目录焦点，避免 blur 先关闭、click 又重新打开。 -->
      <button v-if="headings.length" ref="tocToggle" class="float-btn float-btn--toc" aria-label="文章目录"
        :aria-expanded="isMobileTocOpen" @pointerdown.prevent @click="toggleMobileToc">
        目
      </button>
      <button ref="enterReader" aria-label="阅读模式" class="float-btn float-btn--reader" type="button" @click="toggleReadingMode">
        阅
      </button>
    </div>
  </div>
</template>

<script>
import ReadingAssistant from '@/components/ReadingAssistant.vue';
import PageBack from '@/components/PageBack.vue';
import '@/assets/css/project-pages.css';
import ReaderTools from '@/center/ReaderTools.vue';
import ReadingLinks from '@/components/ReadingLinks.vue';
import { timelineBeforeList } from '@/utils/requestTimeline';
import { postToc } from '@/utils/postToc';
import { loadHighlighter } from '@/utils/postHighlight';
import { names } from '@/utils/publications';
import { site, trackReading } from '../studio';
import { fetchPostById } from '@/api';
import TwikooEmbed from '@/components/TwikooEmbed.vue';
import { getTwikooEnvId } from '@/utils/twikoo';
import MarkdownIt from 'markdown-it';
import { markRaw } from 'vue';
import DOMPurify from 'dompurify';
import fm from 'front-matter';
import 'highlight.js/styles/github-dark.css';
import { SmoothScroll, getLenis, prepareSmoothScroll, destroySmoothScroll, scrollOptions, scrollPageTo } from '@/plugins/smoothScroll';
import { motionEnabled } from '@/utils/motion';
import { updatePageSeo, extractPlainTextExcerpt, buildCanonicalUrl } from '@/utils/seo';
import { ensureAdsenseLoaded } from '@/utils/adsense';

async function loadMath(content) {
  if (content.indexOf('$') === content.lastIndexOf('$')) return null;
  // texmath 已内置对 KaTeX 的引用，额外导入 ESM 版会重复打包渲染引擎。
  const [plugin] = await Promise.all([
    import('markdown-it-texmath'), import('katex/dist/katex.min.css')
  ]);
  return plugin.default;
}

export default {
  name: 'PostDetail',
  components: { TwikooEmbed, ReadingLinks, ReaderTools, ReadingAssistant, PageBack },
  props: ['id'],
  data() {
    return {
      post: {},
      assistantOpen: false,
      assistantPosition: null,
      renderTools: {},
      loadError: false,
      commentsEnabled: !!getTwikooEnvId(),
      postNotFound: false,
      frontMatter: {},
      headings: [],     // { level, title, anchor }
      collapsedMap: {}, // 折叠状态按标题顺序保存，普通目录和阅读模式共用。
      isMobileTocOpen: false,
      isReadingMode: false,
      isMobileReaderTocOpen: false,
      activeReaderAnchor: null,
      __prevBodyOverflow: undefined,
      __prevHtmlOverflow: undefined,
      __readerLenisContent: null,
      __readerLenisToc: null
      ,
      __destroyedSmoothScrollByReader: false,
      showReaderGuide: false,
      readerGuideStorageKey: 'post-detail-reader-guide-shown-v1'
    };
  },
  computed: {
    tocItems() {
      return postToc(this.headings, this.collapsedMap);
    },
    column() {
      const slug = this.$route.query.column;
      return typeof slug === 'string' && /^[a-z0-9-]{1,48}$/.test(slug) ? slug : '';
    },
    renderedMarkdown() {
      const { hljs, math } = this.renderTools;
      const md = new MarkdownIt({
        // 禁用 Markdown 原生 HTML，降低 XSS 风险
        html: false,
        highlight: function (str, lang) {
          if (lang && hljs?.getLanguage(lang)) {
            try {
              return hljs.highlight(str, { language: lang }).value;
            } catch (_) {}
          }
          return ''; // 不高亮时走默认转义
        }
      });
      if (math) md.use(math, { delimiters: 'dollars' });

      md.renderer.rules.bullet_list_open = (tokens, index, options, env, self) => {
        const chart = timelineBeforeList(tokens, index, md.utils.escapeHtml);
        return chart + self.renderToken(tokens, index, options);
      };

      // 自定义代码块渲染：增加头部信息 & 复制按钮
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const info = token.info ? token.info.trim() : '';
        const lang = info.split(/\s+/g)[0] || '';
        const rawCode = token.content;

        let highlighted = '';
        if (options.highlight) {
          highlighted = options.highlight(rawCode, lang) || '';
        }

        const finalCode =
          highlighted || md.utils.escapeHtml(rawCode || '');
        const langLabel = md.utils.escapeHtml(lang || 'Text');

        return `
<div class="code-block">
  <div class="code-block__header">
    <span class="code-block__lang">${langLabel}</span>
    <button class="code-block__copy" type="button">复制</button>
  </div>
  <pre class="code-block__body"><code class="hljs language-${langLabel.toLowerCase()}">${finalCode}</code></pre>
</div>`;
      };

      // 自定义图片渲染规则
      md.renderer.rules.image = function (tokens, idx) {
        const token = tokens[idx];
        const src = md.utils.escapeHtml(token.attrGet('src') || '');
        const alt = md.utils.escapeHtml(token.content);
        return `<img loading="lazy" decoding="async" src="${src}" alt="${alt}" style="max-width: 100%; height: auto; display: block; margin: 10px 0;" />`;
      };

      // 自定义标题渲染规则（添加锚点）
      md.renderer.rules.heading_open = (tokens, idx) => {
        const token = tokens[idx];
        const level = token.tag.slice(1);
        const nextToken = tokens[idx + 1];
        const title = nextToken.content;
        const anchor = title
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^\w\-一-龥]/g, '');
        return `<h${level} id="${anchor}">`;
      };

      // 解析 Front-matter 并分离正文
      const article = this.post.id ? this.renderTools.article : null;
      const { body, attributes } = article ?? fm(this.post.content || '');
      this.frontMatter = {
        ...attributes,
        tags: names(attributes?.tags || this.post.tags),
        category: names(attributes?.category || attributes?.categories || this.post.category)
      };

      const fmt = String(
        attributes?.format ?? attributes?.contentFormat ?? ''
      ).toLowerCase();

      // 整篇 HTML：不经 Markdown 解析，避免 *、缩进等被当成 Markdown
      if (fmt === 'html') {
        const htmlWithAnchors = this.ensureHtmlHeadingAnchors(body || '');
        const sanitizedHtml = DOMPurify.sanitize(htmlWithAnchors);
        this.extractHeadingsFromHtml(sanitizedHtml);
        return sanitizedHtml;
      }

      this.extractHeadingsFromMarkdown(body);
      return DOMPurify.sanitize(md.render(body));
    }
  },
  watch: {
    renderedMarkdown() {
      this.$nextTick(() => {
        if (this.disposed) return;
        this.enhanceCodeBlocks();
        this.updateTocPosition();
      });
    }
  },
  methods: {
    async setAssistantOpen(open) {
      if (open === this.assistantOpen) return;
      const inline = !window.matchMedia('(max-width: 900px)').matches;
      const y = window.scrollY;
      // 未滚动就精确回到原位。若已在分栏中继续阅读，按当前段落对齐，避免被拉回旧位置。
      const resume = !open && this.assistantPosition?.sideY === y ? this.assistantPosition.pageY : null;
      let anchor;
      if (inline && resume === null && y > 0) {
        for (const block of this.$refs.postContent.children) {
          const rect = block.getBoundingClientRect();
          if (rect.top >= window.innerHeight) break;
          if (rect.bottom > 90 && !block.matches('.request-timing')) {
            anchor = { block, top: rect.top };
            break;
          }
        }
      }

      this.assistantOpen = open;
      this.isMobileTocOpen = false;
      await this.$nextTick();
      if (this.disposed || this.assistantOpen !== open) return;
      if (!open) this.updateTocPosition();
      if (!inline) return;

      const top = anchor ? window.scrollY + anchor.block.getBoundingClientRect().top - anchor.top : resume ?? y;
      const lenis = getLenis();
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(top, { immediate: true });
      } else {
        window.scrollTo({ top, behavior: 'instant' });
      }
      this.assistantPosition = open ? { pageY: y, sideY: window.scrollY } : null;
    },
    updateTocPosition() {
      // 阅读模式时不需要计算右侧目录位置
      if (this.isReadingMode) return;
      // 仅桌面端需要精确贴右；移动端 TOC 走抽屉 fixed right/bottom
      if (typeof window === 'undefined') return;
      const tocEl = this.$refs.tocSidebar;
      if (!tocEl) return;

      // 移动端：清掉桌面端写入的内联定位，让 media query 的 right/bottom 生效
      if (window.innerWidth <= 768) {
        tocEl.style.left = '';
        tocEl.style.right = '';
        return;
      }

      const postCard = this.$el.querySelector('.post-detail');
      if (!postCard) return;

      const gap = 20;
      const viewportPadding = 16;

      const postRect = postCard.getBoundingClientRect();
      const tocRect = tocEl.getBoundingClientRect();
      const tocWidth = tocRect.width || 260;

      // 理想位置：紧贴文章卡片右侧
      let left = postRect.right + gap;

      // 夹在视口内，避免越界
      const maxLeft = window.innerWidth - viewportPadding - tocWidth;
      if (left > maxLeft) left = maxLeft;
      if (left < viewportPadding) left = viewportPadding;

      tocEl.style.left = `${left}px`;
      tocEl.style.right = 'auto';
    },

    onTocWheel(event) {
      // 桌面端滚动侧栏，窄屏滚动内层列表。短目录仍让页面接收滚轮。
      const toc = event.currentTarget;
      const list = this.$refs.tocList;
      if (toc.scrollHeight > toc.clientHeight || list.scrollHeight > list.clientHeight) {
        event.stopPropagation();
      }
    },

    headingElement(root, { anchor, occurrence }) {
      if (!occurrence) return document.getElementById(anchor);
      return root?.querySelectorAll(`:is(h1,h2,h3,h4,h5,h6)[id="${CSS.escape(anchor)}"]`)[occurrence];
    },

    // 平滑滚动到锚点（整行点击）
    scrollToAnchor(heading) {
      const el = this.headingElement(this.$refs.postContent, heading);
      if (!el) return;
      const offset = 90; // 和 scroll-margin-top 对齐，可微调
      const rect = el.getBoundingClientRect();
      const top = window.pageYOffset + rect.top - offset;

      scrollPageTo(top);

      // 手机端点击目录项后自动收起目录
      if (window.innerWidth <= 768) {
        this.isMobileTocOpen = false;
      }
    },

    _headingSlugFromText(text) {
      return String(text || '')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\w\-一-龥]/g, '');
    },

    _htmlHeadingPlainText(inner) {
      return String(inner || '')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    },

    /** 为无 id 的 h1~h6 注入 id，与 Markdown 目录逻辑一致 */
    ensureHtmlHeadingAnchors(html) {
      if (!html || typeof html !== 'string') return '';
      const used = new Set();

      let index = 0;
      return html.replace(
        /<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/gi,
        (full, level, attrs, inner) => {
          const attrStr = attrs || '';
          if (/\bid\s*=/i.test(attrStr)) {
            const idMatch = attrStr.match(/\bid\s*=\s*["']([^"']+)["']/i);
            if (idMatch) used.add(idMatch[1]);
            return full;
          }

          index += 1;
          let base = this._headingSlugFromText(this._htmlHeadingPlainText(inner));
          if (!base) base = `heading-${index}`;

          let id = base;
          let n = 0;
          while (used.has(id)) {
            n += 1;
            id = `${base}-${n}`;
          }
          used.add(id);

          const a = attrStr.trim();
          const openCore = a ? `${a} id="${id}"` : `id="${id}"`;
          return `<h${level} ${openCore}>${inner}</h${level}>`;
        }
      );
    },

    extractHeadingsFromHtml(html) {
      const headings = [];
      if (!html) {
        this.headings = [];
        return;
      }
      const re = /<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/gi;
      let m;
      while ((m = re.exec(html)) !== null) {
        const level = parseInt(m[1], 10);
        const attrs = m[2] || '';
        const inner = m[3];
        const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
        const title = this._htmlHeadingPlainText(inner);
        const anchor =
          (idMatch && idMatch[1]) ||
          this._headingSlugFromText(title) ||
          `heading-${headings.length + 1}`;

        headings.push({
          level,
          title: title || anchor,
          anchor
        });
      }
      this.headings = headings;
    },

    // 提取标题：按 # 的真实数量作为层级（H1~H6），排除代码块中的 #
    extractHeadingsFromMarkdown(markdown) {
      const headings = [];
      const lines = (markdown || '').split('\n');
      let inCodeBlock = false;

      lines.forEach(line => {
        const trimmed = line.trim();

        // 代码块内部不解析标题
        if (trimmed.startsWith('```')) {
          inCodeBlock = !inCodeBlock;
          return;
        }
        if (inCodeBlock) return;

        // 匹配行首 # 标题，1~6 个 #
        const m = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (!m) return;

        const level = m[1].length; // 1 ~ 6
        const title = m[2].trim();
        const anchor = this._headingSlugFromText(title);

        headings.push({ level, title, anchor });
      });

      this.headings = headings;
    },

    // 折叠 / 展开某个标题
    toggleCollapse(index) {
      this.collapsedMap[index] = !this.collapsedMap[index];
    },

    formatDate(dateString) {
      if (!dateString) return '未知时间';
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return '无效日期';
      return date.toLocaleDateString('zh-CN');
    },

    // 滚动到页面顶部
    scrollToTop() {
      scrollPageTo(0);
    },

    // 滚动到评论区域（假定评论容器 id 为 comments）
    scrollToComments() {
      const el = document.getElementById('comments');
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const offset = 90; // 和标题滚动偏移保持一致
      const top = window.pageYOffset + rect.top - offset;

      scrollPageTo(top);
    },

    // 切换手机端目录抽屉
    toggleMobileToc() {
      this.isMobileTocOpen = !this.isMobileTocOpen;

      this.$nextTick(() => {
        const target = this.isMobileTocOpen ? this.$refs.tocSidebar : this.$refs.tocToggle;
        target?.focus({ preventScroll: true });
      });
    },

    // 手机端：目录失焦后自动隐藏
    onMobileTocBlur() {
      if (this.isReadingMode) return;
      if (typeof window === 'undefined') return;
      if (window.innerWidth > 768) return;

      this.isMobileTocOpen = false;
    },

    // 阅读模式下：手机目录抽屉开关
    toggleMobileReaderToc() {
      if (typeof window === 'undefined') return;
      if (window.innerWidth > 768) return; // 桌面端不需要手动开关
      this.isMobileReaderTocOpen = !this.isMobileReaderTocOpen;
    },

    // 进入/退出阅读模式（全屏覆盖层，禁用页面滚动）
    toggleReadingMode() {
      if (this.showReaderGuide) {
        this.markReaderGuideAsSeen();
      }
      if (this.isReadingMode) this.exitReadingMode();
      else this.enterReadingMode();
    },

    initReaderGuide() {
      if (typeof window === 'undefined' || !window.localStorage) return;
      try {
        const isSeen = window.localStorage.getItem(this.readerGuideStorageKey) === '1';
        this.showReaderGuide = !isSeen;
      } catch (e) {
        this.showReaderGuide = false;
      }
    },

    markReaderGuideAsSeen() {
      this.showReaderGuide = false;
      if (typeof window === 'undefined' || !window.localStorage) return;
      try {
        window.localStorage.setItem(this.readerGuideStorageKey, '1');
      } catch (e) {}
    },

    dismissReaderGuide() {
      this.markReaderGuideAsSeen();
    },

    enterReadingMode() {
      if (this.isReadingMode) return;
      this.__prevBodyOverflow = document.body.style.overflow;
      this.__prevHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';

      this.isReadingMode = true;
      this.isMobileReaderTocOpen = false;
      this.__destroyedSmoothScrollByReader = false;

      // 移动端：阅读模式只允许内容滚动，避免全站 Lenis 抢占触摸导致无法滑动
      if (typeof window !== 'undefined' && window.innerWidth <= 768) {
        destroySmoothScroll();
        this.__destroyedSmoothScrollByReader = true;
      }

      this.$nextTick(() => {
        if (this.disposed || !this.isReadingMode) return;
        // 阅读模式是 v-if 动态渲染，需要重新绑定代码块复制按钮事件
        this.enhanceCodeBlocks();
        this.$refs.exitReader?.focus({ preventScroll: true });
        this.initReaderSmoothScroll();
      });
    },

    exitReadingMode() {
      if (!this.isReadingMode) return;

      this.destroyReaderSmoothScroll();
      this.isReadingMode = false;
      this.isMobileReaderTocOpen = false;
      this.$nextTick(() => this.$refs.enterReader?.focus({ preventScroll: true }));
      // 移动端：恢复全站 Lenis
      if (this.__destroyedSmoothScrollByReader) {
        prepareSmoothScroll();
        this.__destroyedSmoothScrollByReader = false;
      }

      // 恢复页面滚动
      document.body.style.overflow =
        this.__prevBodyOverflow !== undefined ? this.__prevBodyOverflow : '';
      document.documentElement.style.overflow =
        this.__prevHtmlOverflow !== undefined ? this.__prevHtmlOverflow : '';

      this.__prevBodyOverflow = undefined;
      this.__prevHtmlOverflow = undefined;
    },

    // 阅读模式：滚动到指定锚点（针对内容滚动容器，不用 window.pageYOffset）
    scrollToAnchorReader(heading) {
      const el = this.headingElement(this.$refs.readerArticle, heading);
      const scroller = this.$refs.readerContentScroller;
      if (!el || !scroller) return;

      const offset = 24; // 给标题/间距留白

      // 两种滚动方式共用一个坐标，避免元素的 scroll-margin 被再次扣除。
      const scrollerRect = scroller.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const nextTop = scroller.scrollTop + (elRect.top - scrollerRect.top) - offset;
      if (this.__readerLenisContent) this.__readerLenisContent.scrollTo(nextTop);
      else scroller.scrollTo({ top: nextTop, behavior: motionEnabled() ? 'smooth' : 'instant' });

      if (typeof window !== 'undefined' && window.innerWidth <= 768) {
        this.isMobileReaderTocOpen = false;
      }
    },

    initReaderSmoothScroll() {
      if (!this.isReadingMode) return;
      if (this.__readerLenisContent || this.__readerLenisToc) return;

      // 移动端：避免 Lenis 自定义滚动容器在部分机型上“滚不动”
      // 让阅读内容与目录走原生容器滚动（仍可保持目录跟随逻辑）
      if (window.innerWidth <= 768) return;

      if (!motionEnabled()) return;

      const contentWrapper = this.$refs.readerContentScroller;
      const content = this.$refs.readerArticle;
      if (contentWrapper && content) {
        this.__readerLenisContent = markRaw(new SmoothScroll({
          wrapper: contentWrapper,
          content,
          ...scrollOptions
        }));
      }

      const tocWrapper = this.$refs.readerToc;
      const tocContent = this.$refs.readerTocContent;
      if (tocWrapper && tocContent) {
        this.__readerLenisToc = markRaw(new SmoothScroll({
          wrapper: tocWrapper,
          content: tocContent,
          ...scrollOptions
        }));
      }
    },

    destroyReaderSmoothScroll() {
      this.__readerLenisContent?.destroy();
      this.__readerLenisToc?.destroy();
      this.__readerLenisContent = null;
      this.__readerLenisToc = null;
    },

    // 为代码块绑定复制事件
    enhanceCodeBlocks() {
      const blocks = this.$el.querySelectorAll('.code-block');
      blocks.forEach(block => {
        const btn = block.querySelector('.code-block__copy');
        if (!btn || btn.dataset.bound === 'true') return;

        btn.dataset.bound = 'true';
        btn.setAttribute('aria-live', 'polite');
        const label = btn.textContent;
        let reset;
        btn.addEventListener('click', async () => {
          const codeEl = block.querySelector('pre code');
          if (!codeEl || btn.ariaBusy === 'true') return;
          clearTimeout(reset);
          btn.ariaBusy = 'true';
          btn.classList.remove('code-block__copy--success');
          const text = codeEl.innerText;
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(text);
            } else {
              const textarea = document.createElement('textarea');
              textarea.value = text;
              textarea.style.cssText = 'position:fixed;opacity:0';
              document.body.appendChild(textarea);
              try {
                textarea.select();
                if (!document.execCommand('copy')) throw Error('浏览器无法复制');
              } finally {
                textarea.remove();
                btn.focus({ preventScroll: true });
              }
            }
            btn.textContent = '已复制';
            btn.classList.add('code-block__copy--success');
          } catch {
            btn.textContent = '复制失败';
          } finally {
            btn.ariaBusy = 'false';
            reset = setTimeout(() => {
              btn.textContent = label;
              btn.classList.remove('code-block__copy--success');
            }, 2000);
          }
        });
      });
    },

    applyPostSeo(postData) {
      if (!postData || !postData.id) {
        updatePageSeo({
          title: '文章未找到',
          description: '请求的文章不存在或已下线。',
          canonicalPath: `/posts/${this.id || ''}`,
          robots: 'noindex, nofollow'
        });
        return;
      }

      let parsedAttrs = {};
      try {
        const parsed = fm(postData.content || '');
        parsedAttrs = parsed?.attributes || {};
      } catch (_) {}

      const title = parsedAttrs.title || postData.title || '文章详情';
      const description =
        parsedAttrs.description ||
        postData.description ||
        extractPlainTextExcerpt(postData.content, 160);
      const canonicalPath = `/posts/${postData.id}`;
      const canonicalUrl = buildCanonicalUrl(canonicalPath);
      const isEditing = Boolean(postData.editing);

      const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: title,
        description,
        url: canonicalUrl,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl
        },
        author: {
          '@type': 'Person',
          name: site.owner,
          url: location.origin + '/resume'
        }
      };
      if (postData.cover) {
        jsonLd.image = [postData.cover];
      }
      if (postData.createTime) {
        jsonLd.datePublished = postData.createTime;
      }
      if (postData.updateTime || postData.createTime) {
        jsonLd.dateModified = postData.updateTime || postData.createTime;
      }

      updatePageSeo({
        title,
        description,
        canonicalPath,
        robots: isEditing ? 'noindex, follow' : '',
        jsonLd
      });

      // 仅对有效且非“正在编辑”状态的正式文章触发 AdSense 加载
      if (!isEditing) {
        ensureAdsenseLoaded();
      }
    },

    async loadPost(postId) {
      const request = this.postRequest = Symbol();
      const stale = () => this.disposed || this.id !== postId || this.postRequest !== request;
      this.loadError = false;
      this.postNotFound = false;
      try {
        const response = await fetchPostById(postId);
        if (stale()) return;
        if (response?.code !== 200 && response?.code !== 404) throw new Error('文章读取失败');
        const data = response?.data;
        if (!data || !data.id) {
          this.post = {};
          this.postNotFound = true;
          this.applyPostSeo(null);
          return;
        }
        const article = fm(data.content || '');
        const format = article.attributes.format ?? article.attributes.contentFormat;
        const body = String(format).toLowerCase() === 'html' ? '' : article.body;
        const [hljs, math] = await Promise.all([loadHighlighter(body), loadMath(body)]);
        if (stale()) return;
        this.renderTools = markRaw({ hljs, math, article });
        this.stopReading?.();
        if (!data.editing) this.stopReading = trackReading(data.id);
        this.post = data;
        this.applyPostSeo(data);
      } catch (error) {
        if (stale()) return;
        if (error.response?.status === 404) {
          this.postNotFound = true;
          this.applyPostSeo(null);
          return;
        }
        console.error('加载文章失败:', error);
        this.post = {};
        this.loadError = true;
      }
    }
  },
  async created() {
    await this.loadPost(this.id);
  },
  async mounted() {
    this.__systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.__syncReaderMotion = () => {
      if (!this.isReadingMode) return;
      if (this.__destroyedSmoothScrollByReader) destroySmoothScroll();
      if (!motionEnabled()) this.destroyReaderSmoothScroll();
      else this.initReaderSmoothScroll();
    };
    this.__systemMotion.addEventListener('change', this.__syncReaderMotion);
    window.addEventListener('resize', this.updateTocPosition, { passive: true });
    await this.$nextTick();
    if (this.disposed) return;
    this.initReaderGuide();
    this.updateTocPosition();
  },
  beforeUnmount() {
    this.__systemMotion.removeEventListener('change', this.__syncReaderMotion);
    this.disposed = true;
    this.stopReading?.();
    window.removeEventListener('resize', this.updateTocPosition);

    this.destroyReaderSmoothScroll();

      // 兜底：如果在阅读模式中离开页面，尽量恢复全站 Lenis
      if (this.__destroyedSmoothScrollByReader) {
        prepareSmoothScroll();
        this.__destroyedSmoothScrollByReader = false;
      }

    // 兜底：离开页面时恢复滚动
    if (this.isReadingMode) {
      document.body.style.overflow =
        this.__prevBodyOverflow !== undefined ? this.__prevBodyOverflow : '';
      document.documentElement.style.overflow =
        this.__prevHtmlOverflow !== undefined ? this.__prevHtmlOverflow : '';
    }
  }
};
</script>

<style scoped>
.topic-link { display:inline-block; color:var(--quiet); text-decoration:none; margin-right:10px; border-bottom:1px dashed var(--rule); font-size:14px; }
.topic-link:hover { color:var(--note); }

.post-container {
  display: flex;
  gap: 20px;
  margin-block: 40px;
  padding-block: 20px;
  justify-content: center;
  align-items: flex-start;
}

.post-main {
  flex: 1;
  min-width: 0;
}

.post-not-found {
  text-align: center;
  padding: 48px 24px;
}

.post-not-found-desc {
  color: var(--quiet);
  margin: 12px 0 20px;
}

.post-not-found a {
  color: var(--note);
  text-decoration: none;
}

.post-not-found a:hover {
  text-decoration: underline;
}

.toc-sidebar-container {
  flex: 0 0 260px;
  position: relative;
  align-self: flex-start;
}

/* 目录在右侧，宽度较窄，并固定在页头下面 */
.toc-sidebar {
  width: min(260px, calc(100vw - 32px));
  background-color: var(--base);
  padding: 12px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--quiet);
  height: fit-content;
  overflow-y: auto;
  max-height: 80vh;
  position: fixed;
  right: 16px; /* 默认回退：避免窄屏重叠 */
  left: auto;
  scrollbar-color: #8fa3b5 #1f1f1f; /* Firefox: thumb track */
  scrollbar-width: thin; /* Firefox */
}

.toc-sidebar::-webkit-scrollbar {
  width: 10px;
}

.toc-sidebar::-webkit-scrollbar-track {
  background: #1f1f1f;
  border-radius: 999px;
}

.toc-sidebar::-webkit-scrollbar-thumb {
  background: #8fa3b5;
  border-radius: 999px;
  border: 2px solid #1f1f1f;
}

.toc-sidebar::-webkit-scrollbar-thumb:hover {
  background: #b2c1cf;
}

.toc-title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.toc-item {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 2px 0;
  cursor: pointer; /* 整行可点击跳转 */
}

/* 鼠标悬停高亮整行目录 */
.toc-item:hover {
  background-color: var(--wash);
  border-radius: 4px;
}

.toc-toggle {
  cursor: pointer;
  font-size: 9px;    /* 略大一点，更明显 */
  color: var(--quiet);
  user-select: none;
  width: 10px;
  text-align: center;
}

.toc-toggle-placeholder {
  visibility: hidden;
}

.toc-link {
  color: var(--blog-link-color);
  text-decoration: none;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.toc-link:hover {
  text-decoration: underline;
  color: var(--blog-link-hover-color);
}

/* 桌面端贴右逻辑由 JS 动态计算 left，CSS 仅保留回退定位 */

/* 文章卡片样式 */
.post-detail {
  padding: 20px;
  background-color: var(--base);
  color: var(--ink);
  border-radius: 8px;
  border: 1px solid var(--rule);
}

/* 正文基础样式 */
.post-content {
  /* 阅读偏好只调整正文行宽，文章卡片和目录保持对齐。 */
  max-width: var(--user-width, 760px);
  margin-inline: auto;
  line-height: 1.95;
  font-size: 16px;
}

/* KaTeX 块级公式过长时允许横向滚动 */
:deep(.post-content .katex-display) {
  overflow-x: auto;
  overflow-y: hidden;
}

/* 点击目录时防止标题被页头遮挡 */
:deep(.post-content h1),
:deep(.post-content h2),
:deep(.post-content h3),
:deep(.post-content h4),
:deep(.post-content h5),
:deep(.post-content h6) {
  scroll-margin-top: 90px; /* 视实际导航高度微调 */
}

/* 表格样式 */
:deep(.post-content table) {
  width: 100%;
  border-collapse: collapse;
  margin: 20px 0;
  background-color: var(--base);
  color: var(--ink);
}

:deep(.post-content th),
:deep(.post-content td) {
  border: 1px solid var(--rule);
  padding: 10px;
  text-align: left;
}

:deep(.post-content th) {
  background-color: var(--wash);
  font-weight: bold;
}

/* 代码块样式 */
:deep(.post-content pre) {
  background-color: #1e1e1e;
  padding: 14px 16px;
  overflow-x: auto;
}

:deep(.post-content code) {
  background-color: var(--wash);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'JetBrains Mono', 'Fira Code', Menlo, Consolas, 'Courier New',
    monospace;
  font-size: 13px;
}

/* 独立代码块容器（含标题 & 复制按钮） */
:deep(.code-block) {
  position: relative;
  margin: 18px 0;
  border-radius: 12px;
  border: 1px solid #ffffff8e;
  overflow: hidden;
  background: #20211f;
  color: #eee;
  box-shadow: none;
}

:deep(.code-block__header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  font-size: 12px;
  background: #30312f;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

:deep(.code-block__lang) {
  color: #e2e8f0;
  font-weight: 500;
  letter-spacing: 0.03em;
}

:deep(.code-block__body) {
  margin: 0;
  padding: 10px 14px 12px;
  background: transparent;
  font-size: 13px;
}

:deep(.code-block__body code) {
  background: transparent;
  font-family: 'JetBrains Mono', 'Fira Code', Menlo, Consolas, 'Courier New',
    monospace;
}

:deep(.code-block__copy) {
  border: none;
  outline: none;
  background: rgba(15, 23, 42, 0.7);
  color: #cbd5f5;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background 0.15s ease, transform 0.1s ease, box-shadow 0.15s ease,
    color 0.15s ease;
}

:deep(.code-block__copy:hover) {
  background: rgba(37, 99, 235, 0.9);
  color: #e5edff;
  transform: translateY(-0.5px);
  box-shadow: none;
}

:deep(.code-block__copy:active) {
  transform: translateY(0.5px) scale(0.98);
  box-shadow: none;
}

:deep(.code-block__copy--success) {
  background: rgba(22, 163, 74, 0.9);
  color: #e5ffe6;
}

/* 图片样式 */
:deep(.post-content img) {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 10px 0;
}

.post-meta,
.post-description {
  margin-bottom: 20px;
  font-size: 14px;
  color: var(--quiet);
}

.post-description p {
  font-style: italic;
  margin: 0;
}

/* 文章内嵌评论区域样式 */
.post-comments {
  margin-top: 40px;
}

.post-comments-title {
  font-size: 20px;
  margin-bottom: 12px;
}

.post-comment-card {
  background-color: var(--base);
  border-radius: 10px;
  padding: 16px;
  box-shadow: none;
  border: 1px solid rgba(255, 255, 255, 0.5);
}

#tcomment-post {
  color: var(--ink);
}

.float-buttons {
  position: fixed;
  right: clamp(8px, 2vw, 26px);
  bottom: 34px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 5px;
  border-radius: 26px;
  z-index: 1000;
}

.reader-guide {
  position: absolute;
  right: 64px;
  bottom: -2px;
  width: min(360px, calc(100vw - 140px));
  padding: 18px 44px 18px 18px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: var(--ink);
  color: var(--base);
  line-height: 1.45;
  box-shadow: none;
  animation: readerGuidePulse 1.8s ease-in-out infinite;
}

.reader-guide::after {
  content: '';
  position: absolute;
  top: 50%;
  right: -9px;
  width: 16px;
  height: 16px;
  background: var(--ink);
  border-right: 1px solid rgba(255, 255, 255, 0.35);
  border-top: 1px solid rgba(255, 255, 255, 0.35);
  transform: translateY(-50%) rotate(45deg);
}

.reader-guide__close {
  position: absolute;
  top: 8px;
  right: 10px;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.88);
  cursor: pointer;
  font-size: 22px;
  line-height: 1;
  padding: 0;
}

.reader-guide__close:hover {
  color: #fff;
}

.reader-guide__title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.reader-guide__desc {
  margin: 8px 0 0;
  font-size: 15px;
  color: rgba(255, 255, 255, 0.96);
}

@keyframes readerGuidePulse {
  0%,
  100% {
    transform: translateX(0);
    box-shadow: none;
  }
  50% {
    transform: translateX(-2px);
    box-shadow: none;
  }
}

.float-btn {
  width: 38px;
  height: 38px;
  padding: 0;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 14px;
  font-weight: 550;
  cursor: pointer;
}

.float-btn:not(.ai-toggle):is(:hover, :focus-visible, :active) {
  background: color-mix(in srgb, var(--ink) 9%, transparent);
}
.float-btn.ai-toggle {
  box-shadow: inset 0 1px 2px #fffa, inset 0 -1px 2px #0002, 0 2px 5px #0001;
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .float-btn {
    transition: transform .17s var(--motion-pop), background-color .12s;
    @media (hover: hover) and (pointer: fine) {
      &:hover { transform: translateY(-1px) scale(1.04); }
    }
    &:active { transform: scale(.92); transition-duration: .065s; }
  }
}
.toc-item, .reader-toc-item { transition: background-color .14s; }
@media (prefers-reduced-motion:no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .reader-overlay {
    transition: opacity .17s var(--motion-out);
    @starting-style { opacity: .4; }
  }
}

/* 手机适配：窄屏下改为上下布局 */
@media (max-width: 768px) {
  .post-container {
    flex-direction: column;
    margin-block: 24px 40px;
    padding-block: 10px;
  }

  .post-main {
    flex: 1 1 auto;
    width: 100%;
  }

  .post-detail {
    padding: 16px;
  }

  /* 底部工具栏随文章结束，避免竖排按钮压住每行末尾的文字。 */
  .float-buttons {
    position: sticky;
    right: auto;
    bottom: calc(8px + env(safe-area-inset-bottom));
    align-self: flex-end;
    flex-direction: row;
    border-radius: 30px;
    margin-bottom: env(safe-area-inset-bottom);
    z-index: 20;
  }

  .float-btn {
    width: 44px;
    height: 44px;
  }

  .reader-guide {
    right: 0;
    bottom: calc(100% + 12px);
    width: min(360px, 100vw - 2 * var(--page-gutter));
  }

  .reader-guide::after {
    top: auto;
    bottom: -9px;
    right: 12px;
    transform: rotate(135deg);
  }

  /* 手机端：目录默认隐藏，点击右下角“目”按钮后，从右侧悬浮展开，带动画 */
  .toc-sidebar {
    position: fixed;
    right: 16px;
    bottom: calc(70px + env(safe-area-inset-bottom));
    width: 70vw;
    max-width: 320px;
    max-height: 82vh;
    margin-top: 0;
    z-index: 1100;
    border: 1px solid #ffffff;
    opacity: 0;
    transform: translateY(10px);
    pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease;
  }

  .toc-sidebar-container {
    position: static;
    flex: 0 0 auto;
  }

  .toc-sidebar.toc-sidebar--mobile-open {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }

  .toc-sidebar .toc-list {
    max-height: 72vh;
    overflow-y: auto;
  }

  /* 覆盖 markdown 中图片的内联宽度，使其在手机上占满容器 */
  :deep(.post-content img) {
    width: 100% !important;
    max-width: 100%;
    height: auto;
  }
}

/* 桌面端隐藏“目录”悬浮球（仅移动端需要） */
@media (min-width: 769px) {
  .float-btn--toc {
    display: none;
  }
}

/* =========================
   阅读模式（全屏覆盖层）
   ========================= */
.reader-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: #f8fafc;
  color: #111827;
}

.reader-exit {
  position: fixed;
  top: 14px;
  right: 14px;
  z-index: 3001;
  border: 1px solid #e5e7eb;
  background: #ffffff;
  color: #111827;
  padding: 8px 12px;
  border-radius: 10px;
  cursor: pointer;
  box-shadow: none;
}

.reader-exit:hover {
  background: #f9fafb;
}

.reader-toc-mobile-toggle {
  display: none; /* 桌面端默认不显示 */
  position: fixed;
  top: 14px;
  left: 14px;
  z-index: 3001;
  border: 1px solid #e5e7eb;
  background: #ffffff;
  color: #111827;
  padding: 8px 12px;
  border-radius: 10px;
  cursor: pointer;
  box-shadow: none;
}

.reader-toc-mobile-toggle:hover {
  background: #f9fafb;
}

.reader-shell {
  height: 100vh;
  display: flex;
  gap: 24px;
  padding: 64px 24px 24px;
  box-sizing: border-box;
}

.reader-toc {
  width: min(280px, 30vw);
  flex: 0 0 auto;
  background: #ffffff; /* 移动端目录不透明白底 */
  border-right: 1px solid #e5e7eb;
  padding-right: 16px;
  overflow-y: auto;
  scrollbar-color: #6b7280 #e5e7eb; /* thumb track (Firefox) */
  scrollbar-width: thin; /* Firefox */
}

.reader-toc::-webkit-scrollbar {
  width: 10px;
}

.reader-toc::-webkit-scrollbar-track {
  background: #e5e7eb; /* 浅灰轨道 */
  border-radius: 999px;
}

.reader-toc::-webkit-scrollbar-thumb {
  background: #6b7280; /* 深灰滑块 */
  border-radius: 999px;
  border: 2px solid #e5e7eb; /* 让滑块更“细”且更柔和 */
}

.reader-toc::-webkit-scrollbar-thumb:hover {
  background: #4b5563;
}

.reader-toc-title {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 12px;
}

.reader-toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.reader-toc-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  cursor: pointer;
  user-select: none;
}

.reader-toc-item:hover {
  background: #f3f4f6;
}

.reader-toc-item--active {
  background: #e5e7eb; /* 灰色标记 */
}

.reader-toc-item--active:hover {
  background: #e5e7eb;
}

.reader-toc-toggle {
  width: 12px;
  text-align: center;
  font-size: 11px;
  color: #6b7280;
  flex: 0 0 auto;
}

.reader-toc-toggle-placeholder {
  visibility: hidden;
}

.reader-toc-link {
  color: #111827;
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.reader-main {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.reader-content-scroller {
  flex: 1 1 auto;
  overflow-y: auto;
  min-height: 0;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  scrollbar-color: #6b7280 #e5e7eb; /* thumb track (Firefox) */
  scrollbar-width: thin; /* Firefox */
}

.reader-content-scroller::-webkit-scrollbar {
  width: 10px;
}

.reader-content-scroller::-webkit-scrollbar-track {
  background: #e5e7eb; /* 浅灰轨道 */
  border-radius: 999px;
}

.reader-content-scroller::-webkit-scrollbar-thumb {
  background: #6b7280; /* 深灰滑块 */
  border-radius: 999px;
  border: 2px solid #e5e7eb;
}

.reader-content-scroller::-webkit-scrollbar-thumb:hover {
  background: #4b5563;
}

.reader-article {
  max-width: 920px;
  margin: 0 auto;
  padding-right: 10px;
}

.reader-title {
  font-size: 30px;
  line-height: 1.25;
  margin: 0 0 10px;
  font-weight: 800;
}

.reader-meta,
.reader-description {
  color: #6b7280;
  font-size: 14px;
  margin-bottom: 18px;
}

.reader-description p {
  margin: 0;
  font-style: italic;
  color: #4b5563;
}

.reader-hr {
  border: none;
  border-top: 1px solid #e5e7eb;
  margin: 18px 0;
}

/* Markdown 正文：白底黑字的“技术文档”风格 */
.reader-post-content {
  color: #111827;
  font-size: 16px;
  line-height: 1.85;
}

.reader-post-content :deep(.katex-display) {
  overflow-x: auto;
  overflow-y: hidden;
}

.reader-post-content :deep(p) {
  margin: 0 0 14px;
}

.reader-post-content :deep(hr) {
  border: none;
  border-top: 1px solid #e5e7eb;
  margin: 22px 0;
}

.reader-post-content :deep(h1),
.reader-post-content :deep(h2),
.reader-post-content :deep(h3),
.reader-post-content :deep(h4),
.reader-post-content :deep(h5),
.reader-post-content :deep(h6) {
  scroll-margin-top: 28px;
  line-height: 1.35;
  margin: 26px 0 12px;
  font-weight: 800;
}

.reader-post-content :deep(h1) {
  font-size: 26px;
}

.reader-post-content :deep(h2) {
  font-size: 22px;
}

.reader-post-content :deep(h3) {
  font-size: 18px;
}

.reader-post-content :deep(h4) {
  font-size: 16px;
}

.reader-post-content :deep(a) {
  color: var(--blog-link-color-on-light);
  text-decoration: none;
}

.reader-post-content :deep(a:hover) {
  color: var(--blog-link-hover-color-on-light);
  text-decoration: underline;
}

.reader-post-content :deep(img) {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 14px 0;
}

.reader-post-content :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 18px 0;
  background: #ffffff;
  color: #111827;
}

.reader-post-content :deep(th),
.reader-post-content :deep(td) {
  border: 1px solid #e5e7eb;
  padding: 10px;
  text-align: left;
  vertical-align: top;
}

.reader-post-content :deep(th) {
  background: #f9fafb;
  font-weight: 800;
}

.reader-post-content :deep(pre) {
  background: #f8fafc;
  padding: 14px 16px;
  border-radius: 10px;
  overflow-x: auto;
}

.reader-overlay :deep(.code-block) {
  margin: 18px 0;
  border-radius: 12px;
  border: 1px solid #e5e7eb;
  overflow: hidden;
  background: #f8fafc;
  box-shadow: none;
}

.reader-overlay :deep(.code-block__header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  font-size: 12px;
  background: #f1f5f9;
  border-bottom: 1px solid #e5e7eb;
}

.reader-overlay :deep(.code-block__lang) {
  color: #334155;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.reader-overlay :deep(.code-block__body) {
  margin: 0;
  padding: 10px 14px 12px;
  background: transparent;
  font-size: 13px;
  border-radius: 0;
}

.reader-overlay :deep(.code-block__body code) {
  font-family: 'JetBrains Mono', 'Fira Code', Menlo, Consolas, 'Courier New', monospace;
  font-size: 13px;
}

.reader-overlay :deep(.code-block__copy) {
  border: none;
  outline: none;
  background: #e5e7eb;
  color: #111827;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background 0.15s ease, transform 0.1s ease;
}

.reader-overlay :deep(.code-block__copy:hover) {
  background: #d1d5db;
}

.reader-overlay :deep(.code-block__copy:active) {
  transform: translateY(0.5px) scale(0.98);
}

.reader-overlay :deep(.code-block__copy--success) {
  background: #dcfce7;
  color: #166534;
}

.reader-overlay :deep(.hljs) {
  background: transparent !important;
  color: #111827 !important;
}

/* 行内 code：轻量灰底 */
.reader-overlay :deep(.reader-post-content code:not([class])) {
  background: #f1f5f9;
  padding: 2px 6px;
  border-radius: 6px;
  font-family: 'JetBrains Mono', 'Fira Code', Menlo, Consolas, 'Courier New', monospace;
  font-size: 0.95em;
}

@media (max-width: 768px) {
  /* 阅读模式：全屏优先 */
  .reader-shell {
    padding: 58px 0 0;
    gap: 0;
    flex-direction: column;
  }

  .reader-main {
    width: 100%;
  }

  .reader-content-scroller {
    padding: 0 12px 18px;
  }

  .reader-article {
    max-width: 100%;
    margin: 0;
    padding-right: 0;
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 14px;
    box-shadow: none;
    padding: 14px 14px 16px;
  }

  .reader-title {
    font-size: 21px;
    line-height: 1.35;
    margin-bottom: 8px;
  }

  .reader-meta,
  .reader-description {
    font-size: 13px;
    margin-bottom: 12px;
  }

  .reader-hr {
    margin: 12px 0 14px;
  }

  .reader-post-content {
    font-size: 15px;
    line-height: 1.8;
  }

  /* 手机目录：默认隐藏，可通过按钮展开/收起 */
  .reader-toc {
    position: fixed;
    top: 58px;
    left: 0;
    bottom: 0;
    width: 80vw;
    max-width: 300px;
    z-index: 3002;

    background: #ffffff;
    opacity: 1;
    padding: 12px 10px 12px 12px;
    padding-right: 10px;

    border-right: 1px solid #e5e7eb;
    border-radius: 0 14px 14px 0;
    box-shadow: none;

    transform: translateX(-110%);
    transition: transform 0.22s ease;
    pointer-events: none;
  }

  .reader-toc--mobile-open {
    transform: translateX(0);
    pointer-events: auto;
  }

  .reader-toc-backdrop {
    position: fixed;
    inset: 58px 0 0;
    z-index: 3001;
    background: rgba(15, 23, 42, 0.22);
    backdrop-filter: blur(1px);
  }

  .reader-toc-mobile-toggle {
    display: block;
    top: 10px;
    left: 10px;
    padding: 6px 11px;
    border-radius: 999px;
    font-size: 13px;
    border-color: #d1d5db;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: none;
  }

  .reader-exit {
    top: 10px;
    right: 10px;
    padding: 6px 11px;
    border-radius: 999px;
    font-size: 13px;
    border-color: #d1d5db;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: none;
  }
}

.post-detail > h1{font:700 clamp(28px,4vw,40px)/1.4 var(--serif);overflow-wrap:anywhere}
.post-detail,.toc-sidebar,.post-comment-card{border:1px solid var(--rule);border-radius:14px}
.post-detail{padding:clamp(16px,3vw,36px)}
.post-detail hr{border:0;border-top:1px solid var(--rule);margin:26px 0}
.post-content{overflow-wrap:anywhere}
.post-content :deep(img){max-width:100%;height:auto}
.post-content :deep(pre){color:#eee}
.post-content :deep(blockquote){border-left:3px solid var(--spot);margin:20px 0;padding:4px 20px;background:var(--wash)}
.reader-guide,.reader-guide__close,.reader-guide__desc{color:var(--base)}
.post-links { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:16px; }
.ask,.float-btn.ai-toggle { color:var(--spot-ink,#191918); background:var(--spot); font-size:14px; font-weight:600; }
.ask { padding:8px 14px; border:0; border-radius:9px; }
.with-assistant { gap:clamp(22px,3vw,44px); margin-top:24px; padding-top:0; }
.with-assistant .post-detail { padding:0; background:transparent; border:none; }
.with-assistant :deep(.mc .capture) { position:static; transform:none; }
.with-assistant .post-detail > h1 { font:650 clamp(24px,2.35vw,38px)/1.35 -apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif; margin:18px 0 12px; }
.with-assistant .post-meta { display:flex; gap:8px 18px; align-items:center; flex-wrap:wrap; }
.with-assistant .post-meta p { margin:0; }
.with-assistant .post-content :deep(.code-block) { border-color:var(--hair); }
.with-assistant .post-content :deep(h2) { font-size:clamp(20px,1.85vw,27px); line-height:1.45; margin:30px 0 14px; }
.with-assistant .post-content { counter-reset:part; }
.with-assistant .post-content :deep(h2::before) { counter-increment:part; content:counter(part,decimal-leading-zero) "  "; white-space:pre; }
.with-assistant .post-content :deep(img) { max-height:300px; object-fit:contain; }
:global(::highlight(assistant-selection)) { background:rgba(245,189,24,.32); }
.post-content :deep(.request-timing), .reader-post-content :deep(.request-timing) { display:none; }
.with-assistant .post-content :deep(.request-timing) {
  display:grid; gap:14px; padding:22px; margin:22px 0; background:var(--panel); border:1px solid var(--line);
  border-radius:15px; font:15px/1.6 -apple-system,BlinkMacSystemFont,sans-serif;
}
.with-assistant :deep(.request-timing div) { display:grid; grid-template-columns:18% 1fr 64px; gap:15px; align-items:center; color:var(--ink); }
.with-assistant :deep(.request-timing b) { position:relative; height:3px; background:var(--track); }
.with-assistant :deep(.request-timing i) { position:absolute; height:100%; background:currentColor; color:var(--note); }
.with-assistant :deep(.request-timing div:nth-child(even) i) { color:var(--mint); }
.with-assistant :deep(.request-timing i::before), .with-assistant :deep(.request-timing i::after) {
  content:''; width:11px; height:11px; border-radius:50%; background:currentColor; position:absolute; top:-4px; left:-5px;
}
.with-assistant :deep(.request-timing i::after) { left:auto; right:-5px; }
@media (901px <= width < 1024px) {
  .with-assistant.page-width, :global(.app-root:has(.with-assistant) .bar.page-width) { width:min(1320px,90%); }
}
</style>
