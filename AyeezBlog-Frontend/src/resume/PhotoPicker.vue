<script setup>
import { nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import Modal from './Modal.vue'
import Icon from '@/components/ReadingIcon.vue'

const props=defineProps({photo:String,round:Boolean})
const emit=defineEmits(['apply'])
const input=ref(),canvas=ref(),source=shallowRef(null)
const visible=ref(false),loading=ref(false),error=ref('')
const zoom=ref(1),x=ref(50),y=ref(50)
let request=0,drag

function open(){
  if(props.photo) visible.value=true
  else input.value.click()
}
defineExpose({open})

function close(){
  request++
  drag=null
  visible.value=loading.value=false
  error.value=''
  source.value?.close()
  source.value=null
}
onBeforeUnmount(close)

async function select(event){
  const file=event.target.files?.[0]
  event.target.value=''
  if(!file) return
  const current=++request
  visible.value=loading.value=true
  error.value=''
  try {
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){
      error.value='请选择 8 MB 以内的 JPG、PNG 或 WebP 图片'
      return
    }
    const image=await createImageBitmap(file)
    if(current!==request){image.close();return}
    source.value?.close()
    source.value=image
    reset()
    await nextTick()
    draw()
  }catch{
    if(current===request) error.value='图片无法读取，请重新选择'
  }finally{
    if(current===request) loading.value=false
  }
}

function reset(){
  x.value=y.value=50
  zoom.value=1
}

// 预览和保存使用同一个裁剪画布。圆形模板只改变显示蒙版，切换模板时仍保留完整矩形。
function bounds(){
  const image=source.value,c=canvas.value
  const scale=Math.max(c.width/image.width,c.height/image.height)*zoom.value
  return {width:image.width*scale,height:image.height*scale}
}
function canPan(axis){
  return canvas.value && bounds()[axis]-canvas.value[axis]>0.01
}
function draw(){
  const c=canvas.value
  if(!source.value||!c) return
  const {width,height}=bounds()
  const ctx=c.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(source.value,(c.width-width)*x.value/100,(c.height-height)*y.value/100,width,height)
}
watch([zoom,x,y],draw)

function start(e){
  if(!e.isPrimary||e.button!==0) return
  const c=canvas.value
  c.setPointerCapture(e.pointerId)
  const {width,height}=bounds()
  drag={id:e.pointerId,x:x.value,y:y.value,left:e.clientX,top:e.clientY,
    extraX:(width-c.width)*c.clientWidth/c.width,extraY:(height-c.height)*c.clientHeight/c.height}
}
function move(e){
  if(drag?.id!==e.pointerId) return
  const clamp=n=>Math.min(100,Math.max(0,n))
  if(drag.extraX>0.01) x.value=clamp(drag.x-(e.clientX-drag.left)*100/drag.extraX)
  if(drag.extraY>0.01) y.value=clamp(drag.y-(e.clientY-drag.top)*100/drag.extraY)
}
function apply(value){
  emit('apply',value)
  close()
}
function confirmCrop(){
  draw()
  // 原文件留在浏览器中，简历只保存处理后的 JPEG，遵循现有接口的长度限制。
  const data=canvas.value.toDataURL('image/jpeg',.9)
  if(!data.startsWith('data:image/jpeg;base64,')||data.length>180000){
    error.value='无法生成头像，请换一张图片再试'
    return
  }
  apply(data)
}
</script>

<template>
  <input ref="input" type="file" hidden accept="image/jpeg,image/png,image/webp" @change="select"/>
  <Modal v-if="visible" :title="source?$t('调整头像'):$t('简历头像')" @close="close">
    <p v-if="loading" role="status" class="cv-actions"><span class="motion-busy" aria-hidden="true"></span>{{$t('正在读取图片…')}}</p>
    <div v-if="source || photo" class="photo-frame" :class="{round}">
      <canvas v-if="source" ref="canvas" width="252" height="330" :aria-label="$t('拖动图片调整头像位置')"
        @pointerdown="start" @pointermove="move" @lostpointercapture="drag=null"/>
      <img v-else :src="photo" :alt="$t('当前简历头像')"/>
    </div>
    <div v-if="source" class="adjust">
      <label>{{$t('缩放')}}<input type="range" min="1" max="4" step=".01" v-model.number="zoom" :aria-valuetext="Math.round(zoom*100)+'%'"/>
        <span class="zoom" aria-hidden="true">{{Math.round(zoom*100)}}%</span>
      </label>
      <label>{{$t('水平')}}<input type="range" min="0" max="100" :disabled="!canPan('width')" v-model.number="x"/></label>
      <label>{{$t('垂直')}}<input type="range" min="0" max="100" :disabled="!canPan('height')" v-model.number="y"/></label>
      <div class="cv-between"><span>{{$t('放大后可拖动图片调整位置')}}</span><button @click="reset">{{$t('重置')}}</button></div>
    </div>
    <p v-else>{{$t('头像仅用于当前简历，不会更改账号头像。')}}</p>
    <p v-if="error" class="cv-error" role="alert">{{$t(error)}}</p>
    <div class="cv-actions">
      <button v-if="photo && !source" class="remove" :disabled="loading" @click="apply('')"><Icon name="trash"/>{{$t('移除头像')}}</button>
      <button class="cv-btn" :class="{hot:!source}" :disabled="loading" @click="input.click()">{{source?$t('重新选择'):photo?$t('更换头像'):$t('选择图片')}}</button>
      <button v-if="source" class="cv-btn hot" :disabled="loading" @click="confirmCrop">{{$t('使用头像')}}</button>
    </div>
  </Modal>
</template>

<style scoped>
.photo-frame {width:min(190px,100%,29dvh);margin:auto;aspect-ratio:252/330;position:relative;overflow:hidden;border-radius:6px;background:#fff}
.photo-frame :is(canvas,img) {display:block;width:100%;height:100%;object-fit:cover}
.photo-frame canvas {touch-action:none;cursor:grab}
.photo-frame canvas:active {cursor:grabbing}
.photo-frame.round:after {content:'';position:absolute;left:0;top:50%;transform:translateY(-50%);width:100%;aspect-ratio:1;border-radius:50%;box-shadow:0 0 0 200px #111b;outline:1px solid white;pointer-events:none}
.adjust {display:grid;gap:8px;font-size:14px}
.adjust label {display:flex;align-items:center;gap:16px}
.adjust input {min-width:0;flex:1;height:26px;margin:0}
.adjust span {font-size:13px;color:var(--quiet)}
.adjust .zoom {min-width:4ch;text-align:right;font-variant-numeric:tabular-nums}
.adjust button {color:var(--active)}
.cv-actions .remove {margin-right:auto;color:var(--danger);font-size:14px}
</style>
