import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vitejs.dev/config/
export default defineConfig({
  // 部署在 Nginx 子路径 /admin/ 时使用；本地 dev 不受影响
  base: '/admin/',
  plugins: [vue()],
  resolve: {
    // 仓库内共用的登录组件沿用当前应用的 Vue 实例。
    dedupe: ['vue'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
   server: {
    port: 45174, strictPort: true,
    proxy: {
      '/api': {
        target: process.env.BLOG_BACKEND || 'http://127.0.0.1:18091',  // 后端地址
        changeOrigin: true,  // 允许跨域
        rewrite: (path) => path.replace(/^\/api/, '')
      },
      ...process.env.BLOG_COMMENTS ? { '/twikoo-proxy': {
        target: process.env.BLOG_COMMENTS,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => {
          const p = path.replace(/^\/twikoo-proxy/, '')
          return p || '/'
        }
      }} : {}
    }
  }
})
