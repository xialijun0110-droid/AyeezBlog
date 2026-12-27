import { blank } from './templates.ts'
import { createPdfReader } from './pdfText.js'

const sections=/^(?:基本信息|个人信息|联系方式|求职意向|个人简介|自我介绍|个人优势|自我评价|教育背景|教育经历|学历|工作经[历验]|实习经[历验]|项目经[历验]|项目介绍|专业技能|技术[栈能力]+|职业技能|技能特长|校园经历|荣誉奖项|获奖经历|资格证书|兴趣爱好|education|(?:work |professional )?experience|projects?|skills|summary|certifications|awards)$/i

// 仅推断明确的标题和列表，双栏、表格的文字顺序由用户在保存前核对。
export function toMarkdown(text){
  const lines=text.replace(/\r\n?/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean)
  return lines.map((line,i)=>{
    const label=line.replace(/[：:]$/,'').replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g,'$1')
    if(sections.test(label)) return (i?'\n':'')+'## '+label+'\n'
    if(!i && line.length<=48 && !/^#|@|https?:|[0-9]{5}/.test(line)) return '# '+line+'\n'
    return line.replace(/^[•●▪◆·◦]\s*/,'- ')
  }).join('\n').replace(/\n{3,}/g,'\n\n').trim()
}

async function readPdf(file,pdfReader,onProgress){
  // 弹窗传入的读取器会复用到下次导入，仅释放本次临时创建的读取器。
  const reader=pdfReader??createPdfReader()
  const pages=await reader.read(file,onProgress).finally(()=>{if(!pdfReader) reader.close()})
  const warning=pages.some(s=>!s.trim()) ? '部分页面没有提取到文字，请核对扫描页或图片。' : ''
  return {body:toMarkdown(pages.join('\n')),warning}
}

async function readWord(file){
  const {extractWord}=await import('./wordText.js')
  return {body:toMarkdown(extractWord(new Uint8Array(await file.arrayBuffer())))}
}

async function readMarkdown(file){
  return {body:(await file.text()).replace(/\r\n?/g,'\n')}
}

async function readTxt(file){
  const {body}=await readMarkdown(file)
  return {body:/^#{1,3}\s/m.test(body) ? body : toMarkdown(body)}
}

const documentLimit={maxBytes:10*1024*1024,sizeError:'PDF 和 Word 不能超过 10 MB'}
const textLimit={maxBytes:250000,sizeError:'Markdown 和 TXT 不能超过 250 KB'}

// 将格式对应的解析策略和大小限制一起选择，校验通过后才读取文件。
function createImporter(extension){
  switch(extension){
    case 'pdf': return {...documentLimit,read:readPdf}
    case 'docx': return {...documentLimit,read:readWord}
    case 'md':
    case 'markdown': return {...textLimit,read:readMarkdown}
    case 'txt': return {...textLimit,read:readTxt}
    default: throw Error('支持 PDF、Word（.docx）、Markdown 和 TXT，旧版 .doc 请先另存为 .docx')
  }
}

export async function readResume(file,pdfReader,onProgress){
  const {read,maxBytes,sizeError}=createImporter(file.name.split('.').pop().toLowerCase())
  if(file.size>maxBytes) throw Error(sizeError)
  const {body,warning=''}=await read(file,pdfReader,onProgress)
  if(!body.trim()) throw Error('没有提取到文字，请选择可复制文字的文件。扫描件请先做文字识别。')
  if(body.includes('\0') || body.includes('\ufffd')) throw Error('存在无法识别的字符，请检查文件或转为 UTF-8 文本再导入')
  if(body.length>60000) throw Error('提取后的正文超过 60000 字，请精简后重试')
  // 与输入框的 80 个 UTF-16 单位限制一致，截断时不保留半个代理对。
  const title=file.name.replace(/\.[^.]+$/,'').trim().slice(0,80).replace(/[\uD800-\uDBFF]$/,'')||'导入的简历'
  return {doc:blank('minimal',body,title),warning}
}
