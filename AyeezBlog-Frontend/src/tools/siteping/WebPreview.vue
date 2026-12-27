<script setup>
import { ref, watch } from 'vue'
import PingIcon from './PingIcon.vue'
import { useTabCapture } from './tabCapture'

const props = defineProps({ url: { type: String, required: true } })
const emit = defineEmits(['capture', 'back'])
const { canCapture, capturing, capture, cancel } = useTabCapture()
const mobile = ref(typeof window !== 'undefined' && window.innerWidth <= 690)
const version = ref(0)
const error = ref('')

function refresh() {
  cancel()
  error.value = ''
  version.value++
}
watch(() => props.url, refresh)

async function takeShot() {
  error.value = ''
  try {
    const file = await capture()
    if (file) emit('capture', file)
  } catch (e) {
    error.value = e.message
  }
}
function choose(input) {
  const file = input.files[0]
  input.value = ''
  if (!file) return
  error.value = ''
  emit('capture', file)
}
</script>

<template>
  <section id="sp-web-preview" :aria-label="$t('网站预览')">
    <div class="web-toolbar">
      <button type="button" class="quiet" @click="emit('back')"><PingIcon name="back" />{{ $t('返回') }}</button>
      <div class="web-address grow">
        <PingIcon name="globe" />
        <span class="grow" :title="url" dir="ltr">{{ url }}</span>
        <button id="sp-web-refresh" type="button" class="quiet" :aria-label="$t('刷新预览')" :title="$t('刷新预览')" @click="refresh">
          <svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M20 5v6h-6M20 11a8.2 8.2 0 1 0-1 5" /></svg>
        </button>
      </div>
      <div class="group" role="group" :aria-label="$t('预览宽度')" :style="{ '--shift': mobile ? '100%' : '0%' }">
        <button type="button" :aria-pressed="!mobile" @click="mobile = false"><PingIcon name="pc" />{{ $t('桌面') }}</button>
        <button type="button" :aria-pressed="mobile" @click="mobile = true"><PingIcon name="phone" />{{ $t('手机') }}</button>
      </div>
      <a id="sp-web-open" class="plain" :href="url" target="_blank" rel="noopener noreferrer">{{ $t('新标签页打开') }}<PingIcon name="out" /></a>
    </div>
    <div class="web-actions">
      <p class="grow muted">
        <strong>{{ $t('看不到网页？部分网站限制嵌入。') }}</strong>
        <template v-if="canCapture">{{ $t('在新标签页打开，回到这里点「截取标签页」，选择目标网页。只截一帧，随后即可标注。') }}</template>
        <template v-else>{{ $t('在新标签页打开后，用系统截屏，再回来选择截图进行标注。') }}</template>
      </p>
      <div class="web-buttons">
        <label class="uploader" :class="canCapture ? 'plain' : 'solid'">
          <PingIcon name="image" />{{ $t('选择截图') }}
          <input id="sp-web-file" type="file" accept="image/png,image/jpeg,image/webp" :aria-label="$t('选择截图')"
            :disabled="capturing" @change="choose($event.target)">
        </label>
        <button v-if="canCapture" id="sp-web-capture" type="button" class="primary" :disabled="capturing" @click="takeShot">
          <PingIcon name="box" />{{ capturing ? $t('正在截取…') : $t('截取标签页') }}
        </button>
      </div>
    </div>
    <p v-if="error" role="alert" class="warning">{{ $t(error) }}</p>
    <div class="web-stage" data-lenis-prevent>
      <!-- 跨域被拒也会触发 load，始终提供外部打开与手动导入入口。 -->
      <iframe id="sp-web-frame" :key="version" :title="$t('目标网站预览')" :class="{ mobile }"
        sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" credentialless
        allow="camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; clipboard-read 'none'; clipboard-write 'none'; fullscreen 'none'; payment 'none'; usb 'none'; autoplay 'none'"
        :src="url" />
    </div>
  </section>
</template>

<style scoped>
#sp-web-preview { display: grid; grid-template-columns: minmax(0,1fr); gap: 12px; padding: var(--pad); background: var(--ground); }
.web-toolbar, .web-actions, .web-address, .web-buttons, #sp-web-open { display: flex; align-items: center; gap: 8px; }
.web-toolbar, .web-actions, .web-buttons { flex-wrap: wrap; }
.web-address { padding-left: 10px; background: var(--paper); border: 1px solid var(--line); border-radius: 7px; font-size: 13px; color: var(--soft); }
.web-address span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; user-select: all; }
#sp-web-open { text-decoration: none; color: var(--ink); white-space: nowrap; }
#sp-web-preview .web-actions p { flex-basis: 310px; line-height: 1.65; }
.web-actions strong { font-weight: 550; color: var(--ink); }
.web-actions:lang(en) strong { display: block; }
#sp-web-file { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: inherit; }
.web-stage { min-width: 0; overflow: auto; border-radius: 8px; }
#sp-web-frame { display: block; width: 100%; min-width: 980px; max-width: none; height: clamp(340px,65dvh,820px); margin-inline: auto; background: white; border: 1px solid var(--line); border-radius: 8px; }
#sp-web-frame.mobile { min-width: 0; max-width: 390px; border-radius: 15px; }
@container sp (max-width:690px) {
  #sp-web-preview { padding: 12px; }
  .web-toolbar { justify-content: space-between; }
  #sp-web-preview .web-address { flex-basis: calc(100% - 96px); }
  .web-buttons { width: 100%; }
  .web-buttons > * { flex: 1; }
}
@container sp (max-width:340px) {
  #sp-web-preview .group .ico { display: none; }
  #sp-web-preview:lang(en) :is(.group, #sp-web-open) { width: 100%; justify-content: center; }
  #sp-web-preview:lang(en) .web-buttons > * { flex: 1 1 130px; }
}
@media (pointer:coarse) {
  #sp-web-preview :is(.quiet,.plain,.primary,.solid) { min-height: 44px; }
}
</style>
