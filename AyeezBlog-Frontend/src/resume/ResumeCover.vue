<script setup>
import Icon from '@/components/ReadingIcon.vue'
const query=defineModel({type:String,default:''})
defineEmits(['search','clear','optimize'])
</script>
<template>
  <div class="cv-hero">
    <form class="search-field" role="search" @submit.prevent="$emit('search',query)">
      <Icon name="search"/>
      <input v-model="query" type="search" :placeholder="$t('搜岗位或模板')" :aria-label="$t('搜索简历模板')"
        maxlength="60" enterkeyhint="search" @input="!$event.isComposing && !$event.target.value && $emit('clear')"/>
      <button type="submit" :aria-label="$t('搜索模板')">{{$t('搜索')}}</button>
    </form>
    <button class="cv-btn cv-optimize" @click="$emit('optimize')"><Icon name="magic"/>{{$t('AI 优化简历')}}</button>
  </div>
</template>
