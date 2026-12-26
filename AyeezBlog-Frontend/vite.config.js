import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { articleYaml } from '../AyeezBlog-AuthUI/build/articleYaml.mjs'
import { sitepingLocal } from './scripts/siteping-vite.mjs'

// 本地访问 Twikoo 云函数：浏览器直连会 CORS，走同源代理转发
const twikooProxy = process.env.BLOG_COMMENTS ? {
  '/twikoo-proxy': { target: process.env.BLOG_COMMENTS, changeOrigin: true,
    rewrite: path => path.replace(/^\/twikoo-proxy/, '') || '/' }
} : {}

// 站点设置只接受 HTTPS 地址。只有部署时使用腾讯云环境 ID 的站点需要内置 CloudBase SDK。
function commentClient(mode) {
  const { VITE_TWIKOO_URL } = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_TWIKOO_URL')
  return VITE_TWIKOO_URL && !/^https?:\/\//.test(VITE_TWIKOO_URL)
    ? 'twikoo/dist/twikoo.all.min.js'
    : 'twikoo/dist/twikoo.min.js'
}

// PDF.js 的 Worker 按原始文件名查找字符映射和字体，目录带版本以兼容静态资源的长期缓存。
const pdfRoot = new URL('./node_modules/pdfjs-dist/', import.meta.url)
const { version } = JSON.parse(readFileSync(new URL('package.json', pdfRoot), 'utf8'))
const pdfPath = `assets/pdfjs-${version}/`
const pdfResources = {
  name: 'local-pdf-resources',
  apply: 'build',
  buildStart() {
    for (const folder of ['cmaps', 'standard_fonts']) {
      const dir = new URL(folder + '/', pdfRoot)
      for (const name of readdirSync(dir)) {
        this.emitFile({ type: 'asset', fileName: pdfPath + folder + '/' + name, source: readFileSync(new URL(name, dir)) })
      }
    }
  }
}

export default defineConfig(({ mode, command }) => ({
  plugins: [vue(), articleYaml, pdfResources, sitepingLocal],
  define: {
    'import.meta.env.PDF_RESOURCE_PATH': JSON.stringify(command === 'serve' ? 'node_modules/pdfjs-dist/' : pdfPath)
  },
  optimizeDeps: { rolldownOptions: { plugins: [articleYaml] } },
  resolve: {
    // 仓库内共用的登录组件沿用当前应用的 Vue 实例。
    dedupe: ['vue'],
    alias: {
      'twikoo-client': commentClient(mode),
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
}))
