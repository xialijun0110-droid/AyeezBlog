<script setup>
import { computed, ref } from 'vue'
import PingIcon from './PingIcon.vue'

const props = defineProps({
  plan: { type: Object, required: true },
  applied: Boolean
})
const split = ref(false)

// 只展示待替换的原文和新片段。片段结尾的换行也属于变更，不额外虚构一行。
function fragment(text, start, added) {
  const lines = text.split(/\r?\n/)
  const breaks = lines.length - 1
  if (lines.at(-1) === '') lines.pop()
  return { lines, breaks, start, added }
}

const files = computed(() => props.plan.files.map(file => {
  // 同一文件按原文偏移顺序返回，前面片段增减的换行会影响后续新行号。
  let offset = 0
  const changes = file.edits.map(edit => {
    const before = fragment(edit.before, edit.line, false)
    const after = fragment(edit.after, edit.line + offset, true)
    offset += after.breaks - before.breaks
    return [before, after]
  })
  return { path: file.path, changes }
}))
</script>

<template>
  <section id="sp-changes" :aria-label="$t('修改方案与代码对比')">
    <div class="review-head">
      <h3>{{ applied ? $t('修改结果') : $t('修改方案') }}</h3>
      <span class="state" :class="{ applied }" role="status">
        <PingIcon :name="applied ? 'tick' : 'lock'" />{{ applied ? $t('已写入本机') : $t('待确认，尚未写入') }}
      </span>
    </div>
    <p class="summary"><b v-if="applied">{{ $t('原方案') }}　</b>{{ plan.summary }}</p>
    <div v-if="files.length" class="review-head">
      <b>{{ $t('代码片段') }} <span class="muted">{{ files.length }} {{ $t('个文件', files.length === 1 ? 'file' : 'files') }}</span></b>
      <div class="group" role="group" :aria-label="$t('代码对比方式')" :style="{ '--shift': split ? '100%' : '0%' }">
        <button type="button" :aria-pressed="!split" @click="split=false">{{ $t('统一') }}</button>
        <button type="button" :aria-pressed="split" @click="split=true">{{ $t('左右') }}</button>
      </div>
    </div>
    <details v-for="file in files" :key="file.path" open>
      <summary>
        <PingIcon name="next" /><bdi>{{ file.path }}</bdi>
        <span class="muted">{{ file.changes.length }} {{ $t('处', file.changes.length === 1 ? 'change' : 'changes') }}</span>
      </summary>
      <div class="file-body" tabindex="0" role="region" :aria-label="file.path + $t(' 代码对比')" data-lenis-prevent>
        <div v-for="(change, index) in file.changes" :key="index" class="change-block" :class="{ split }">
          <div v-for="(side, i) in change" :key="i" class="snippet" :class="side.added ? 'added' : 'removed'">
            <div class="side-label">{{ side.added ? $t('修改后') : $t('修改前') }}</div>
            <div v-for="(line, n) in side.lines" :key="n" class="code-line">
              <span class="number">{{ side.start + n }}</span>
              <b class="sign">{{ side.added ? '+' : '−' }}</b>
              <code dir="ltr">{{ line }}<span v-if="n === side.lines.length - 1 && n < side.breaks"
                class="newline" :title="$t('片段末尾包含换行')">↵</span></code>
            </div>
            <div v-if="!side.lines.length" class="no-lines">{{ side.added ? $t('删除此片段') : $t('新增片段') }}</div>
          </div>
        </div>
      </div>
    </details>
    <div v-if="plan.checks?.length" class="checks">
      <b>{{ applied ? $t('生成方案时的验收建议') : $t('建议验收') }}</b>
      <ul><li v-for="(check, i) in plan.checks" :key="i">{{ check }}</li></ul>
    </div>
  </section>
</template>

<style scoped>
#sp-changes {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px;
  min-width: 0; overflow-wrap: anywhere; font-size: 13px;
}
#sp-changes .review-head { display: flex; gap: 8px; flex-wrap: wrap; justify-content: space-between; align-items: center; }
#sp-changes h3 { font-size: 16px; font-weight: 620; }
#sp-changes .state { display: inline-flex; gap: 5px; align-items: center; font-size: 12px; color: var(--soft); }
#sp-changes .state .ico { width: 14px; height: 14px; }
#sp-changes .applied { color: light-dark(#126645,#87dfb4); }
#sp-changes .summary { white-space: pre-wrap; line-height: 1.7; }
#sp-changes .muted { font-weight: 400; margin-left: 4px; }
#sp-changes details { border: 1px solid var(--line); border-radius: 8px; overflow: clip; }
#sp-workbench #sp-changes summary {
  display: flex; align-items: center; gap: 7px; padding: 9px 11px; min-height: 42px;
  background: var(--ground); color: var(--ink); list-style: none; cursor: pointer;
}
#sp-changes summary::-webkit-details-marker { display: none; }
#sp-changes summary .ico { width: 14px; transition: transform .16s var(--curve); }
#sp-changes details[open] summary .ico { transform: rotate(90deg); }
#sp-changes summary bdi { flex: 1; min-width: 0; font: 550 12px/1.55 ui-monospace, Menlo, monospace; }
#sp-changes summary:focus-visible, #sp-changes .file-body:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
#sp-changes .file-body { max-height: min(54dvh, 480px); overflow: auto; }
#sp-changes .change-block { display: grid; grid-template-columns: minmax(0, 1fr); border-top: 1px solid var(--line); }
#sp-changes .split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
#sp-changes .change-block + .change-block { margin-top: 9px; }
#sp-changes .snippet { padding: 6px 0 8px; }
#sp-changes .removed { background: light-dark(#fff2ee,#392422); --mark: light-dark(#a23220,#ffc0b5); }
#sp-changes .added { background: light-dark(#e8f7ef,#14322a); --mark: light-dark(#146345,#9aebc5); }
#sp-changes .side-label, #sp-changes .no-lines { padding: 0 10px; font-size: 12px; color: var(--mark); }
#sp-changes .side-label { margin-bottom: 4px; font-weight: 550; }
#sp-changes .code-line {
  display: grid; grid-template-columns: minmax(3ch, max-content) 1ch minmax(0, 1fr); align-items: baseline;
  padding: 0 9px; gap: 8px; font: 12px/1.7 ui-monospace, Menlo, Consolas, monospace;
}
#sp-changes .code-line code {
  font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4;
  color: var(--ink); background: none; padding: 0; user-select: text;
}
#sp-changes .number, #sp-changes .sign, #sp-changes .newline { text-align: right; color: var(--mark); user-select: none; }
#sp-changes .checks ul { padding-left: 1.4em; margin: 5px 0 0; line-height: 1.75; }
@media (pointer: coarse) {
  #sp-changes .group button, #sp-changes summary { min-height: 44px; }
}
</style>
