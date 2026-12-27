import test from 'node:test'
import assert from 'node:assert/strict'
import { createSkillTopicLookup } from '../src/utils/authorProfile.js'
import { publications, topicCounts } from '../src/utils/publications.js'

test('技能优先按主题原名跳转，大小写不唯一时不猜测', () => {
  const find = createSkillTopicLookup(topicCounts(publications([
    { tags: ['Java', 'Redis'] }, { tags: ['JAVA'] }, { tags: ['JAVA'] },
  ])))
  assert.deepEqual(find('Java'), { name: 'Java', count: 1 })
  assert.deepEqual(find('JAVA'), { name: 'JAVA', count: 2 })
  assert.equal(find('java'), null)
  assert.deepEqual(find('REDIS'), { name: 'Redis', count: 1 })
  assert.equal(find('JavaScript'), null)
})

test('别名只跳一个真实的归档主题，篇数排除草稿并去掉同一篇的重复标签', () => {
  const posts = publications([
    { category: 'Vue 3', tags: ['Vue 3', 'SpringBoot'] },
    { tags: ['Vue 3', 'Vue.js'] },
    { tags: ['Vue.js', 'SpringBoot'] },
    { tags: ['Vue 3'], editing: true },
  ])
  const find = createSkillTopicLookup(topicCounts(posts))
  assert.deepEqual(find('Vue'), { name: 'Vue 3', count: 2 })
  assert.deepEqual(find('Vue.js'), { name: 'Vue.js', count: 2 })
  assert.deepEqual(find('Spring Boot'), { name: 'SpringBoot', count: 2 })
  for (const skill of ['Vue', 'Vue.js', 'Spring Boot']) {
    const topic = find(skill)
    assert.equal(topic.count, posts.filter(post => post.topics.includes(topic.name)).length)
  }
})

test('仅匹配明确别名，空清单和不相关技术不生成入口', () => {
  const find = createSkillTopicLookup(topicCounts(publications([
    { tags: ['Vue.js', 'Spring', 'TypeScript', 'MyBatis-Plus'] },
  ])))
  assert.equal(find('Vue').name, 'Vue.js')
  assert.equal(find('ts').name, 'TypeScript')
  assert.equal(find('Spring Boot'), null)
  assert.equal(find('MyBatis'), null)
  assert.equal(createSkillTopicLookup([])('Vue'), null)
})
