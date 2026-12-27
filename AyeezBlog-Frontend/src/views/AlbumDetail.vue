<template>
  <div class="album-detail-page">
    <div class="album-detail-inner page-width">
      <PageBack fallback="/albums" :fallback-label="$t('返回相册')" />

      <p v-if="isLoading" role="status"><span class="motion-busy" aria-hidden="true"></span> {{ $t('正在加载照片…') }}</p>
      <p v-else-if="failed" role="alert">{{ $t('相册加载失败。') }}<button @click="loadAlbum">{{ $t('重试') }}</button></p>
      <div v-else-if="album" class="album-content">
        <h1 class="album-name">{{ album.id === 'covers' ? $t(album.title) : album.title }}</h1>
        <p class="album-intro">{{ album.id === 'covers' ? $t(album.description, album.photos.length + ' covers · Click a title to read the post') : album.description }}</p>

        <p v-if="!album.photos?.length">{{ $t('暂无照片') }}</p>
        <div v-else class="photo-grid">
          <figure v-for="(photo,index) in album.photos" :key="photo.id" ref="cards" class="photo-card">
            <button class="thumbnail" :aria-label="$t('预览 ') + (photo.caption || (index+1))" @click="openPreview(index)">
              <img
              :src="mediaCardUrl(photo.imageUrl)"
              :alt="photo.caption || $t('照片')"
              loading="lazy"
              data-magnetic-cursor
              decoding="async"
              />
            </button>
            <figcaption>
              <router-link v-if="photo.postId" :to="{name:'PostDetail',params:{id:photo.postId}}">{{ photo.caption }} ↗</router-link>
              <template v-else>{{ photo.caption }}</template>
            </figcaption>
          </figure>
        </div>
      </div>

      <div v-else class="empty-state">
        {{ $t('未找到该相册，可能已删除或链接无效。') }}
      </div>

      <dialog ref="viewer" data-lenis-prevent class="viewer" :aria-label="$t('照片预览')" @click.self="$refs.viewer.close()"
        @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
        <template v-if="currentPhoto">
          <img class="image-preview-img" :src="currentPhoto.imageUrl" :alt="currentPhoto.caption || $t('照片')" />
          <div class="viewer-controls">
            <button v-if="album.photos.length > 1" @click="step(-1)">{{ $t('上一张') }}</button>
            <span aria-live="polite">{{ previewIndex+1 }} / {{ album.photos.length }}</span>
            <button v-if="album.photos.length > 1" @click="step(1)">{{ $t('下一张') }}</button>
          </div>
          <button class="image-preview-close" :aria-label="$t('关闭预览')" @click="$refs.viewer.close()">×</button>
        </template>
      </dialog>
    </div>
  </div>
</template>

<script>
import { readPublications } from '@/usePublications';
import { coverAlbum, mediaCardUrl } from '@/utils/publications';
import { fetchAlbumById } from '@/api';
import PageBack from '@/components/PageBack.vue';

export default {
  name: 'AlbumDetail',
  components: { PageBack },
  data() {
    return {
      album: null,
      isLoading: true,
      failed: false,
      previewIndex: null
    };
  },
  computed: {
    currentPhoto() { return this.album?.photos?.[this.previewIndex]; }
  },
  mounted() {
    this.loadAlbum();
  },
  beforeUnmount() {
    this.gridObserver?.disconnect();
  },
  methods: {
    mediaCardUrl,
    async loadAlbum() {
      this.isLoading = true;
      this.failed = false;
      const id = this.$route.params.id;
      try {
        if (id === 'covers' && this.$site.showcase.sections.includes('gallery')) {
          this.album = coverAlbum(await readPublications());
        } else if (/^[1-9][0-9]*$/.test(id)) {
          this.album = (await fetchAlbumById(id))?.data;
        }
      } catch {
        this.failed = true;
      } finally {
        this.isLoading = false;
        this.$nextTick(this.observeCards);
      }
    },
    openPreview(index) {
      this.previewIndex = index;
      this.$nextTick(() => this.$refs.viewer.showModal());
    },
    step(direction) {
      const length = this.album.photos.length;
      this.previewIndex = (this.previewIndex + direction + length) % length;
    },
    observeCards() {
      this.gridObserver?.disconnect();
      if (!this.$refs.cards?.length) return;
      // 图片解码、标题换行和窗口变化都用浏览器批量测得的尺寸，不逐张强制布局。
      const rowGap = 12;
      const rowHeight = 8;
      this.gridObserver = new ResizeObserver(entries => {
        for (const { target, contentRect } of entries) {
          const span = Math.max(1, Math.ceil((contentRect.height + rowGap) / (rowHeight + rowGap)));
          const end = `span ${span}`;
          if (target.style.gridRowEnd !== end) target.style.gridRowEnd = end;
        }
      });
      for (const card of this.$refs.cards) this.gridObserver.observe(card);
    }
  }
};
</script>

<style scoped>
.album-detail-page {
  padding-block: 20px;
  width: 100%;
  box-sizing: border-box;
  color: var(--ink);
  display: flex;
  justify-content: center;
  min-height: calc(100vh - 68px);
}

.album-content {
  margin-top: 18px;
}

.album-name {
  margin: 0;
  font-size: 34px;
  color: var(--ink);
}

.album-intro {
  margin: 10px 0 20px;
  color: var(--quiet);
}

.photo-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: 8px;
  gap: 12px;
  align-items: start;
}

.photo-card {
  margin: 0;
  padding: 0;
  border-radius: 0;
  background: transparent;
  border: none;
  box-shadow: none;
}

.photo-card img {
  width: 100%;
  height: auto;
  object-fit: contain;
  border-radius: 0;
  border: 3px solid var(--rule);

  display: block;
  cursor: zoom-in;
  transform: scale(0.96);
  transform-origin: center top;
  transition: transform 0.2s ease;
}

.thumbnail:is(:hover, :focus-visible) img {
  transform: scale(0.99);
}

.photo-card figcaption {
  margin-top: 2px;
  font-size: 13px;
  color: var(--quiet);
}

.photo-card figcaption a {
  display: block;
  padding-block: 5px;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.empty-state {
  margin-top: 18px;
  color: var(--quiet);
}

.thumbnail { display:block; padding:0; width:100%; background:none; border:0; }
.viewer {
  margin:auto; max-width:none; max-height:none; width:100%; height:100%; padding:0; border:0;
  background:rgba(0,0,0,.86); color:#fff;
}
.viewer[open] { display:flex; align-items:center; justify-content:center; flex-direction:column; gap:12px; }
.viewer-controls { display:flex; gap:18px; align-items:center; font-size:14px; }
.viewer-controls button { border:1px solid #aaa; background:transparent; color:#fff; padding:10px 14px; border-radius:24px; cursor:pointer; }

.viewer-controls button:is(:hover, :focus-visible) { background: #ffffff20; border-color: #fff; }
.image-preview-img {
  max-width: 96vw;
  max-height: 75dvh;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 0;
}

.image-preview-close {
  position: fixed;
  top: 18px;
  right: 22px;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  background: rgba(0,0,0,.85);
  color: #fff;
  font-size: 28px;
  line-height: 1;
  cursor: pointer;
}

@media (max-width: 980px) {
  .photo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .album-detail-page {
    padding-block: 16px;
  }

  .album-name {
    font-size: 28px;
  }

  .photo-grid {
    grid-template-columns: 1fr;
  }

  .photo-card img {
    height: auto;
  }
}
</style>
