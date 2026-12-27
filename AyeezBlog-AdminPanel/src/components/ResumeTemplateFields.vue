<script setup lang="ts">
import { layouts, spacingOptions, theme, type ResumeTemplate } from '@resume/templates'

// 只依赖当前草稿和保存状态，弹窗显隐、预览挂载时不用重新更新整组表单。
defineProps<{ draft: ResumeTemplate; saving: boolean }>()

const textFields = [
  { key: 'name', label: '模板名称', limit: 40, placeholder: '如 极简黑金' },
  { key: 'title', label: '简历标题', limit: 80, placeholder: '如 Java 开发工程师' },
  { key: 'roles', label: '岗位标签', limit: 120, placeholder: '后端 Java 社招' },
  { key: 'styles', label: '风格标签', limit: 120, placeholder: '简约 商务' }
] as const
const measurements = [
  { key: 'size', label: '字号', values: Array.from({ length: 8 }, (_, i) => 12 + i) },
  { key: 'spacing', label: '行距', values: spacingOptions },
  { key: 'margin', label: '页边距 (mm)', values: Array.from({ length: 16 }, (_, i) => 10 + i) }
] as const
</script>

<template>
  <form class="fields" autocomplete="off" @submit.prevent>
    <div v-for="{ key, label, limit, placeholder } in textFields" :key="key" class="field">
      <label :for="'template-' + key">{{ label }}</label>
      <input :id="'template-' + key" v-model="draft[key]" type="text" :maxlength="limit" :placeholder="placeholder" :disabled="saving" />
    </div>
    <div class="field">
      <label for="template-layout">基础版式</label>
      <select id="template-layout" v-model="draft.layout.template" :disabled="saving" @change="draft.layout.color = theme(draft.layout.template).color">
        <option v-for="style in layouts" :key="style.id" :value="style.id">{{ style.name }}</option>
      </select>
    </div>
    <div class="field">
      <label for="template-portrait">示例头像</label>
      <select id="template-portrait" v-model="draft.portrait" :disabled="saving">
        <option value="none">不展示</option><option value="female">女头像</option><option value="male">男头像</option>
      </select>
    </div>
    <div class="field">
      <label for="template-font">字体</label>
      <select id="template-font" v-model="draft.layout.font" :disabled="saving">
        <option value="sans">无衬线</option><option value="serif">宋体</option><option value="mono">等宽</option>
      </select>
    </div>
    <div class="field">
      <label for="template-color">主题色</label>
      <input id="template-color" v-model="draft.layout.color" type="color" :disabled="saving" />{{ draft.layout.color }}
    </div>
    <div class="sizes">
      <div v-for="{key, label, values} in measurements" :key="key" class="field">
        <label :for="'template-' + key">{{ label }}</label>
        <select :id="'template-' + key" v-model.number="draft.layout[key]" :disabled="saving">
          <option v-for="n in values" :key="n" :value="n">{{ n }}</option>
        </select>
      </div>
    </div>
    <div class="options">
      <el-checkbox v-model="draft.layout.smart" :disabled="saving">智能一页</el-checkbox>
      <el-checkbox v-model="draft.layout.numbers" :disabled="saving">显示页码</el-checkbox>
    </div>
    <div class="field body">
      <label for="template-body">Markdown 示例正文</label>
      <div class="el-textarea">
        <textarea id="template-body" v-model="draft.body" class="el-textarea__inner" rows="13" maxlength="60000" :disabled="saving"></textarea>
        <span class="el-input__count">{{ draft.body.length }} / 60000</span>
      </div>
    </div>
    <p>标签用空格或逗号分隔。上架后示例正文公开可见，请勿填写真实个人信息。</p>
  </form>
</template>

<style scoped>
.fields p {
  margin:4px 0 0;color:var(--quiet);font-size:13px;line-height:1.6
}
.fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:14px;padding:3px 10px 6px 2px}
.field {min-width:0;margin-bottom:12px}
.field label {display:block;width:fit-content;font-weight:500;line-height:22px;margin-bottom:5px}
.field select,.field input[type=text] {
  width:100%;min-width:0;height:var(--el-component-size,32px);padding:0 8px;cursor:pointer;
  color:var(--ink);background:var(--base);font:inherit;border:1px solid var(--rule);border-radius:var(--el-border-radius-base)
}
.field input[type=text] {padding-inline:10px;cursor:text}
.field input::placeholder {color:var(--quiet)}
.field :is(select,input):hover {border-color:var(--field-hover)}
.field :is(select,input):focus {outline:none;border-color:var(--note);box-shadow:var(--field-ring)}
.field :is(select,input):disabled {cursor:not-allowed;color:var(--quiet);background:var(--wash)}
.field input[type=color] {height:32px;width:44px;vertical-align:middle;cursor:pointer;padding:2px;border-radius:6px;background:var(--base);border:1px solid var(--rule);margin-right:8px}
.body,.sizes,.fields p,.options {grid-column:1/-1}
.sizes {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.body :deep(textarea) {font:13px/1.6 var(--mono);padding:12px 12px 22px}
@media(max-width:768px),(max-height:540px) {
  .field input[type=text] {font-size:16px}
}
</style>
