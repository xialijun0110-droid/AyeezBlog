<script setup>
import { ref, nextTick } from 'vue'
import ToolIcon from '../ToolIcon.vue'
import MarkdownPreview from './MarkdownPreview.vue'
import SkillDialog from './SkillDialog.vue'
import SkillImport from './SkillImport.vue'
import { bodyOf, contentOf, draftOf, importLimit, nextId } from './workshop.js'
import { categories, saveSkill } from './library.js'
import { skills } from './examples.js'

const props = defineProps({ cloud: Boolean, mode: String, data: Object, library: Object })
const emit = defineEmits(['save', 'copy'])
const edit = props.mode === 'edit'
const template = props.mode === 'template'
const original = edit ? props.data : undefined
const fields = ref(props.data ? initial(props.data) : { name: '', id: '', desc: '', body: '', cat: '办公效率' })
const error = ref('')
const errorBox = ref(null)
const tab = ref('实时预览')
const importing = ref(false)
const asking = ref(false)
const prompt = ref('')
const undo = ref(null)
const suggestions = ['把工作记录整理成周报，分清完成和待办', '检查 Java 代码中的并发问题', '按负责人整理会议纪要']

function available(id) {
  return nextId(id, [...props.library.own, ...skills].filter(s => s !== original).map(s => s.id))
}
function initial(data) {
  const id = available(template ? 'my-' + (data.github?.slug ?? data.id) : data.id)
  const name = template ? data.name + ' · 副本' : data.name
  return { id, name, desc: data.desc, cat: data.cat, body: bodyOf(data) }
}
function replace(data) {
  undo.value = fields.value
  fields.value = initial(data)
  error.value = ''
  asking.value = false
  importing.value = false
}
function revert() {
  fields.value = undo.value
  undo.value = null
  error.value = ''
}
function save() {
  try {
    saveSkill(props.library, fields.value, original)
    emit('save')
  } catch (e) {
    error.value = e.message
    nextTick(() => errorBox.value?.focus())
  }
}
</script>

<template>
  <div class="editor">
    <div class="row editor-title">
      <h1>{{ edit ? $t('编辑技能') : $t('创建技能') }}</h1>
      <div class="actions">
        <button v-if="!data" class="bare import" @click="importing = true"><ToolIcon n="upload" />{{$t('导入')}}</button>
        <button class="btn ai" @click="asking = true"><ToolIcon n="sparkles" />{{$t('模板起草')}}</button>
        <button class="btn primary" @click="save"><ToolIcon n="lock" :s="16" />{{ edit ? $t('保存更改') : $t('保存到我的技能') }}</button>
      </div>
    </div>
    <div class="editor-note row">
      <span>{{ cloud ? $t('保存后同步到当前账号，可在其他设备登录后继续使用。') : $t('保存后可在当前浏览器中继续使用。共用设备时请注意隐私。') }}</span>
      <button v-if="undo" class="bare" @click="revert">{{$t('撤销替换')}}</button>
    </div>
    <p v-if="error" ref="errorBox" role="alert" class="error" tabindex="-1">{{$t(error)}}</p>
    <div class="editor-fields" @input="error = ''">
      <label>{{$t('技能名称')}}<input v-model="fields.name" maxlength="64" :placeholder="$t('例如，智能周报生成')" /></label>
      <label>{{$t('英文标识')}}<input v-model="fields.id" maxlength="64" placeholder="weekly-report" spellcheck="false" /></label>
      <label>{{$t('分类')}}<select v-model="fields.cat"><option v-for="cat in categories" :key="cat" :value="cat">{{ $t(cat) }}</option></select></label>
      <label class="wide">{{$t('技能描述')}}<textarea v-model="fields.desc" rows="1" maxlength="1024" :placeholder="$t('说明它能做什么，以及什么情况下应当使用它。')"></textarea></label>
    </div>
    <div class="edit-panes">
      <div class="surface pane">
        <div class="row"><b><ToolIcon n="edit" :s="17" />{{$t('技能正文')}}</b><small>Markdown</small></div>
        <textarea v-model="fields.body" data-lenis-prevent :aria-label="$t('技能正文')" :maxlength="importLimit" spellcheck="false"
          :placeholder="$t('## 执行步骤\n\n1. 阅读用户提供的材料。\n2. 按照任务要求整理结果。\n\n## 输出格式\n\n说明期望的格式，也可以提供示例。')"
          @input="error = ''"></textarea>
      </div>
      <div class="surface pane">
        <div class="row">
          <div class="tabs" role="group" :aria-label="$t('预览方式')">
            <button v-for="t in ['实时预览', 'SKILL.md']" :key="t" :aria-pressed="tab === t" @click="tab = t">{{ $t(t) }}</button>
          </div>
          <button class="square" :title="$t('复制 SKILL.md')" :aria-label="$t('复制 SKILL.md')" @click="emit('copy', contentOf(fields))"><ToolIcon n="copy" :s="17" /></button>
        </div>
        <div class="pane-view" data-lenis-prevent>
          <pre v-if="tab === 'SKILL.md'">{{ contentOf(fields) }}</pre>
          <template v-else-if="fields.name || fields.desc || fields.body">
            <h2>{{ fields.name }}</h2><p>{{ fields.desc }}</p>
            <MarkdownPreview :source="fields.body" />
          </template>
          <div v-else class="placeholder"><ToolIcon n="book" :s="35" /><p>{{$t('开始编辑后，在这里查看效果')}}</p></div>
        </div>
      </div>
    </div>
    <SkillImport v-if="importing" @close="importing = false" @import="replace" />
    <SkillDialog v-if="asking" :title="$t('模板起草')" @close="asking = false">
      <p>{{$t('描述一下你希望 AI 做什么。这里用本地模板起草，不调用模型，也不会发送你的内容。')}}</p>
      <textarea v-model="prompt" autofocus :aria-label="$t('技能需求')" rows="4" maxlength="2048" :placeholder="$t('例如，按项目整理工作周报，标出待确认的事项。')"></textarea>
      <div class="prompts">
        <button v-for="s in suggestions" :key="s" @click="prompt = $t(s)">{{ $t(s) }}<ToolIcon n="arrow-up-right" :s="14" /></button>
      </div>
      <p v-if="fields.name || fields.id || fields.desc || fields.body" class="note">{{$t('生成后将替换当前编辑内容，可撤销这次起草。')}}</p>
      <div class="actions bottom">
        <button class="btn" @click="asking = false">{{$t('取消')}}</button>
        <button class="btn primary" :disabled="!prompt.trim()" @click="replace(draftOf(prompt))"><ToolIcon n="sparkles" />{{$t('生成草稿')}}</button>
      </div>
    </SkillDialog>
  </div>
</template>
