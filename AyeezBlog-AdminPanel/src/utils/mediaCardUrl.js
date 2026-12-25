// 只给文件中心的原图地址选择缩略图，外链、签名参数和预览原图保持不变。
export function mediaCardUrl(src) {
  return /^\/api\/media\/images\/[\w-]+$/.test(src) ? src + '?size=card' : src
}
