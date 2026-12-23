import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 本地访问 Twikoo 云函数：浏览器直连会 CORS，走同源代理转发
const twikooProxy = process.env.BLOG_COMMENTS ? {
  '/twikoo-proxy': { target: process.env.BLOG_COMMENTS, changeOrigin: true,
    rewrite: path => path.replace(/^\/twikoo-proxy/, '') || '/' }
} : {}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    // 仓库内共用的登录组件沿用当前应用的 Vue 实例。
    dedupe: ['vue'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 45173, strictPort: true,
    proxy: {
      // 兼容前台统一使用 /api 前缀：去掉 /api 并转发到后端真实路由
      '/api': {
        target: process.env.BLOG_BACKEND || 'http://127.0.0.1:18091',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '')
      },

      '^/(oauth2/|login/oauth2/|[.]well-known/|userinfo$|connect/logout$)': {
        target: process.env.BLOG_BACKEND || 'http://127.0.0.1:18091',
        changeOrigin: true
      },
      '/sitemap.xml': {
        target: process.env.BLOG_BACKEND || 'http://127.0.0.1:18091',
        changeOrigin: true
      },
      ...twikooProxy
    }
  },
  preview: {
    proxy: {
      ...twikooProxy
    }
  }
})
