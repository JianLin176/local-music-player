<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal" style="width: 380px">
      <div class="modal-head">添加到播放列表</div>
      <div class="modal-body">
        <div class="add-new">
          <input
            v-model="newName"
            class="text-input"
            placeholder="新建播放列表并添加"
            maxlength="60"
            @keyup.enter="createAndAdd"
          />
          <button class="btn primary" @click="createAndAdd">新建</button>
        </div>
        <div class="pl-list">
          <button v-for="p in lists" :key="p.id" class="pl-row" @click="add(p.id)">
            <span class="ellipsis">{{ p.name }}</span>
            <span class="pl-count">{{ p.trackCount }}</span>
          </button>
          <div v-if="!lists.length" class="side-empty">暂无自定义播放列表</div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, watch } from 'vue'
import { state, addToPlaylist, createPlaylist, toast } from '../store/player.js'

export default {
  name: 'AddToPlaylistDialog',
  props: {
    visible: { type: Boolean, default: false },
    track: { type: Object, default: null }
  },
  emits: ['update:visible'],
  setup(props, ctx) {
    const newName = ref('')
    const lists = computed(() => state.playlists.filter((p) => p.type !== 'favorites'))

    watch(
      () => props.visible,
      (v) => {
        if (v) newName.value = ''
      }
    )

    function close() {
      ctx.emit('update:visible', false)
    }

    async function add(playlistId) {
      if (!props.track) return
      try {
        await addToPlaylist(playlistId, [props.track.id])
        toast('已添加')
        close()
      } catch (e) {
        toast(e.message)
      }
    }

    async function createAndAdd() {
      const val = newName.value.trim()
      if (!val || !props.track) return
      try {
        const p = await createPlaylist(val)
        await addToPlaylist(p.id, [props.track.id])
        toast('已创建并添加')
        close()
      } catch (e) {
        toast(e.message)
      }
    }

    return { newName, lists, close, add, createAndAdd }
  }
}
</script>

<style scoped>
.add-new {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.pl-list {
  max-height: 260px;
  overflow: auto;
}

.pl-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--text-dim);
  text-align: left;
}

.pl-row:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.pl-row .ellipsis {
  flex: 1;
  min-width: 0;
}

.pl-count {
  font-size: 12px;
  color: var(--text-faint);
}
</style>
