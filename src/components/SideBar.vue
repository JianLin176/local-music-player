<template>
  <aside class="sidebar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span class="brand-name">我的音乐</span>
    </div>

    <div class="side-scroll">
      <button class="nav-item" :class="{ active: isFavActive }" @click="openFavorites">
        <svg class="nav-icon" viewBox="0 0 24 24" width="16" height="16"><path d="M12 20s-7-4.35-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.65 12 20 12 20z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
        <span class="nav-name">我的喜欢</span>
        <span class="nav-count">{{ favorites.trackCount }}</span>
      </button>

      <div class="group">
        <div class="group-head">
          <span>音乐库</span>
          <button class="icon-btn small" title="添加音乐文件夹" @click="showDirPicker = true">
            <svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
        <FolderTree v-if="state.tree.length" :nodes="state.tree" :level="0" />
        <div v-else class="side-empty">还没有音乐库<br />点击 + 添加文件夹</div>
      </div>

      <div class="group">
        <div class="group-head">
          <span>播放列表</span>
          <button class="icon-btn small" title="新建播放列表" @click="openCreate">
            <svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
        <div
          v-for="p in customPlaylists"
          :key="p.id"
          class="nav-item"
          :class="{ active: isActive(p) }"
          @click="selectPlaylist(p)"
        >
          <svg class="nav-icon" viewBox="0 0 24 24" width="16" height="16"><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          <span class="nav-name ellipsis">{{ p.name }}</span>
          <span class="nav-count">{{ p.trackCount }}</span>
          <span class="item-actions">
            <button class="mini" title="重命名" @click.stop="openRename(p)">
              <svg viewBox="0 0 24 24" width="13" height="13"><path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
            </button>
            <button class="mini" title="删除" @click.stop="openDelete(p)">
              <svg viewBox="0 0 24 24" width="13" height="13"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </span>
        </div>
        <div v-if="!customPlaylists.length" class="side-empty">暂无播放列表</div>
      </div>
    </div>

    <div v-if="state.scan.running" class="scan-bar">
      <div class="scan-text">
        <span>正在扫描 {{ state.scan.done }} / {{ state.scan.total }}</span>
        <span>{{ scanPercent }}%</span>
      </div>
      <div class="scan-track"><div class="scan-fill" :style="{ width: scanPercent + '%' }"></div></div>
    </div>

    <DirPickerDialog v-model:visible="showDirPicker" @chosen="onChosen" />
    <PlaylistDialog
      v-model:visible="dlgVisible"
      :mode="dlgMode"
      :initial-name="dlgName"
      @submit="onSubmit"
    />
  </aside>
</template>

<script>
import { computed, ref } from 'vue'
import {
  state,
  selectPlaylist,
  createPlaylist,
  renamePlaylist,
  deletePlaylist,
  addRoot,
  toast
} from '../store/player.js'
import FolderTree from './FolderTree.vue'
import PlaylistDialog from './PlaylistDialog.vue'
import DirPickerDialog from './DirPickerDialog.vue'

export default {
  name: 'SideBar',
  components: { FolderTree, PlaylistDialog, DirPickerDialog },
  setup() {
    const showDirPicker = ref(false)
    const dlgVisible = ref(false)
    const dlgMode = ref('create')
    const dlgName = ref('')
    const dlgTarget = ref(null)

    const favorites = computed(() => {
      for (const p of state.playlists) {
        if (p.type === 'favorites') return p
      }
      return { id: 0, name: '我的喜欢', trackCount: 0 }
    })

    const customPlaylists = computed(() => state.playlists.filter((p) => p.type !== 'favorites'))

    const isFavActive = computed(() => {
      if (!favorites.value.id) return false
      return state.selection.kind === 'playlist' && state.selection.playlistId === favorites.value.id
    })

    function openFavorites() {
      if (favorites.value.id) selectPlaylist(favorites.value)
    }

    function isActive(p) {
      return state.selection.kind === 'playlist' && state.selection.playlistId === p.id
    }

    function openCreate() {
      dlgMode.value = 'create'
      dlgName.value = ''
      dlgTarget.value = null
      dlgVisible.value = true
    }

    function openRename(p) {
      dlgMode.value = 'rename'
      dlgName.value = p.name
      dlgTarget.value = p
      dlgVisible.value = true
    }

    function openDelete(p) {
      dlgMode.value = 'delete'
      dlgName.value = p.name
      dlgTarget.value = p
      dlgVisible.value = true
    }

    async function onSubmit(val) {
      try {
        if (dlgMode.value === 'create') {
          const p = await createPlaylist(val)
          dlgVisible.value = false
          await selectPlaylist(p)
        } else if (dlgMode.value === 'rename') {
          await renamePlaylist(dlgTarget.value.id, val)
          dlgVisible.value = false
        } else {
          await deletePlaylist(dlgTarget.value.id)
          dlgVisible.value = false
        }
      } catch (e) {
        toast(e.message)
      }
    }

    async function onChosen(path) {
      try {
        await addRoot(path)
        toast('已添加，正在扫描…')
      } catch (e) {
        toast(e.message)
      }
    }

    const scanPercent = computed(() => {
      if (!state.scan.total) return 0
      return Math.round((state.scan.done / state.scan.total) * 100)
    })

    return {
      state,
      favorites,
      customPlaylists,
      isFavActive,
      openFavorites,
      isActive,
      openCreate,
      openRename,
      openDelete,
      onSubmit,
      onChosen,
      showDirPicker,
      dlgVisible,
      dlgMode,
      dlgName,
      scanPercent
    }
  }
}
</script>

<style scoped>
.sidebar {
  width: 262px;
  flex: 0 0 262px;
  background: var(--bg-soft);
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 18px 18px 14px;
}

.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 12px var(--accent);
}

.brand-name {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.5px;
}

.side-scroll {
  flex: 1;
  overflow: auto;
  padding: 0 10px 16px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--text-dim);
  text-align: left;
}

.nav-item:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.nav-item.active {
  background: var(--accent-soft);
  color: var(--text);
}

.nav-icon {
  flex: 0 0 auto;
  color: var(--text-faint);
}

.nav-item.active .nav-icon {
  color: var(--accent);
}

.nav-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-count {
  font-size: 12px;
  color: var(--text-faint);
}

.item-actions {
  display: none;
  gap: 2px;
}

.nav-item:hover .item-actions {
  display: inline-flex;
}

.nav-item:hover .nav-count {
  display: none;
}

.mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--text-dim);
}

.mini:hover {
  background: #2a333e;
  color: var(--text);
}

.group {
  margin-top: 18px;
}

.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px 6px;
  font-size: 12px;
  color: var(--text-faint);
  letter-spacing: 0.5px;
}

.icon-btn.small {
  width: 24px;
  height: 24px;
}

.side-empty {
  padding: 14px 12px;
  font-size: 12px;
  color: var(--text-faint);
  line-height: 1.8;
  text-align: center;
}

.scan-bar {
  padding: 10px 16px 14px;
  border-top: 1px solid var(--line);
}

.scan-text {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-dim);
  margin-bottom: 6px;
}

.scan-track {
  height: 4px;
  border-radius: 4px;
  background: var(--bg-raise);
  overflow: hidden;
}

.scan-fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.3s;
}
</style>
