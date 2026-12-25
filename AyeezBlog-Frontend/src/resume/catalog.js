export const categories = [
  ['热门','prism/fire'],
  ['专业','prism/star'],
  ['程序员','prism/3d'],
  ['产品','prism/bulb'],
  ['运营','design/rocket'],
  ['通用','design/coffee-cup'],
]
export const topics = ['前端开发','后端开发','Java','Golang','C++','校招','实习','社招']

// 本机收藏和跨标签页同步使用相同的增删规则，旧收藏可以只有模板编号。
export function updateFavorites(state,id,on,color) {
  const ids=new Set(state?.favorites)
  const favoriteColors={...state?.favoriteColors}
  if(on){
    ids.add(id)
    if(typeof color==='string' && /^#[\da-f]{6}$/i.test(color)) favoriteColors[id]=color.toLowerCase()
  }else{
    ids.delete(id)
    delete favoriteColors[id]
  }
  return {favorites:[...ids],favoriteColors}
}

// 预览与列表使用同一组筛选条件。分享、登录只使用模板 ID。
export function readCatalogQuery(query) {
  const tag=value=>typeof value==='string' && value && value.length<=120 ? value : '全部'
  return {
    term:typeof query.q==='string' ? query.q.slice(0,60) : '',
    category:categories.find(([name])=>name===query.category)?.[0] || '热门',
    filters:{roles:tag(query.role),styles:tag(query.style)},
    favoritesOnly:query.favorites==='1',
    sort:query.sort==='name'?'名称排序':'默认排序',
  }
}

export function catalogQuery({term,category,filters,favoritesOnly,sort}) {
  const query={}
  if(term) query.q=term
  if(category!=='热门') query.category=category
  if(filters.roles!=='全部') query.role=filters.roles
  if(filters.styles!=='全部') query.style=filters.styles
  if(favoritesOnly) query.favorites='1'
  if(sort==='名称排序') query.sort='name'
  return query
}

export function matchesTemplate(t,category,term) {
  const roles=t.roles.split(' ')
  const devRoles=roles.filter(r=>['前端','后端','全栈','算法','Java','Golang','C++'].includes(r))
  const matchesCategory={
    热门:true,
    专业:t.styles.includes('商务') || roles.includes('社招'),
    程序员:devRoles.length>0,
    通用:/极简|简约|一页纸/.test(t.styles),
  }
  if(!matchesCategory[category] && !roles.includes(category) && !t.styles.split(' ').includes(category)) return false
  const index=[t.name,t.title,t.roles,t.styles,...devRoles.map(r=>r+'开发')].join(' ').toLowerCase()
  return term.trim().toLowerCase().split(/\s+/).every(word=>index.includes(word))
}
