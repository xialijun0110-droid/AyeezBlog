<script setup>
import { useRouter, useRoute } from 'vue-router'
import { EditPen, SwitchButton } from '@element-plus/icons-vue'
import { logoutApi } from '@/api/index'
import { groups } from './navigation'
import Brand from './Brand.vue'

defineProps({ isMobile: Boolean, visible: Boolean })
const emit = defineEmits(['close'])
const router = useRouter()
const route = useRoute()
async function logout() {
  try {
    await logoutApi()
  } catch (error) {
    console.warn('登出接口调用失败，已执行本地退出', error)
  } finally {
    router.push('/login')
  }
}
function current(path) {
  if (['AddArticle', 'EditArticle'].includes(route.name)) return path === '/article'
  if (['AddTalk', 'EditTalk'].includes(route.name)) return path === '/talk'
  if (route.name === 'LogsView') return path === '/logs'
  return path === route.path
}
</script>
<template>
  <aside class="studio-menu" v-if="!isMobile || visible" @keydown.esc="emit('close')">
    <router-link @click="emit('close')" class="brand-link" to="/"><Brand /></router-link>
    <router-link @click="emit('close')" class="compose" to="/add-article"
      ><el-icon><EditPen /></el-icon>写文章</router-link
    >
    <nav aria-label="后台导航">
      <section v-for="group in groups" :key="group.title">
        <h2>{{ group.title }}</h2>
        <router-link
          @click="emit('close')"
          v-for="[path, label, icon] in group.items"
          :key="path"
          :to="path"
          :class="{ current: current(path) }"
        >
          <el-icon><component :is="icon" /></el-icon>{{ label }}
        </router-link>
      </section>
    </nav>
    <button class="exit" type="button" @click="logout">
      <el-icon><SwitchButton /></el-icon>退出登录
    </button>
  </aside>
</template>
<style scoped>
.studio-menu {
  flex: 0 0 218px;
  width: 218px;
  background: var(--base);
  height: 100dvh;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--rule) transparent;
  position: sticky;
  top: 0;
  border-right: 1px solid var(--rule);
  padding: 0 15px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
a,
.exit {
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: 39px;
  text-decoration: none;
  color: var(--quiet);
  font-size: 14px;
  padding: 0 14px;
  border-radius: 10px;
}
.brand-link {
  min-height: 68px;
  padding: 0 8px;
}
.compose {
  justify-content: center;
  background: var(--ink);
  color: var(--base);
  font-weight: 550;
  border-radius: 24px;
}
.compose:hover {
  opacity: 0.84;
}
h2 {
  font: 12px var(--mono);
  color: var(--quiet);
  padding: 17px 14px 8px;
  letter-spacing: 1px;
}
section + section {
  border-top: 1px solid var(--thin);
  margin-top: 12px;
}
nav a:hover,
.exit:hover {
  background: var(--wash);
  color: var(--ink);
}
nav a.current {
  background: var(--wash);
  color: var(--ink);
  font-weight: 600;
}
nav a.current:after {
  content: '';
  margin-left: auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--spot);
  box-shadow: 0 0 0 1px #8a65001c;
}
.el-icon {
  font-size: 17px;
}
nav {
  flex: 1;
}
.exit {
  cursor: pointer;
  background: none;
  border: 0;
  width: 100%;
}
@media (min-width: 769px) and (max-height: 820px) {
  nav a,
  .exit {
    min-height: 35px;
  }
  h2 {
    padding-block: 10px 5px;
  }
  section + section {
    margin-top: 8px;
  }
}
@media (max-width: 768px) {
  .studio-menu {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 1000;
    width: min(265px, 82vw);
  }
  a,
  .exit {
    min-height: 44px;
  }
}
</style>
