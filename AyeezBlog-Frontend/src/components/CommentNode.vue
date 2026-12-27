<script setup>
defineProps({
  node: { type: Object, required: true },
  depth: { type: Number, required: true },
  toHref: { type: Function, required: true },
  formatTime: { type: Function, required: true },
  displayPath: { type: Function, required: true },
  fallbackAvatar: { type: Function, required: true }
})
</script>

<template>
  <div class="node" :style="{ '--depth': depth }">
    <div class="node-row">
      <img class="node-avatar" :src="node.avatar || fallbackAvatar(node)" alt="" />
      <div class="node-body">
        <div class="node-top">
          <span class="node-nick">{{ node.nick || $t('匿名') }}</span>
          <span class="node-time">{{ formatTime(node.created, node.relativeTime) }}</span>
        </div>
        <div class="node-meta">
          <a class="node-link" :href="toHref(node.url)" target="_blank" rel="noopener">{{ displayPath(node.url) }}</a>
        </div>
        <div class="node-text">{{ node.commentText || '' }}</div>
      </div>
    </div>
    <div v-if="node.replies?.length" class="node-children">
      <CommentNode
        v-for="reply in node.replies"
        :key="reply.id"
        :node="reply"
        :depth="depth + 1"
        :to-href="toHref"
        :format-time="formatTime"
        :display-path="displayPath"
        :fallback-avatar="fallbackAvatar"
      />
    </div>
  </div>
</template>

<style scoped>
.node {
  padding: 8px 0;
  margin-left: min(calc(var(--depth, 0) * var(--indent-step, 16px)), 64px);
}

.node-row {
  display: flex;
  gap: 10px;
}

.node-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--rule);
  flex: 0 0 auto;
}

.node-body {
  flex: 1;
  overflow: hidden;
}

.node-top {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: baseline;
}

.node-nick {
  font-weight: 700;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 70%;
}

.node-time {
  font-size: 12px;
  color: var(--quiet);
  white-space: nowrap;
}

.node-meta {
  margin-top: 2px;
}

.node-link {
  font-size: 12px;
  color: var(--note);
  text-decoration: none;
  display: block;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.node-link:hover {
  text-decoration: underline;
}

.node-text {
  margin-top: 6px;
  font-size: 13px;
  color: var(--quiet);
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
}

.node-children {
  margin-top: 6px;
  padding-left: 10px;
  border-left: 2px solid var(--rule);
}

@media (max-width: 520px) {
  .node-top {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .node-nick {
    max-width: 100%;
  }

  .node-children {
    padding-left: 8px;
  }

  .node {
    margin-left: min(calc(var(--depth, 0) * var(--indent-step, 12px)), 36px);
  }
}
</style>
