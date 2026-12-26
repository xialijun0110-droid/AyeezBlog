import { onBeforeUnmount, ref } from 'vue'

async function readFrame(stream, signal) {
  const video = document.createElement('video')
  const canvas = document.createElement('canvas')
  const track = stream.getVideoTracks()[0]
  let timer
  try {
    if (signal.aborted) return
    if (track?.getSettings().displaySurface !== 'browser') {
      throw new Error('请选择网页标签页。如果浏览器不支持，请导入截图。')
    }
    video.muted = true
    video.playsInline = true
    await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('未获取到画面，请重新选择标签页。'))
      timer = setTimeout(fail, 8000)
      signal.onabort = track.onended = video.onerror = fail
      video.onloadeddata = resolve
      video.srcObject = stream
      video.play().catch(fail)
    })
    if (signal.aborted) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
  } finally {
    // 取到一帧即停，编码图片和后续标注都不需要继续共享。
    stream.getTracks().forEach(item => item.stop())
    video.srcObject = null
    signal.onabort = null
    clearTimeout(timer)
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('未获取到画面，请导入截图。')
  return new File([blob], 'siteping.png', { type: blob.type })
}

export function useTabCapture() {
  const canCapture = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia
  const capturing = ref(false)
  let current

  function cancel() {
    current?.abort()
    current = null
    capturing.value = false
  }
  onBeforeUnmount(cancel)

  async function capture() {
    if (current || !canCapture) return
    const request = new AbortController()
    current = request
    capturing.value = true
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: false, video: { displaySurface: 'browser' }, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude'
      })
      // 切换网站时浏览器选择器可能仍开着，迟到的流也必须释放。
      const file = await readFrame(stream, request.signal)
      if (!request.signal.aborted) return file
    } catch (e) {
      if (request.signal.aborted) return
      if (e.name === 'NotAllowedError') throw new Error('未共享标签页，也可以直接导入截图。')
      if (e.name === 'Error') throw e
      throw new Error('无法读取标签页，请重新选择或导入截图。')
    } finally {
      if (current === request) cancel()
    }
  }
  return { canCapture, capturing, capture, cancel }
}
