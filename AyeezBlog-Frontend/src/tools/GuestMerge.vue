<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import SkillDialog from './skills/SkillDialog.vue'

const props = defineProps({ uid: { type: Number, required: true }, name: String })
const emit = defineEmits(['done'])
const groups = shallowRef([])
const busy = ref(false)
const error = ref('')
const complete = ref(false)
let records
let active = true
onBeforeUnmount(() => { active = false })
onMounted(prepare)

async function prepare() {
  error.value = ''
  try {
    // 仅在本机有游客记录时加载两个工具的校验逻辑。
    records = await import('./guestRecords.js')
    groups.value = await records.readGuestRecords(props.uid)
    if (active && !groups.value.length) emit('done', false)
  } catch {
    error.value = '暂时无法检查游客记录，可以稍后再试。本机记录会保留。'
  }
}

function total(field) {
  return groups.value.reduce((sum, group) => {
    const data = complete.value ? group.result : group.counts
    return sum + (data?.[field] || 0)
  }, 0)
}

async function confirm() {
  if (busy.value || complete.value) return
  busy.value = true
  error.value = ''
  try {
    await records.mergeGuestRecords(groups.value, () => active)
    complete.value = true
  } catch (e) {
    error.value = e instanceof TypeError ? '网络连接失败，请稍后重试。' : e.message
  } finally {
    busy.value = false
  }
}

function close() {
  if (busy.value) return
  if (!complete.value && !error.value) records.postpone(groups.value)
  emit('done', groups.value.some(group => group.result))
}
</script>

<template>
  <SkillDialog v-if="groups.length || error" class="guest-merge"
    :title="complete ? $t('合并完成') : $t('合并本机游客记录？')" @close="close">
    <template v-if="groups.length">
      <p v-if="!complete">{{ $t('是否将以下记录合并到') }}{{ name ? $t('「' + name + '」', name) : $t('当前账号', 'the current account') }}{{ $t('？', '?') }}</p>
      <p v-else-if="total('favorites') || total('skills') || total('runs')" role="status">{{ $t('已同步到当前账号，以下为本次新增的记录。') }}</p>
      <p v-else role="status">{{ $t('账号中已有对应记录，本次没有新增数据。') }}</p>
      <dl>
        <div><dt>{{ $t('收藏', 'Favorites') }}</dt><dd>{{ total('favorites') }}</dd></div>
        <div><dt>{{ $t('自建技能') }}</dt><dd>{{ total('skills') }}</dd></div>
        <div><dt>{{ $t('实验进度') }}</dt><dd>{{ total('runs') }}</dd></div>
      </dl>
      <template v-if="!complete">
        <p>{{ $t('重复收藏只保留一份。技能标识相同但内容不同时，游客技能另存为副本。同一实验保留账号已有进度。') }}</p>
        <p>{{ $t('本机记录会保留。请确认这些记录属于你。') }}</p>
      </template>
      <template v-else>
        <p v-if="total('copies')">{{ $t('已将') }} {{ total('copies') }} {{ $t('个技能另存为游客副本。', total('copies') === 1 ? 'skill as a guest copy.' : 'skills as guest copies.') }}</p>
        <p v-if="total('skippedRuns')">{{ $t('有') }} {{ total('skippedRuns') }} {{ $t('个实验保留了账号原有进度。', total('skippedRuns') === 1 ? 'lab.' : 'labs.') }}</p>
        <p v-if="groups.some(group => group.unmarked)">{{ $t('浏览器无法记住这次选择，下次可能再次提示。') }}</p>
      </template>
    </template>
    <p v-if="error" role="alert"><template v-if="groups.some(group => group.result)">{{ $t('部分记录已合并，重试只处理剩余记录。') }}</template>{{ $t(error) }}</p>
    <div class="choices">
      <button v-if="complete" type="button" class="accept" @click="close">{{ $t('完成') }}</button>
      <template v-else>
        <button type="button" :disabled="busy" @click="close">{{ error ? $t('关闭') : $t('暂不合并') }}</button>
        <button v-if="!groups.length" type="button" class="accept" @click="prepare">{{ $t('重新检查') }}</button>
        <button v-else type="button" class="accept" :disabled="busy" @click="confirm">
          {{ busy ? $t('正在合并…') : error ? $t('重试合并') : $t('确认合并') }}
        </button>
      </template>
    </div>
  </SkillDialog>
</template>

<style scoped>
.guest-merge {
  margin: auto;
  width: min(460px, calc(100% - 28px));
  padding: clamp(18px, 5vw, 26px);
  background: var(--base);
  color: var(--ink);
  border: 1px solid var(--rule);
  border-radius: 18px;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
}
.guest-merge::backdrop { background: #09090873; backdrop-filter: blur(4px); }
.guest-merge :deep(.row), .choices { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.guest-merge :deep(h2) { margin: 0; font-size: 21px; font-weight: 600; }
.guest-merge :deep(.square) { display: grid; place-items: center; background: none; color: inherit; border: 0; border-radius: 8px; width: 32px; height: 32px; cursor: pointer; }
.guest-merge :deep(.square:hover) { background: var(--wash); }
p { font-size: 14px; line-height: 1.7; color: var(--quiet); margin: 10px 0 0; }
p[role="alert"] { color: var(--danger); }
dl { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--wash); border-radius: 12px; padding: 14px 0; margin: 16px 0; text-align: center; }
dl div + div { border-left: 1px solid var(--rule); }
dt { font-size: 13px; color: var(--quiet); }
dd { font-size: 21px; font-weight: 600; margin: 4px 0 0; }
.choices { justify-content: flex-end; margin-top: 22px; }
.choices button { font: inherit; font-size: 14px; min-height: 40px; padding: 7px 15px; border: 1px solid var(--rule); border-radius: 9px; background: transparent; color: inherit; cursor: pointer; }
.choices .accept { background: var(--ink); color: var(--base); }
.choices button:disabled { opacity: .6; cursor: wait; }
</style>
