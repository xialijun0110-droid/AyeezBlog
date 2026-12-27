<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Paper from './Paper.vue'
import { width } from './paper'

defineProps({doc:Object,samplePhoto:String,source:Boolean})
const emit=defineEmits(['pages'])
const reader=ref(null)
const fit=ref(0),zoom=ref(0)
const scale=computed(()=>zoom.value || fit.value)
const minZoom=25,maxZoom=175
let observer
onMounted(()=>{
  // 只测量阅读区域的可用宽度，手动放大纸张不改变适宽比例。
  observer=new ResizeObserver(([{contentRect}])=>{
    if(contentRect.width>0) fit.value=Math.min(maxZoom,Math.floor(contentRect.width/width*100))
  })
  observer.observe(reader.value)
})
onBeforeUnmount(()=>observer?.disconnect())
function adjust(step){
  zoom.value=Math.max(minZoom,Math.min(maxZoom,scale.value+step))
}
</script>

<template>
  <section ref="reader" class="reader" :aria-label="source?$t('Markdown 源码'):$t('简历预览')">
    <pre v-if="source">{{doc.body}}</pre>
    <template v-else>
      <div class="reader-scroll" :tabindex="scale>fit ? 0 : undefined">
        <div class="reader-canvas" :style="{'--sheet-width':width*scale/100+'px'}">
          <Paper :doc="doc" :sample-photo="samplePhoto" :zoom="scale"
            @pages="emit('pages',$event)" @error="emit('pages',0)"/>
        </div>
      </div>
      <Teleport defer to="#template-zoom">
        <div class="reader-tools" role="group" :aria-label="$t('预览缩放')">
          <button class="cv-icon" :aria-label="$t('缩小')" :disabled="scale<=minZoom" @click="adjust(-10)">−</button>
          <button class="reader-percent" :title="$t('恢复到 100%')" :aria-label="$t('恢复到 100%，当前缩放 ')+scale+'%'" @click="zoom=100">{{scale}}%</button>
          <button class="cv-icon" :aria-label="$t('放大')" :disabled="scale>=maxZoom" @click="adjust(10)">+</button>
          <button class="reader-fit" :aria-pressed="!zoom" @click="zoom=0">{{$t('适应宽度')}}</button>
        </div>
      </Teleport>
    </template>
  </section>
</template>

<style scoped>
.reader {
  --pad:clamp(14px,2.25vw,32px);
  min-width:0;padding:0 var(--pad) 16px;border-radius:12px;
  background:color-mix(in srgb,var(--track) 60%,var(--panel));
}
.reader-scroll {margin-inline:calc(-1 * var(--pad));overflow-x:auto;overscroll-behavior-x:contain}
/* 隔离缩放前的 A4 盒子，只有放大后的可见纸张超宽时才出现横向滚动。 */
.reader-canvas {
  display:flow-root;overflow:clip;min-width:100%;width:calc(var(--sheet-width) + 2 * var(--pad));
  padding:var(--pad) var(--pad) 0;
}
.reader pre {
  margin:0;padding-top:var(--pad);white-space:pre-wrap;overflow-wrap:anywhere;
  font:14px/1.85 var(--mono);tab-size:4;
}
.reader-tools {
  display:flex;align-items:center;width:fit-content;margin:0 auto;padding:3px;
  border:1px solid var(--line);border-radius:12px;background:var(--panel);
  box-shadow:0 3px 14px #15192314;font-size:14px;
}
.reader-tools button {justify-content:center;min-height:38px;min-width:38px;border-radius:8px;touch-action:manipulation}
@media (hover:hover) and (pointer:fine) {
  .reader-tools button:hover:not(:disabled) {background:var(--track)}
}
.reader-tools .cv-icon {font-size:20px}
.reader-percent {width:56px;font-variant-numeric:tabular-nums}
.reader-fit {margin-left:4px;padding-inline:12px}
.reader-fit[aria-pressed=true] {color:var(--active);background:var(--wash-cv)}
@media (max-width:850px) {
  .reader {--pad:10px;padding-bottom:10px}
  .reader-tools button {min-height:42px;min-width:42px}
}
</style>
