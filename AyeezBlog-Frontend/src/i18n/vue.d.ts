import 'vue'

declare module 'vue' {
  interface ComponentCustomProperties {
    $locale: 'zh-CN' | 'en'
    $t(text: string, translation?: string): string
  }
}
