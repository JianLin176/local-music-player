<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal" style="width: 560px">
      <div class="modal-head">添加音乐文件夹</div>
      <div class="modal-body">
        <div class="picker-path">
          <button class="icon-btn" :disabled="!parent" title="上一级" @click="go(parent)">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <input
            v-model="pathInput"
            class="text-input"
            placeholder="输入或选择目录路径"
            @keyup.enter="go(pathInput)"
          />
        </div>

        <div class="picker-list">
          <button v-for="d in dirs" :key="d.path" class="picker-row" @click="go(d.path)">
            <svg class="p-icon" viewBox="0 0 24 24" width="15" height="15"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
            <span class="ellipsis">{{ d.name }}</span>
            <span class="p-chev">›</span>
          </button>
          <div v-if="loading" class="side-empty">读取中…</div>
          <div v-else-if="!dirs.length" class="side-empty">此目录下没有子文件夹</div>
        </div>
        <div v-if="error" class="picker-error">{{ error }}</div>
      </div>
      <div class="modal-foot">
        <span class="picker-current ellipsis" :title="currentPath">{{ currentPath || '请选择目录' }}</span>
        <button class="btn" @click="close">取消</button>
        <button class="btn primary" :disabled="!currentPath" @click="choose">添加此文件夹</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, watch } from 'vue'
import api from '../api'

export default {
  name: 'DirPickerDialog',
  props: {
    visible: { type: Boolean, default: false }
  },
  emits: ['update:visible', 'chosen'],
  setup(props, ctx) {
    const currentPath = ref('')
    const pathInput = ref('')
    const parent = ref('')
    const dirs = ref([])
    const loading = ref(false)
    const error = ref('')

    async function go(p) {
      error.value = ''
      loading.value = true
      try {
        const res = await api.fsList(p || '')
        currentPath.value = res.path
        pathInput.value = res.path
        parent.value = res.parent || ''
        dirs.value = res.dirs
      } catch (e) {
        error.value = e.message
      } finally {
        loading.value = false
      }
    }

    watch(
      () => props.visible,
      (v) => {
        if (v) go('')
      }
    )

    function close() {
      ctx.emit('update:visible', false)
    }

    function choose() {
      if (!currentPath.value) return
      ctx.emit('chosen', currentPath.value)
      close()
    }

    return { currentPath, pathInput, parent, dirs, loading, error, go, close, choose }
  }
}
</script>

<style scoped>
.picker-path {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.picker-list {
  height: 300px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  padding: 6px;
}

.picker-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  color: var(--text-dim);
  text-align: left;
}

.picker-row:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.p-icon {
  color: var(--text-faint);
  flex: 0 0 auto;
}

.picker-row span.ellipsis {
  flex: 1;
  min-width: 0;
}

.p-chev {
  color: var(--text-faint);
}

.picker-current {
  flex: 1;
  font-size: 12px;
  color: var(--text-faint);
  margin-right: 8px;
}

.picker-error {
  margin-top: 8px;
  font-size: 12px;
  color: var(--danger);
}
</style>
