import { hasPreviousPage } from './pageBack.js'

// 个人简历和毕业经历沿用「关于我」的开关，简历制作工具有独立的入口。
export const authorTabs = [
  { name: 'About', label: '关于我', menu: 'about' },
  { name: 'resume', label: '个人简历', menu: 'about' },
  { name: 'Journey', label: '毕业以后', menu: 'about' },
  { name: 'projects', label: '个人作品', menu: 'projects' },
  { name: 'opensource', label: '我的开源', menu: 'open-source' },
]

export const isAuthorPage = name => authorTabs.some(tab => tab.name === name)

export function aboutLinks(menu) {
  return authorTabs.filter(tab => tab.name !== 'About' && tab.name !== 'Journey' && menu.includes(tab.menu))
}

// 只沿 Vue Router 保存的站内记录回退。外部直达时没有上一页，改用站内入口。
export function authorReturn(current, back, menu) {
  if (hasPreviousPage(current.fullPath, back)) return null
  return current.name !== 'About' && menu.includes('about') ? 'About' : 'Home'
}

// 旧站只有一段简介。首页和未单独配置的简历使用开头两句，关于页保留全文。
export function shortBio(bio) {
  const paragraph = bio?.split('\n').find(line => line.trim()) || ''
  return paragraph.trim().split(/(?<=[。！？])/).slice(0, 2).join('')
}

export function currentNotes(profile) {
  return (profile?.now || '').split('\n').map(line => line.trim()).filter(Boolean)
}

// 归档按主题原名精确筛选。别名只决定跳转目标，不把不同标签的文章篇数相加。
const skillAliases = [
  ['vue 3', 'vue3', 'vue', 'vue.js', 'vuejs'],
  ['spring boot', 'springboot', 'spring-boot'],
  ['mybatis-plus', 'mybatis plus', 'mybatisplus'],
  ['react', 'react.js', 'reactjs'],
  ['node.js', 'nodejs'],
  ['typescript', 'ts'],
  ['javascript', 'js'],
]

export function createSkillTopicLookup(topics) {
  const exact = new Map()
  const folded = new Map()
  for (const topic of topics) {
    exact.set(topic.name, topic)
    const key = topic.name.toLowerCase()
    // 例如同时存在 Java 和 JAVA 时，只有原名匹配才允许跳转。
    folded.set(key, folded.has(key) ? null : topic)
  }
  return name => {
    if (exact.has(name)) return exact.get(name)
    const key = name.toLowerCase()
    if (folded.has(key)) return folded.get(key)
    const aliases = skillAliases.find(group => group.includes(key))
    for (const alias of aliases || []) {
      const topic = folded.get(alias)
      if (topic) return topic
    }
    return null
  }
}

export function publicContact(profile) {
  if (profile?.publishEmail !== true) return null
  const email = profile.email?.trim()
  if (!email || email.length > 254 || !/^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(email)) return null
  return { email, href: 'mailto:' + encodeURIComponent(email).replace('%40', '@') }
}
