import { Unzip, UnzipInflate } from 'fflate'

// 仅解压正文，忽略附件、嵌入对象和外部关系。按实际解压字节限制内存。
export function wordXml(bytes){
  let xml='',found=false,complete=false,size=0
  const decoder=new TextDecoder('utf-8',{fatal:true})
  const zip=new Unzip(entry=>{
    if(entry.name!=='word/document.xml') return
    if(found) throw Error('Word 文件中存在重复正文')
    found=true
    entry.ondata=(error,chunk,final)=>{
      if(error) throw error
      size+=chunk.length
      if(size>4*1024*1024) throw Error('Word 正文结构过大，请精简后重试')
      xml+=decoder.decode(chunk,{stream:!final})
      complete=final
    }
    entry.start()
  })
  zip.register(UnzipInflate)
  for(let i=0;i<bytes.length && !complete;i+=4096) zip.push(bytes.subarray(i,i+4096),i+4096>=bytes.length)
  if(!complete || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('无法读取 Word 正文')
  return xml
}

export function extractWord(bytes){
  let xml
  try { xml=wordXml(bytes) }
  catch { throw Error('无法读取 Word 正文，请检查文件是否完整、加密或过大') }
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.documentElement.localName!=='document' || doc.querySelector('parsererror')) throw Error('无效的 Word 文档')
  const ns=doc.documentElement.namespaceURI
  const lines=[]
  for(const p of doc.getElementsByTagNameNS(ns,'p')){
    let text=''
    function read(node){
      for(const el of node.children){
        if(el.namespaceURI===ns){
          if(['p','del','moveFrom'].includes(el.localName)) continue
          if(el.localName==='t') { text+=el.textContent; continue }
          if(el.localName==='br' || el.localName==='cr') text+='\n'
          if(el.localName==='tab') text+='  '
        }
        read(el)
      }
    }
    read(p)
    if(text.trim()) lines.push(text.trim())
  }
  return lines.join('\n')
}
