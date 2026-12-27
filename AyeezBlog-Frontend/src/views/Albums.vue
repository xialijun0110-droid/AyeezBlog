<template>
  <section class="albums-page" :aria-label="$t('摄影相册')">
    <div v-if="albums.length" class="albums-grid">
      <router-link
        v-for="album in albums"
        :key="album.id"
        :to="{ name: 'AlbumDetail', params: { id: album.id } }"
        class="album-card project-glass glass-poster"
        data-no-trail
        v-on="posterEvents"
        @pointerenter="$event.pointerType === 'mouse' && (hovered = album.id)"
        @pointerleave="hovered = null"
        @focus="$event.target.matches(':focus-visible') && (focused = album.id)"
        @blur="focused = null"
      >
        <div class="album-stack">
          <div v-for="(src, index) in album.previews" :key="src" class="stack-photo art">
            <!-- 第二张缩略图加载成功后才允许切换，不拦截原来的相册链接。 -->
            <PixelTransition v-if="!index && album.previews.length > 1" :key="album.previews[1]"
              :active="album.ready.has(album.previews[1]) && (hovered === album.id || focused === album.id)"
              v-slot="{ second }">
              <img :src="second ? album.previews[1] : src" alt="" loading="lazy" decoding="async"
                @load="album.ready.add($event.target.getAttribute('src'))"
                @error="removePreview(album, $event.target.getAttribute('src'))" />
            </PixelTransition>
            <img v-else :src="src" alt="" loading="lazy" decoding="async" @load="album.ready.add(src)"
              @error="removePreview(album, src)" />
          </div>
          <span v-if="!album.previews.length" class="album-placeholder">
            <Icon name="stack" />{{ album.previewFailed ? $t('封面加载失败') : $t('暂无封面') }}
          </span>
        </div>
        <div class="album-caption">
          <h2 class="album-title">{{ album.id === 'covers' ? $t(album.title) : album.title }}</h2>
          <span v-if="album.photoCount != null" class="album-count">{{ album.photoCount }} {{ $t('张', album.photoCount === 1 ? 'photo' : 'photos') }}</span>
          <span class="glass-arrow" aria-hidden="true"><Icon name="right" /></span>
        </div>
        <p v-if="album.description" class="album-desc">{{ album.id === 'covers' ? $t(album.description, album.photos.length + ' covers · Click a title to read the post') : album.description }}</p>
      </router-link>
    </div>
    <p v-if="isLoading" class="state motion-loading" role="status">
      <span class="motion-busy" aria-hidden="true"></span> {{ $t('正在加载相册…') }}
    </p>
    <p v-else-if="error" class="state" role="alert">{{ error.split('、').map(item => $t(item)).join($t('、', ' and ')) }}{{ $t('加载失败。') }}<button type="button" @click="loadAlbums">{{ $t('重试') }}</button></p>
    <p v-else-if="!albums.length" class="state" role="status">{{ $t('暂无相册内容') }}</p>
  </section>
</template>

<script>
import { sectionEnabled } from '../studio';
import { readPublications } from '@/usePublications';
import { coverAlbum, mediaCardUrl } from '@/utils/publications';
import { fetchAlbums } from '@/api';
import Icon from '@/components/ReadingIcon.vue';
import PixelTransition from '@/components/PixelTransition.vue';
import { usePosterMotion } from '@/usePosterMotion';
import '@/assets/css/project-glass.css';

export default {
  name: 'Albums',
  components: { Icon, PixelTransition },
  setup() {
    return { posterEvents: usePosterMotion() };
  },
  data() {
    return {
      withGallery: sectionEnabled('gallery'),
      albums: [],
      hovered: null,
      focused: null,
      error: '',
      isLoading: true
    };
  },
  async mounted() {
    await this.loadAlbums();
  },
  methods: {
    async loadAlbums() {
      this.isLoading = true;
      const [albums, posts] = await Promise.allSettled([fetchAlbums(), this.withGallery ? readPublications() : []]);
      const list = albums.value?.data;
      const failed = [];
      const rows = Array.isArray(list) ? [...list] : [];
      if (!Array.isArray(list)) failed.push('相册');
      if (posts.status === 'fulfilled') {
        const covers = coverAlbum(posts.value);
        if (covers.photos.length) rows.push(covers);
      } else {
        failed.push('文章封面');
      }
      // 补位或部分重试时，Vue 会复用同一张缩略图，不会再次触发 load。
      const previous = new Map(this.albums.map(album => [album.id, album.ready]));
      this.albums = rows.map(album => {
        const covers = Array.isArray(album.coverImages) ? album.coverImages : [];
        const urls = covers.filter(src => typeof src === 'string' && src.trim()).map(src => mediaCardUrl(src.trim()));
        const previews = [...new Set(urls)].slice(0, 3);
        const ready = new Set(previews.filter(src => previous.get(album.id)?.has(src)));
        return { ...album, previews, ready };
      });
      this.error = failed.join('、');
      this.isLoading = false;
    },
    removePreview(album, src) {
      // 仅移除当前卡片里失效的缩略图，下一张自动补到封面位置。
      album.previewFailed = true;
      album.ready.delete(src);
      album.previews = album.previews.filter(url => url !== src);
    }
  }
};
</script>

<style scoped>
.albums-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(24px, 3vw, 40px) clamp(16px, 2vw, 28px);
}

.album-card {
  padding: 6px 6px 18px;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.album-stack {
  position: relative;
  aspect-ratio: 8 / 5;
  margin-bottom: 14px;
  isolation: isolate;
}

.stack-photo, .album-placeholder {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 19px;
  background: var(--wash);
}

.stack-photo img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  object-fit: cover;
}

.stack-photo:not(:only-child) {
  inset: auto 4% 0;
  width: 92%;
  height: 90%;
  border: 3px solid var(--base);
  box-shadow: 0 2px 8px rgb(0 0 0 / .1);
}

.stack-photo:first-child { z-index: 2; }
.stack-photo:nth-child(2) { z-index: 1; transform: translate(-2%, -5%) rotate(-3deg); }
.stack-photo:nth-child(3) { transform: translate(2%, -5%) rotate(3deg); }

.album-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--quiet);
  font-size: 14px;
}
.album-placeholder svg { font-size: 24px; }

@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion="off"], [data-motion="reduced"]) .album-card {
    & .stack-photo { transition: transform .26s var(--motion-pop); }
    &:is(:hover, :focus-visible) .stack-photo:first-child { transform: translateY(-3px); }
    &:is(:hover, :focus-visible) .stack-photo:nth-child(2) { transform: translate(-3%, -7%) rotate(-5deg); }
    &:is(:hover, :focus-visible) .stack-photo:nth-child(3) { transform: translate(3%, -7%) rotate(5deg); }
    &:active .stack-photo:first-child { transform: scale(.98); transition-duration: .09s; }
  }
}

.album-caption, .album-desc { padding-inline: 12px; }
.album-caption {
  display: flex;
  align-items: center;
  gap: 6px;
}
.glass-arrow { flex: none; }
.album-title {
  flex: 1;
  font-size: 18px;
  line-height: 1.4;
  margin: 0;
}
.album-count, .album-desc {
  color: var(--quiet);
  font-size: 14px;
}
.album-desc { margin: 4px 0 0; }

.state {
  margin: 0;
  padding: clamp(56px, 9vw, 110px) 0;
  text-align: center;
  color: var(--quiet);
}
.state button {
  background: none;
  border: 0;
  min-height: 44px;
  min-width: 44px;
  color: var(--note);
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 980px) {
  .albums-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 600px) {
  .albums-grid { grid-template-columns: 1fr; }
}
</style>
