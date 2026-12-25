export const resumeNameLines = ['写好这一页，', '奔赴下一程。']
export const resumeName = resumeNameLines.join('')
export const resumeActionsKey = Symbol('resumeActions')

export const resumeTabs = [
  ['ResumeHome', '简历制作'],
  ['ResumeTemplates', '模板广场'],
  ['ResumeMine', '我的简历'],
]

// 旧的本机编辑链接只有 local- 前缀，返回列表时仍要保留本机空间。
export function isLocalResume(route) {
  return route.query.local==='1' || String(route.params?.id).startsWith('local-')
}

const storageQuery=local=>local?{local:'1'}:{}

// 兼容旧链接的本机草稿列表，制作新简历始终使用登录账号。
export function resumePage(name,route) {
  return {name,query:storageQuery(isLocalResume(route))}
}

export function templatePreview(templateId,query={}) {
  return {name:'ResumeTemplatePreview',params:{templateId},query}
}

// 登录回跳只携带六位色值，避免 # 被当作 URL 锚点。
export function templateColor(value) {
  if(typeof value==='string' && /^[\da-f]{6}$/i.test(value)) return '#'+value.toLowerCase()
}

const validTemplateId=id=>typeof id==='string' && /^[\w-]{1,32}$/.test(id)

// 兼容旧版模板弹窗的登录回跳链接，不透传额外参数。
export function legacyTemplatePreview({query}) {
  if(validTemplateId(query.template)) return templatePreview(query.template)
}

// 复制到账号时，编辑的是目标仓库里的新文档。
export function resumeEditor(id,repo) {
  return {name:'ResumeEdit',params:{id},query:storageQuery(!repo.cloud)}
}

export function switchResumeStorage({path,query,hash}) {
  const next={...query}
  if(next.local==='1') delete next.local
  else next.local='1'
  return {path,query:next,hash}
}

// 仅允许回到固定的简历页面，不把任意地址、文件内容或分享链接交给登录页。
export function isResumeReturn(path) {
  if(typeof path!=='string') return false
  if(/^\/tools\/resume\/templates\/[\w-]{1,32}(?:\?color=[\da-fA-F]{6})?$/.test(path)) return true
  return /^\/tools\/resume(?:\/templates(?:\?template=[\w-]{1,32})?|\/mine(?:\?(?:local=1|action=(?:new|import|ai)))?|\/edit\/[\w-]{1,64})?$/.test(path)
}

export function resumeLogin(route, action, templateId, color) {
  let target='/tools/resume/mine'
  if (action==='template' && validTemplateId(templateId)) {
    target='/tools/resume/templates/'+templateId
    if(typeof color==='string' && /^#[\da-f]{6}$/i.test(color)) target+='?color='+color.slice(1)
  } else if (action) target+='?action='+action
  else if (isLocalResume(route)) target+='?local=1'
  else if (route.name==='ResumeEdit') target='/tools/resume/edit/'+route.params.id
  return {name:'Account',query:{continue:isResumeReturn(target)?target:'/tools/resume/mine'}}
}
