import { t } from '../i18n/index.js'
// 站内公开链接只接受服务端分配的标识，旧版用户名和缺失的 ID 都不生成链接。
export const isPublicId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
export const home = id => isPublicId(id) ? '/u/' + id : ''

export function publicName(nickname, username) {
  const name = nickname?.trim()
  if (!name || (username && name.replace(/^@/, '').toLowerCase() === username.trim().toLowerCase())) return t('用户')
  return name
}

export function commentAuthor(comment, member) {
  // 只在本人身份仍与评论匹配时使用最新头像和昵称，不能因两个标识都为空而误匹配。
  if (Number(comment.mine) && isPublicId(comment.publicId) && member?.publicId === comment.publicId) {
    return { avatar: member.avatar, displayName: publicName(member.nickname, member.username) }
  }
  return { avatar: comment.avatar, displayName: publicName(comment.displayName, comment.username) }
}
