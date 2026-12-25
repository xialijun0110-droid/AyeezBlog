import { createRequire } from 'node:module'

// 只替换 front-matter 的读取入口。按调用方解析，兼容依赖平铺和嵌套安装，
// 保留旧文章的 YAML 解析规则，也不影响后台写入元数据时使用的 js-yaml 4。
export const articleYaml = {
  name: 'front-matter-browser-yaml',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === 'js-yaml' && importer && /[/\\]front-matter[/\\]index\.js$/.test(importer)) {
      return createRequire(importer).resolve('js-yaml/dist/js-yaml.js')
    }
  },
}
