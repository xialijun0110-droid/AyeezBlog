<template>
  <div class="albums-page">
    <div class="albums-inner">
      <div class="albums-header">
        <div class="albums-tagline section-label">ALBUMS</div>
        <h1 class="albums-title">{{ $route.meta.title }}</h1>
      </div>
      <p class="albums-subtitle">
        打开相册浏览大图。<template v-if="withGallery">点击文章封面的标题可阅读原文。</template>
      </p>

      <div class="albums-grid">
        <router-link
          v-for="album in albums"
          :key="album.id"
          :to="{ name: 'AlbumDetail', params: { id: album.id } }"
          class="album-card"
        >
          <div class="album-stack">
            <img loading="lazy" decoding="async" class="stack-photo stack-photo--one" :src="getCover(album, 0)" :alt="album.title" />
            <img loading="lazy" decoding="async" class="stack-photo stack-photo--two" :src="getCover(album, 1)" :alt="album.title" />
            <img loading="lazy" decoding="async" class="stack-photo stack-photo--three" :src="getCover(album, 2)" :alt="album.title" />
          </div>
          <h3 class="album-title">{{ album.title }}</h3>
          <p class="album-desc">{{ album.description }}</p>
        </router-link>
      </div>
      <p v-if="isLoading" role="status">正在加载相册…</p>
      <p v-else-if="error" role="alert">{{ error }}加载失败。<button @click="loadAlbums">重试</button></p>
      <p v-else-if="!albums.length" class="empty-tip">暂无相册内容</p>
    </div>
  </div>
</template>

<script>
import { sectionEnabled } from '../studio';
import { readPublications } from '@/usePublications';
import { coverAlbum } from '@/utils/publications';
import { fetchAlbums } from '@/api';

export default {
  name: 'Albums',
  data() {
    return {
      withGallery: sectionEnabled('gallery'),
      albums: [],
      error: '',
      isLoading: false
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
      this.albums = Array.isArray(list) ? [...list] : [];
      if (!Array.isArray(list)) failed.push('相册');
      if (posts.status === 'fulfilled') {
        const covers = coverAlbum(posts.value);
        if (covers.photos.length) this.albums.push(covers);
      } else {
        failed.push('文章封面');
      }
      this.error = failed.join('、');
      this.isLoading = false;
    },
    getCover(album, index) {
      const covers = album && Array.isArray(album.coverImages) ? album.coverImages : [];
      if (covers[index]) return covers[index];
      if (covers.length > 0) return covers[covers.length - 1];
      return '';
    },
    goToAlbum(id) {
      this.$router.push({ name: 'AlbumDetail', params: { id } });
    }
  }
};
</script>

<style scoped>
.albums-page {
  padding: 20px;
  width: 100%;
  box-sizing: border-box;
  color: var(--ink);
  display: flex;
  justify-content: center;
  min-height: calc(100vh - 68px);
}

.albums-inner {
  width: 100%;
  max-width: 1100px;
}

.albums-header {
  font-family: var(--mono);
  margin-bottom: 8px;
}

.albums-tagline {
  font-size: 12px;
  letter-spacing: 2px;
  color: var(--quiet);
}

.albums-title {
  font-size: 46px;
  letter-spacing: 6px;
  font-family: var(--serif);
  font-weight: 700;
  color: var(--ink);
}

.albums-subtitle {
  margin: 6px 0 24px;
  color: var(--quiet);
}

.albums-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 22px;
}

.album-card {
  display: block;
  text-decoration: none;
  color: inherit;
  background: transparent;
  border-radius: 12px;
  border: none;
  box-shadow: none;
  padding: 16px 16px 14px;
  cursor: pointer;
  transition: none;
  outline: none;
}

.album-card:hover,
.album-card:focus-visible {
  transform: none;
  border-color: transparent;
  box-shadow: none;
}

.album-stack {
  position: relative;
  height: 200px;
  margin-bottom: 14px;
}

.stack-photo {
  position: absolute;
  width: 78%;
  height: 165px;
  object-fit: cover;
  border-radius: 10px;
  border: 4px solid var(--rule);
  box-shadow: none;
  transition: transform 0.2s ease;
}

.stack-photo--one {
  left: 0;
  bottom: 0;
  transform: rotate(-4deg);
  z-index: 1;
}

.stack-photo--two {
  left: 11%;
  bottom: 6px;
  transform: rotate(2deg);
  z-index: 2;
}

.stack-photo--three {
  right: 0;
  bottom: 0;
  transform: rotate(5deg);
  z-index: 3;
}

.album-card:hover .stack-photo--one {
  transform: rotate(-6deg) translateY(-4px);
}

.album-card:hover .stack-photo--two {
  transform: rotate(3deg) translateY(-5px);
}

.album-card:hover .stack-photo--three {
  transform: rotate(7deg) translateY(-4px);
}

.album-title {
  font-size: 20px;
  margin: 0;
}

.album-desc {
  font-size: 13px;
  line-height: 1.5;
  color: var(--quiet);
  margin: 8px 0 0;
}

.empty-tip {
  color: var(--quiet);
  margin-top: 12px;
}

@media (max-width: 980px) {
  .albums-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .albums-page {
    padding: 16px;
  }

  .albums-title {
    font-size: 38px;
    letter-spacing: 4px;
  }

  .albums-grid {
    grid-template-columns: 1fr;
  }

  .album-stack {
    height: 190px;
  }
}
</style>
