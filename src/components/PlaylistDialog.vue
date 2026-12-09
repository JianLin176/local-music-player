<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal" style="width: 400px">
      <div class="modal-head">{{ headText }}</div>
      <div class="modal-body">
        <p v-if="mode === 'delete'" class="confirm-text">
          确定删除播放列表「{{ initialName }}」吗？此操作不可恢复。
        </p>
        <input
          v-else
          ref="inputRef"
          v-model="name"
          class="text-input"
          :placeholder="mode === 'create' ? '输入新播放列表名称' : '输入新的名称'"
          maxlength="60"
          @keyup.enter="submit"
        />
      </div>
      <div class="modal-foot">
        <button class="btn" @click="close">取消</button>
        <button class="btn" :class="mode === 'delete' ? 'danger' : 'primary'" @click="submit">
          {{ mode === 'delete' ? '删除' : '确定' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch, nextTick } from 'vue'

export default {
  name: 'PlaylistDialog',
  props: {
    visible: { type: Boolean, default: false },
    mode: { type: String, default: 'create' },
    initialName: { type: String, default: '' }
  },
  emits: ['update:visible', 'submit'],
  setup(props, ctx) {
    const name = ref('')
    const inputRef = ref(null)

    const headText = computed(() => {
      if (props.mode === 'create') return '新建播放列表'
      if (props.mode === 'rename') return '重命名播放列表'
      return '删除播放列表'
    })

    watch(
      () => props.visible,
      (v) => {
        if (v) {
          name.value = props.mode === 'rename' ? props.initialName : ''
          nextTick(() => {
            if (inputRef.value) inputRef.value.focus()
          })
        }
      }
    )

    function close() {
      ctx.emit('update:visible', false)
    }

    function submit() {
      if (props.mode === 'delete') {
        ctx.emit('submit', '')
        return
      }
      const val = name.value.trim()
      if (!val) return
      ctx.emit('submit', val)
    }

    return { name, inputRef, headText, close, submit }
  }
}
</script>

<style scoped>
.confirm-text {
  margin: 0;
  line-height: 1.7;
  color: var(--text-dim);
}
</style>
