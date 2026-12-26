<template>
  <div class="about-anime-cards page-card">
    <div class="page-toolbar">
      <el-button native-type="button" @click="goTable">返回表格列表</el-button>
      <el-button native-type="button" type="primary" :disabled="busy" :loading="loading" @click="onRefreshClick">刷新数据</el-button>
      <el-button
        native-type="button"
        type="warning"
        :disabled="!sortDirty || busy"
        :loading="savingOrder"
        @click="saveOrder"
      >
        保存排序
      </el-button>
      <span class="toolbar-hint">拖动左侧手柄调整顺序，与前台 About 页网格一致；保存后写入数据库</span>
    </div>

    <div v-loading="loading" class="preview-canvas">
      <section class="section-card-inner" aria-label="追番卡片预览">
        <div class="anime-title-row">
          <h2 class="section-title">追番列表</h2>
          <span class="preview-badge">预览</span>
        </div>

        <el-empty v-if="!loading && !list.length" :description="loadFailed ? '加载失败，请刷新重试' : '暂无数据，请先在表格列表中添加'" />

        <draggable
          v-else
          v-model="list"
          item-key="id"
          tag="div"
          class="anime-grid"
          handle=".drag-handle"
          ghost-class="anime-card-ghost"
          chosen-class="anime-card-chosen"
          :animation="reducedMotion ? 0 : 200"
          :disabled="busy"
        >
          <template #item="{ element, index }">
            <div class="anime-card" :title="element.title || `番剧 ${index + 1}`">
              <button
                type="button"
                class="drag-handle"
                aria-label="拖动排序"
                @click.stop
              >
                ⋮⋮
              </button>
              <div class="anime-card-body">
                <img
                  :src="mediaCardUrl(element.imageUrl)"
                  :alt="element.title || `番剧 ${index + 1}`"
                  class="anime-card-img"
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                  @dragstart.prevent
                />
              </div>
            </div>
          </template>
        </draggable>
      </section>
    </div>
  </div>
</template>

<script>
import { onBeforeUnmount, ref } from 'vue'
import draggable from 'vuedraggable'
import { returnToParent } from '@/utils/navigation'
import { mediaCardUrl } from '@/utils/mediaCardUrl'
import { useAnimeOrder } from './animeOrder'

export default {
  name: 'AboutAnimeCards',
  components: { draggable },
  setup() {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const reducedMotion = ref(media.matches)
    const syncMotion = () => { reducedMotion.value = media.matches }
    media.addEventListener('change', syncMotion)
    onBeforeUnmount(() => media.removeEventListener('change', syncMotion))
    return { ...useAnimeOrder(), reducedMotion }
  },
  methods: {
    mediaCardUrl,
    goTable() {
      returnToParent(this.$router)
    }
  }
}
</script>

<style scoped>
.about-anime-cards {
  padding: 16px;
}

.toolbar-hint {
  margin-left: 12px;
  font-size: 13px;
  color: var(--quiet);
}

.preview-canvas {
  margin-top: 16px;
  min-height: 200px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(0, 0, 0, 0.78);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.15);
}

.section-card-inner {
  padding: 20px 18px;
}

.anime-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.section-title {
  margin: 0;
  font-family: 'Bebas Neue', 'Arial Narrow', Arial, sans-serif;
  font-size: 34px;
  letter-spacing: 0.09em;
  background-image: linear-gradient(to right, #abe6a8, #00b828);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.preview-badge {
  flex-shrink: 0;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(0, 184, 40, 0.45);
  color: rgba(122, 245, 143, 0.95);
  background: rgba(0, 184, 40, 0.12);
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
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(0, 0, 0, 0.35);
  overflow: hidden;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.18);
}

.drag-handle {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 3;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.65);
  color: rgba(255, 255, 255, 0.92);
  font-size: 14px;
  line-height: 1;
  cursor: grab;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.anime-card-body {
  display: block;
}

.anime-card-img {
  width: 100%;
  aspect-ratio: 125 / 176;
  height: auto;
  object-fit: cover;
  display: block;
  filter: grayscale(25%);
  vertical-align: middle;
  pointer-events: none;
}

/* 外层位移交给拖拽排序，悬停只在卡片内部反馈。 */
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .anime-card { transition: border-color .15s ease, box-shadow .15s ease; }
  .anime-card-img { transition: filter .2s ease, transform .2s ease; }
  .anime-card:not(.anime-card-chosen):hover {
    border-color: rgba(0, 184, 40, 0.75);
    box-shadow: 0 16px 36px rgba(0, 184, 40, 0.12);
  }
  .anime-card:not(.anime-card-chosen):hover .anime-card-img {
    filter: grayscale(0%);
    transform: scale(1.02);
  }
}

:deep(.anime-card-ghost) {
  opacity: 0.45;
  outline: 2px dashed rgba(0, 184, 40, 0.85);
  outline-offset: -2px;
}

:deep(.anime-card-chosen) {
  border-color: rgba(0, 184, 40, 0.9);
  box-shadow: 0 12px 32px rgba(0, 184, 40, 0.2);
}
</style>
