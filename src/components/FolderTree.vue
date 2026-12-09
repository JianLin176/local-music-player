<template>
  <div class="tree">
    <div v-for="node in nodes" :key="node.key">
      <div
        class="tree-row"
        :class="{ active: isActive(node) }"
        :style="{ paddingLeft: 8 + level * 14 + 'px' }"
        @click="onSelect(node)"
      >
        <button v-if="node.children.length" class="caret" :class="{ open: isOpen(node) }" @click.stop="toggle(node)">
          <svg viewBox="0 0 24 24" width="12" height="12"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <span v-else class="caret-placeholder"></span>

        <svg class="folder-icon" viewBox="0 0 24 24" width="15" height="15"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>

        <span class="tree-name ellipsis">{{ node.name }}</span>
        <span class="tree-count">{{ node.count }}</span>

        <button v-if="level === 0" class="tree-action" title="重新扫描" @click.stop="onScan(node)">
          <svg viewBox="0 0 24 24" width="13" height="13"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button v-if="level === 0" class="tree-action" title="移除该音乐库" @click.stop="onRemove(node)">
          <svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>

      <FolderTree
        v-if="node.children.length && isOpen(node)"
        :nodes="node.children"
        :level="level + 1"
      />
    </div>
  </div>
</template>

<script>
import { state, selectDir, startScan, removeRoot, toast } from '../store/player.js'

export default {
  name: 'FolderTree',
  props: {
    nodes: { type: Array, default: () => [] },
    level: { type: Number, default: 0 }
  },
  setup() {
    function isOpen(node) {
      return !!state.expanded[node.key]
    }
    function toggle(node) {
      state.expanded[node.key] = !state.expanded[node.key]
    }
    function isActive(node) {
      return state.selection.kind === 'dir' && state.selection.dir === node.path
    }
    function onSelect(node) {
      if (node.children.length && !isOpen(node)) {
        state.expanded[node.key] = true
      }
      selectDir(node)
    }
    function onScan(node) {
      if (state.scan.running) {
        toast('已有扫描任务在进行')
        return
      }
      startScan({ id: node.rootId })
    }
    function onRemove(node) {
      const ok = window.confirm('确定移除音乐库「' + node.name + '」吗？只会移除记录，不会删除磁盘文件。')
      if (ok) removeRoot(node.rootId)
    }
    return { state, isOpen, toggle, isActive, onSelect, onScan, onRemove }
  }
}
</script>

<style scoped>
.tree-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-right: 8px;
  height: 32px;
  border-radius: 7px;
  cursor: pointer;
  color: var(--text-dim);
  user-select: none;
}

.tree-row:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.tree-row.active {
  background: var(--accent-soft);
  color: var(--text);
}

.caret {
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
  transition: transform 0.15s;
}

.caret.open {
  transform: rotate(90deg);
}

.caret-placeholder {
  width: 16px;
}

.folder-icon {
  color: var(--text-faint);
  flex: 0 0 auto;
}

.tree-row.active .folder-icon {
  color: var(--accent);
}

.tree-name {
  flex: 1;
  min-width: 0;
}

.tree-count {
  font-size: 12px;
  color: var(--text-faint);
  flex: 0 0 auto;
}

.tree-action {
  display: none;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  color: var(--text-dim);
  border-radius: 6px;
}

.tree-row:hover .tree-action {
  display: inline-flex;
}

.tree-action:hover {
  background: #2a333e;
  color: var(--text);
}
</style>
