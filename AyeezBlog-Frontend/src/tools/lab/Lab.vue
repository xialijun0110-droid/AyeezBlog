<script setup>
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ToolIcon from '../ToolIcon.vue'
import { labs, newRun } from './engine.js'
import { restoreProgress } from './progress.js'
import Hall from './Hall.vue'
import Experiment from './Experiment.vue'
import Review from './Review.vue'
import './lab.css'

const { storage } = defineProps({ storage: { type: Object, required: true } })
const { warning } = storage
// 先恢复当前账号或游客的记录，再判断是否能直接打开复盘页。
const { records, bookmarks } = reactive(restoreProgress(storage.initial))

function persist() {
  storage.save({ records, bookmarks: [...bookmarks] })
}

const route = useRoute()
const router = useRouter()
const section = computed(() => route.params.section || 'hall')
const current = computed(() => labs.find((lab) => lab.id === route.params.id))
const record = computed(() => records[current.value?.id])

watch(
  [section, current],
  ([mode, lab]) => {
    if (!route.path.startsWith('/tools/fault-lab')) return
    if (mode === 'run' && lab) {
      if (!records[lab.id]) {
        records[lab.id] = newRun(lab)
        persist()
      }
    } else if (mode === 'report' && lab) {
      // 直接打开未完成的复盘地址时，进入对应实验，不生成虚假的完成记录。
      if (!records[lab.id]?.completed) router.replace('/tools/fault-lab/run/' + lab.id)
    } else if (route.params.id || !['hall', 'path', 'runs'].includes(mode)) {
      router.replace('/tools/fault-lab')
    }
  },
  { immediate: true }
)

function bookmark(id) {
  if (bookmarks.has(id)) bookmarks.delete(id)
  else bookmarks.add(id)
  persist()
}
function save(patch, id) {
  // 切换实验时，旧组件仍可能上报最后一次回放位置。
  Object.assign(records[id], patch)
  persist()
}
function retry() {
  const lab = current.value
  records[lab.id] = newRun(lab, record.value.value)
  persist()
  router.replace('/tools/fault-lab/run/' + lab.id)
}
</script>

<template>
  <div class="lab-tool page-width">
    <div v-if="!current" class="row">
      <RouterLink class="back" to="/projects"><ToolIcon n="chevron-left" :s="16" />{{ $t('返回作品页') }}</RouterLink>
    </div>
    <p v-if="warning" role="alert">{{ $t(warning) }} <button v-if="storage.canRetry" class="bare" @click="storage.retry()">{{ $t('重新同步') }}</button></p>
    <Experiment
      v-if="section === 'run' && current && record"
      :key="current.id"
      :lab="current"
      :record="record"
      :pinned="bookmarks.has(current.id)"
      @pin="bookmark(current.id)"
      @save="save"
    />
    <Review
      v-else-if="section === 'report' && current && record?.completed"
      :lab="current"
      :record="record"
      :next="labs[labs.indexOf(current) + 1]"
      @retry="retry"
    />
    <Hall v-else :cloud="storage.uid > 0" :section="section" :records="records" :bookmarks="bookmarks" @pin="bookmark" />
  </div>
</template>
