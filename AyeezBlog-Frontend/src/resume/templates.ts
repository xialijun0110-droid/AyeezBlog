// 版式决定纸张的绘制方式。可编辑的模板数据由后台独立维护。
export const root = '/tools/resume'
export const layouts = ([
  ['sky','晴空蓝','#2778cd'],
  ['ocean','深海蓝','#08669c'],
  ['forest','青松绿','#138268'],
  ['iris','鸢尾紫','#9751b9'],
  ['minimal','极简黑白','#171717'],
  ['blue','经典蓝','#215796'],
  ['jade','松石绿','#146053'],
  ['xia','XIA 黑金','#93621a'],
  ['mono','开发者','#37445d'],
  ['campus','校招简约','#723e49'],
] as const).map(([id,name,color]) => ({ id,name,color }))

// 前台模板与管理端预览共用服务端 ResumeStore.Layout、ResumeTemplates.Item 的字段。
interface ResumeContent {
  title: string
  body: string
  layout: {
    template: typeof layouts[number]['id']
    font: 'sans' | 'serif' | 'mono'
    color: string
    size: number
    spacing: number
    margin: number
    smart: boolean
    numbers: boolean
    photo: string | null
  }
}
export interface ResumeTemplate extends ResumeContent {
  id: string
  name: string
  roles: string
  styles: string
  enabled: boolean
  portrait: 'none' | 'female' | 'male'
}
export interface ResumeDocument extends ResumeContent {
  pages: number
}

const fallback = layouts.find(t=>t.id==='minimal')!
export const theme = (key: string) => layouts.find(t=>t.id===key) || fallback
export function blank(template: ResumeContent['layout']['template']='minimal', body='', title='未命名简历'): ResumeDocument {
  return { title, body, pages:1, layout:{ template, font:'sans', color:theme(template).color,
    size:14, spacing:1.77, margin:18, smart:false, numbers:false, photo:'' } }
}
export const spacingOptions=[1.3,1.4,1.5,1.6,1.7,1.77,1.8,1.9,2,2.1,2.2]

export function templateDocument({title,body,layout}: ResumeContent, color?: string): ResumeDocument {
  const selected=typeof color==='string' && /^#[\da-f]{6}$/i.test(color) ? color : layout.color
  return {title,body,pages:1,layout:{...layout,color:selected.toLowerCase(),photo:''}}
}

export function downloadMarkdown(doc: Pick<ResumeContent, 'title' | 'body'>) {
  const file=URL.createObjectURL(new Blob([doc.body],{type:'text/markdown;charset=utf-8'}))
  const link=document.createElement('a')
  link.download=doc.title+'.md'
  link.href=file
  link.click()
  setTimeout(()=>URL.revokeObjectURL(file),2000)
}
export function modified(time: number, locale='zh-CN') {
  const mins=Math.floor((Date.now()/1000-time)/60)
  if (locale==='en' && mins<1440) {
    if (mins<1) return 'Just now'
    const amount=mins<60?mins:Math.floor(mins/60)
    return new Intl.RelativeTimeFormat('en').format(-amount,mins<60?'minute':'hour')
  }
  if (mins<1) return '刚刚'
  if (mins<60) return mins+' 分钟前'
  if (mins<1440) return Math.floor(mins/60)+' 小时前'
  return new Date(time*1000).toLocaleDateString(locale)
}
