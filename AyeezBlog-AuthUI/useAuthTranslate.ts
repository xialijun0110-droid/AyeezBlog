import { inject } from 'vue'

// 登录组件由前台和管理端共用，未提供翻译的应用继续展示原文。
export function useAuthTranslate() {
  return inject('authTranslate', (text: string) => text)
}
