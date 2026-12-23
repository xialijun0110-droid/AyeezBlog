import { api } from './authRequest.js'

export async function passkey(kind, fields = {}) {
  const add = kind === 'add'
  const parse = add ? 'parseCreationOptionsFromJSON' : 'parseRequestOptionsFromJSON'
  if (
    !window.isSecureContext ||
    !window.PublicKeyCredential?.[parse] ||
    !PublicKeyCredential.prototype.toJSON
  )
    throw Error('当前浏览器不支持通行密钥。请使用新版浏览器，通过 HTTPS 或 localhost 访问。')
  const { ticket, options } = await api('center/keys/start', { kind, ...fields })
  try {
    const publicKey = PublicKeyCredential[parse](JSON.parse(options).publicKey)
    const credential = await navigator.credentials[add ? 'create' : 'get']({ publicKey })
    if (!credential) throw Error('未选择通行密钥')
    return await api('center/keys/finish', {
      ticket,
      label: fields.label,
      admin: fields.admin,
      credential: JSON.stringify(credential.toJSON()),
    })
  } catch (err) {
    if (err.name === 'NotAllowedError') throw Error('设备验证已取消或超时')
    if (err.name === 'InvalidStateError') throw Error('这台设备已有通行密钥')
    throw err
  }
}
