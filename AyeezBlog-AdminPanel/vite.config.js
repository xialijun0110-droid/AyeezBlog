import { existsSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { articleYaml } from '../AyeezBlog-AuthUI/build/articleYaml.mjs'

// 本地仓库和容器使用不同的目录名。后台预览与前台共用简历排版引擎。
const resume = new URL('../AyeezBlog-Frontend/src/resume', import.meta.url)

export default defineConfig({
  // 部署在 Nginx 子路径 /admin/ 时使用；本地 dev 不受影响
  base: '/admin/',
  plugins: [vue(), articleYaml],
  optimizeDeps: { rolldownOptions: { plugins: [articleYaml] } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // 只合并首屏已依赖的公共控件，避免把表格、日期选择器等提前拉回入口。
            { name: 'ui', test: /node_modules\/(?:element-plus|lodash-es|@vueuse)\//, tags: ['$initial'], priority: 10 },
            // 表格和日期选择器都依赖浮层和指令，避免单独请求多个不足 1 KB 的小文件。
            { name: 'controls', test: /node_modules\/(?:element-plus\/es\/(?:directives|components\/(?:tooltip|scrollbar))|lodash-es\/debounce)/ },
            // 渲染器与图表模块由工作台并行加载，分别缓存。
            { name: 'chart-renderer', test: /node_modules\/zrender\// },
          ]
        }
      }
    }
  },
  resolve: {
    // 共享组件及简历样式从管理端解析依赖，单独构建时也能找到前台排版使用的图标。
    dedupe: ['vue', 'markdown-it', 'dompurify', '@fortawesome/fontawesome-free'],
    alias: {
      '@resume': fileURLToPath(existsSync(resume) ? resume : new URL('../front/src/resume', import.meta.url)),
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
