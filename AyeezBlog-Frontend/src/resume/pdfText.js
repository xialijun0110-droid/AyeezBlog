// 在兼容版补齐主线程 API 之前判定一次，后续导入不能误选没有这些补丁的现代 worker。
const modern = [
  globalThis.Iterator?.prototype?.filter, Promise.try, Promise.withResolvers, URL.parse,
  Map.prototype.getOrInsertComputed, WeakMap.prototype.getOrInsertComputed, Math.sumPrecise,
  Uint8Array.fromBase64, Uint8Array.prototype.toHex, Set.prototype.intersection, globalThis.Response?.prototype?.bytes
].every(api => typeof api === 'function')

// 主模块和 Worker 分开下载、编译。Worker 启动失败时仍由 PDF.js 兼容处理。
async function loadEngine(signal){
  const api=modern ? import('./pdfModern.js') : import('./pdfLegacy.js')
  const base=new URL(import.meta.env.BASE_URL+import.meta.env.PDF_RESOURCE_PATH,document.baseURI).href
  const url=modern
    ? new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url)
    : new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs',import.meta.url)
  let port
  try{
    port=new Worker(url,{type:'module'})
  }catch{
    return {getDocument:(await api).getDocument,base}
  }
  // PDF.js 会主动发出启动通知。等待就绪再绑定端口，避免向启动失败的线程发送文档。
  let cancel
  const started=new Promise((resolve,reject)=>{
    port.onmessage=()=>resolve(true)
    port.onerror=port.onmessageerror=()=>resolve(false)
    cancel=()=>reject(signal.reason)
  })
  signal.addEventListener('abort',cancel,{once:true})
  try{
    const [{getDocument,PDFWorker},ok]=await Promise.all([api,started])
    if(!ok){
      port.terminate()
      return {getDocument,base}
    }
    const worker=new PDFWorker({port})
    return {getDocument,base,worker,close(){worker.destroy();port.terminate()}}
  }catch(error){
    port.terminate()
    throw error
  }finally{
    signal.removeEventListener('abort',cancel)
    port.onmessage=port.onerror=port.onmessageerror=null
  }
}

// 每个弹窗持有一个线程。文件内容不缓存，关闭时等正在使用的文档清理完再销毁线程。
export function createPdfReader(load=loadEngine){
  const controller=new AbortController()
  const {signal}=controller
  let engine,session,active=0
  function release(){
    if(signal.aborted && !active){
      session?.close?.()
      session=engine=null
    }
  }
  async function start(){
    try{
      session=await load(signal)
      release()
      return session
    }catch(error){
      engine=null
      throw error
    }
  }
  return {
    async read(file,onProgress){
      if(signal.aborted) throw Error('导入已关闭')
      active++
      try{
        engine??=start()
        const [api,buffer]=await Promise.all([engine,file.arrayBuffer()])
        if(signal.aborted) throw Error('导入已关闭')
        return await extractPdf(new Uint8Array(buffer),api,signal,onProgress)
      }finally{active--;release()}
    },
    close(){controller.abort();release()}
  }
}

async function readPage(pdf,i,signal){
  const page=await pdf.getPage(i)
  let text='',last
  function append(items){
    for(const part of items){
      if(typeof part.str!=='string') continue
      const x=part.transform[4],y=part.transform[5]
      if(last && (last.hasEOL || Math.abs(y-last.transform[5])>Math.max(2,part.height*.5))) text+='\n'
      else if(last && x-last.transform[4]-last.width>Math.max(1,part.height*.16)) text+=' '
      text+=part.str
      last=part
    }
  }
  try{
    if(signal.aborted) throw signal.reason
    // 直接消费 PDF.js 输出的文字块，省去聚合整页样式和文本数组。跨块仍按上一项的位置判断换行。
    if(page.streamTextContent && !page.isPureXfa){
      const reader=page.streamTextContent().getReader()
      try{
        while(true){
          const {done,value}=await reader.read()
          if(signal.aborted) throw signal.reason
          if(done) break
          append(value.items)
        }
      }catch(error){
        await reader.cancel(error)
        throw error
      }finally{reader.releaseLock()}
    }else{
      const {items}=await page.getTextContent()
      if(signal.aborted) throw signal.reason
      append(items)
    }
    // 部分导出器会把常用汉字编码为康熙部首，导致“项目经历”等标题无法识别。
    return text.replace(/[\u2f00-\u2fd5\ufb00-\ufb06]/g,c=>c.normalize('NFKC'))
  }finally{page.cleanup()}
}

async function extractPdf(bytes,{getDocument,worker,base},signal,onProgress){
  // Worker 直接按需读取同源资源，避免每个中文字表都往返主线程。只提取文字，不启动页面渲染。
  const task=getDocument({
    data:bytes, worker, cMapUrl:base+'cmaps/', standardFontDataUrl:base+'standard_fonts/',
    useWorkerFetch:true, useSystemFonts:true, disableWorkerRendering:true, disableFontFace:true, useWasm:false
  })
  const limitError=Error('PDF 最多支持 30 页')
  try{
    const pdf=await task.promise
    if(pdf.numPages>30) throw limitError
    const pages=new Array(pdf.numPages)
    let next=1,done=0,stopped=false
    // 有限并发复用文档的字体缓存，按页码写回。出错后等在途页面释放再销毁文档。
    async function readNext(){
      try{
        while(next<=pdf.numPages && !stopped){
          if(signal.aborted) throw signal.reason
          const i=next++
          pages[i-1]=await readPage(pdf,i,signal)
          if(!stopped) onProgress?.(++done,pdf.numPages)
        }
      }catch(error){
        stopped=true
        throw error
      }
    }
    const results=await Promise.allSettled(Array.from({length:Math.min(2,pdf.numPages)},readNext))
    const failed=results.find(result=>result.status==='rejected')
    if(failed) throw failed.reason
    return pages
  }catch(e){
    if(signal.aborted) throw signal.reason
    if(e.name==='PasswordException') throw Error('请先解除 PDF 密码保护再导入')
    if(e===limitError) throw e
    throw Error('PDF 解析失败，请检查文件或另存为文本后重试',{cause:e})
  }finally{await task.destroy()}
}
