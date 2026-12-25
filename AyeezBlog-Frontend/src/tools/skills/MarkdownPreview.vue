<script setup>
import { computed } from 'vue'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

const props = defineProps({ source: String })
// 私有技能可能来自任意文件。预览只保留排版，阻止图片、链接及 HTML 触发外部请求。
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true }).disable(['image', 'link', 'autolink'])
const html = computed(() => DOMPurify.sanitize(markdown.render(props.source), { USE_PROFILES: { html: true } }))
</script>

<template>
  <div class="markdown" v-html="html"></div>
</template>
