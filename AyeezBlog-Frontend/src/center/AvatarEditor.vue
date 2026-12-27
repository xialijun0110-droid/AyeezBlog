<script setup>
import { t } from '../i18n/index.js'
import { ref, shallowRef, watch, nextTick, onUnmounted } from 'vue'
import { member, center, useAction, applyMemberChange } from './member'
import { getDiscSource } from '../views/accountGalaxy'
import { motionEnabled } from '../utils/motion'
import Avatar from './Avatar.vue'

const props = defineProps({ kind: String })
const avatar = props.kind === 'avatar'
const source = shallowRef(null),
  canvas = ref(null),
  zoom = ref(1),
  x = ref(50),
  y = ref(50)
const { busy, error, run, status } = useAction()
const label = avatar ? '头像' : '封面'
// 仅在默认封面初次挂载和明暗主题改变时重新绘制。
let observer
const vCover = {
  mounted(el) {
    const ctx = el.getContext('2d')
    if (!ctx) return
    const root = document.documentElement
    const getDisc = getDiscSource(1024)
    let previous
    function render() {
      const dark = root.classList.contains('dark')
      if (previous === dark) return
      previous = dark
      getDisc(dark, motionEnabled(), disc => {
        if (!el.isConnected || previous !== dark) return
        ctx.clearRect(0, 0, el.width, el.height)
        ctx.save()
        ctx.translate(790, 194)
        ctx.rotate(-.28)
        ctx.scale(1, .35)
        ctx.drawImage(disc, -740, -740, 1480, 1480)
        ctx.restore()
      })
    }
    render()
    observer = new MutationObserver(render)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
  },
  unmounted() { observer?.disconnect() },
}
let revision = 0
function clear() {
  revision++
  source.value?.close()
  source.value = null
}
onUnmounted(clear)
async function select(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  clear()
  const current = revision
  await run(async () => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
      throw Error('请选择 8 MB 以内的 PNG、JPEG 或 WebP 图片')
    const image = await createImageBitmap(file)
    if (current !== revision) {
      image.close()
      return
    }
    zoom.value = 1
    x.value = y.value = 50
    source.value = image
    await nextTick()
    draw()
  })
}
function draw() {
  const img = source.value,
    c = canvas.value
  if (!c || !img) return
  const scale = Math.max(c.width / img.width, c.height / img.height) * zoom.value
  const w = img.width * scale,
    h = img.height * scale
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, ((c.width - w) * x.value) / 100, ((c.height - h) * y.value) / 100, w, h)
}
watch([zoom, x, y], draw)
function save(action) {
  if (action === 'delete' && !confirm(t('确定移除当前' + label + '？'))) return
  run(async () => {
    const url = 'media/' + props.kind
    let data
    if (action === 'upload') {
      const file = await new Promise((resolve) => canvas.value.toBlob(resolve, 'image/jpeg', 0.93))
      if (!file) throw Error('裁剪失败，请重试')
      const body = new FormData()
      body.append('file', file, 'crop.jpg')
      const r = await fetch('/api/auth/center/' + url, {
        method: 'POST',
        headers: { 'X-Ayeez-Admin-Request': '1' },
        body,
      })
      data = await r.json()
      if (!r.ok) throw Error(data.message || '上传失败')
    } else data = await center(url + '?action=' + action, {})
    applyMemberChange(data.id, { [props.kind]: data[props.kind] })
    clear()
  }, label + '已更新')
}
</script>
<template>
  <fieldset class="photo" :class="[kind, { cropping: source }]" :disabled="busy">
    <legend>{{ $t(label) }}</legend>
    <template v-if="source">
      <canvas
        ref="canvas"
        :width="avatar ? 384 : 1200"
        :height="avatar ? 384 : 400"
        :class="{ round: avatar }"
      ></canvas>
      <label>{{ $t('缩放') }}<input type="range" min="1" max="4" step=".02" v-model.number="zoom" /></label>
      <label>{{ $t('水平位置') }}<input type="range" v-model.number="x" /></label>
      <label>{{ $t('垂直位置') }}<input type="range" v-model.number="y" /></label>
      <div class="actions">
        <button type="button" class="primary" @click="save('upload')">{{ $t('保存' + label) }}</button
        ><button type="button" @click="clear">{{ $t('取消') }}</button>
      </div>
    </template>
    <template v-else>
      <template v-if="avatar">
        <Avatar :user="member" :size="82" />
        <div class="profile-name">
          <strong>{{ member.nickname || member.username }}</strong>
          <small>{{ $t('加入于') }} {{ String(member.joined || '—').slice(0, 10) }}</small>
        </div>
      </template>
      <img v-else-if="member.cover" :src="member.cover" :alt="$t('个人封面')" />
      <canvas v-else v-cover class="cover-placeholder" width="1200" height="400" aria-hidden="true" />
      <div class="actions">
        <input ref="picker" type="file" hidden accept="image/png,image/jpeg,image/webp" @change="select" />
        <button type="button" class="upload" @click="$refs.picker.click()">
          {{ $t((member[kind] ? '更换' : '上传') + label) }}
        </button>
        <button type="button" v-if="avatar && member.hasGithub" @click="save('github')">{{ $t('使用 GitHub') }}</button>
        <button type="button" v-if="member[kind]" @click="save('delete')">{{ $t('移除') }}</button>
      </div>
    </template>
    <small role="alert" v-if="error">{{ $t(error) }}</small><small v-if="status" role="status">{{ $t(status) }}</small>
  </fieldset>
</template>
<style scoped>
.photo canvas,
.photo img,
.cover-placeholder {
  display: grid;
  place-items: center;
  width: 100%;
  border-radius: 10px;
}
.photo .round {
  border-radius: 50%;
  width: min(100%, 180px);
}
.cover-placeholder {
  background:
    radial-gradient(ellipse at 60% 75%, color-mix(in srgb, transparent, #674523 var(--theme-dark)), transparent 52%),
    linear-gradient(120deg, color-mix(in srgb, transparent, #131313 var(--theme-dark)),
      color-mix(in srgb, transparent, #27221e var(--theme-dark))),
    linear-gradient(125deg, #f1e6d5, #fcf6ed 45%, #f4e4c9);
}
.photo:not(.cropping) legend {
  position: absolute;
  clip-path: inset(100%);
}
.photo.cover:not(.cropping) {
  position: relative;
}
.photo.cover:not(.cropping) > :is(canvas, img) {
  aspect-ratio: 5;
  object-fit: cover;
  border-radius: 16px 16px 0 0;
}
.photo.cover:not(.cropping) .actions {
  position: absolute;
  top: 12px;
  right: 12px;
  margin: 0;
}
.photo.cover:not(.cropping) button {
  color: white;
  background: #12121299;
  border: 1px solid #ffffff55;
  padding: 7px 12px;
  backdrop-filter: blur(10px);
}
.photo.avatar:not(.cropping) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 14px 20px 16px;
  position: relative;
}
.photo.avatar:not(.cropping) .portrait {
  margin-top: -42px;
  box-shadow: 0 0 0 4px var(--base);
}
.profile-name { flex: 1; min-width: 130px; }
.profile-name strong { font-size: 19px; }
.photo .actions { margin: 0; }
.workspace .photo.cropping { padding: 16px; }
.photo small[role] { flex-basis: 100%; }
.photo.cover small[role] { padding: 8px 16px 0; }
.photo .upload { display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
.photo .upload::before {
  content: '';
  width: 15px;
  height: 15px;
  background: currentColor;
  mask: url('@fortawesome/fontawesome-free/svgs/solid/camera.svg') center/contain no-repeat;
}
.photo .actions button { font-size: 14px; padding: 8px 12px; }
.photo.avatar .actions { margin-left: auto; }
.profile-name { overflow-wrap: anywhere; }
.profile-name strong { line-height: 1.35; }
:global(.profile-media:has(.cover.cropping)) .avatar:not(.cropping) .portrait { margin-top: 0; }
@container (max-width: 600px) {
  .photo.cover:not(.cropping) > :is(canvas, img) { aspect-ratio: 2.5; }
  .photo.avatar:not(.cropping) { padding-inline: 14px; gap: 12px; }
  .photo.cover:not(.cropping) .actions { top: 8px; right: 8px; }
  .photo.avatar .actions { flex-basis: 100%; }
  .photo.avatar .actions button { flex: 1 0 auto; }
  .photo.avatar .profile-name { min-width: 90px; }
  .photo .actions button { padding: 7px 9px; font-size: 13px; }
}
</style>
