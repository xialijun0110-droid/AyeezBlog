<script setup>
import { computed, ref } from 'vue'
import { ElDrawer, ElMessage, ElOption, ElSelect } from 'element-plus'
import fm from 'front-matter'
import request from '@/utils/request'
import { lineDiff } from '../utils/lineDiff'

const props = defineProps({ id: String, content: String, title: String })
const emit = defineEmits(['apply','restore'])
const actions = { polish: '润色', continue: '续写', title: '标题', summary: '摘要', tags: '标签', cover: '封面提示词' }
const action = ref('polish')
const preview = ref('')
const busy = ref(false)
const open = ref(false)
const versions = ref([])
const old = ref(null)
const base = ref('')
const diff = computed(() => old.value ? lineDiff(old.value.content, props.content) : [])
async function run(fn) {
  busy.value = true
  try { await fn() }
  catch (e) { ElMessage.error(e.message || '操作未完成') }
  finally { busy.value = false }
}
function generate() {
  run(async () => {
    preview.value = ''
    base.value = props.content
    const content = fm(base.value).body.trim()
    if (!content) throw new Error('请先输入正文')
    preview.value = await request.post('/admin/studio/write', { action: action.value, title: props.title, content })
  })
}
function apply() {
  if (base.value !== props.content) return ElMessage.warning('原文已修改，请重新生成以避免覆盖')
  emit('apply', action.value, preview.value)
  preview.value = ''
}
function history() {
  run(async () => {
    versions.value = await request.get('/admin/studio/versions', {params: {id: props.id}})
    old.value = null
    open.value = true
  })
}
function view(revision) {
  run(async () => {
    old.value = await request.get('/admin/studio/version', {params: {id: props.id, revision}})
  })
}
</script>
<template>
  <section class="writers">
    <div class="actions">
      <strong>AI 写作</strong>
      <el-select v-model="action" style="width:148px" :disabled="busy" @change="preview=''">
        <el-option v-for="(label,key) in actions" :label="label" :value="key" :key="key"/>
      </el-select>
      <el-button type="primary" plain @click="generate" :loading="busy">生成预览</el-button>
      <el-button v-if="id" @click="history" :disabled="busy">历史版本</el-button>
    </div>
    <p>生成时会将标题和正文发给默认模型。确认采用后才修改编辑区。</p>
    <template v-if="preview">
      <el-input v-model="preview" type="textarea" :rows="6"/>
      <el-button @click="apply" type="primary">采用{{actions[action]}}</el-button>
      <el-button @click="preview=''">放弃</el-button>
    </template>
    <el-drawer v-model="open" title="历史版本 · 旧版与当前稿对比" size="min(740px,95vw)" append-to-body>
      <el-empty v-if="!versions.length" description="首次修改并保存后将保留原版"/>
      <el-select v-else placeholder="选择历史版本" @change="view" :disabled="busy">
        <el-option v-for="v in versions" :key="v.id" :value="v.id" :label="v.savedAt + ' · ' + v.title"/>
      </el-select>
      <section v-if="old" class="compare">
        <p>旧标题　{{old.title}}</p><p>当前标题　{{title}}</p>
        <p>旧摘要　{{old.description || '无'}}</p>
        <p v-if="!diff.length">正文相同</p>
        <div v-for="(line,i) in diff" :key="i" :class="{added:line.kind==='+',removed:line.kind==='-'}">{{line.kind}} {{line.line}}</div>
        <el-button type="primary" :disabled="busy" @click="emit('restore',old);open=false">恢复到编辑器，暂不发布</el-button>
      </section>
    </el-drawer>
  </section>
</template>
<style scoped>
.writers{border-radius:12px;background:var(--wash);border:1px solid var(--rule);padding:var(--panel-padding);margin:12px 0}
.writers p{color:var(--quiet);font-size:13px;line-height:1.6;margin:9px 0 0}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.actions .el-button{margin:0}
.compare div{white-space:pre-wrap;overflow-wrap:anywhere;padding:3px 8px;font:14px/1.6 monospace}
.added{background:#e2f8eb;color:#146042}.removed{background:#ffedec;color:#9d3436}
.compare button,.writers>.el-button{margin-top:14px}
</style>
