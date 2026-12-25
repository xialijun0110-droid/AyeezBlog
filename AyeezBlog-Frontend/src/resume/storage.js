import { center } from '@/center/member'
import { toRaw } from 'vue'
import { updateFavorites } from './catalog'

export const remote = (path='',data) => center('resumes'+path,data)
let connection
function openLocal() {
  if (!connection) connection=new Promise((resolve,reject)=>{
    const req=indexedDB.open('xia-resume-local',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(new Error('此浏览器无法访问本机数据'))
  })
  return connection
}

// 仅兼容历史草稿与本机模板收藏，不再往浏览器写入新简历。
async function local(key,change) {
  const db=await openLocal()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts',change?'readwrite':'readonly')
    const store=tx.objectStore('drafts')
    const req=key?store.get(key):store.getAll()
    let result
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(new Error('本地保存失败，请检查浏览器存储空间'))
    req.onsuccess=()=>{
      result=req.result
      if (!change) return
      try {
        result=change(result)
        if (result) store.put(result,key)
        else store.delete(key)
      } catch(e) { reject(e);tx.abort() }
    }
  })
}

function localFavorite(template,on,color) {
  return local('_favorites',value=>updateFavorites(value,template,on,color))
}

export function repository(uid,legacy=false) {
  // 访客可收藏模板，但不能读取本机草稿。历史草稿只允许查看、转存和管理回收站。
  if(!Number.isSafeInteger(uid) || uid<=0) return {
    cloud:false,
    async list(){
      const saved=await local('_favorites')
      return {items:[],favorites:saved?.favorites||[],favoriteColors:saved?.favoriteColors||{}}
    },
    favorite:localFavorite,
  }
  if(legacy) return {
    cloud:false,
    async get(id){
      const entry=await local(id)
      if(!entry?.document || entry.trashed) throw new Error('未找到本机草稿，请检查当前浏览器')
      return entry
    },
    async list(){
      const data=await local()
      const items=data.filter(e=>e.document).map(({document:d,id,updated,version,trashed})=>
        ({id,updated,version,trashed,title:d.title,template:d.layout.template,snippet:d.body.slice(0,1100),pages:d.pages}))
      return {items:items.sort((a,b)=>b.updated-a.updated),favorites:[]}
    },
    async move({id,version},action){
      return local(id,old=>{
        if(!old || old.version!==version || !!old.trashed!==(action!=='trash')) throw new Error('简历状态已改变，请刷新列表')
        if(action==='delete') return
        return {...old,version:version+1,trashed:action==='trash',updated:Date.now()/1000}
      })
    },
  }
  return {
    cloud:true,
    list:()=>remote(),
    get:id=>remote('/get?id='+encodeURIComponent(id)),
    favorite:(template,on,color)=>remote('/favorite',{template,on,color}),
    move:({id,version},action)=>remote('/move',{id,version,action}),
    history:(id,version)=>remote('/history?id='+encodeURIComponent(id)+(version?'&version='+version:'')),
    async save(id,version,doc,checkpoint=false){
      const document=JSON.parse(JSON.stringify(toRaw(doc)))
      if(!document.title.trim()||document.title.length>80) throw new Error('简历名称应为 1–80 字')
      if(document.body.length>60000) throw new Error('正文最多 60000 字')
      return remote('/save',{id,version,document,checkpoint,uid})
    },
  }
}
