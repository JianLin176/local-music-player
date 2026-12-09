<template>
  <section class="content">
    <header class="toolbar">
      <div class="tb-left">
        <h2 class="tb-title ellipsis">{{ state.selection.name || '未选择' }}</h2>
        <span class="tb-sub">{{ filteredTracks.length }} 首</span>
      </div>

      <div class="tb-right">
        <div class="search">
          <svg viewBox="0 0 24 24" width="15" height="15"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <input v-model="state.search" placeholder="搜索歌曲" />
          <button v-if="state.search" class="search-clear" @click="state.search = ''">×</button>
        </div>

        <select class="sort-select" :value="state.sortMode" @change="onSort">
          <option v-for="o in sortOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>

        <div class="view-toggle">
          <button :class="{ active: state.view === 'list' }" title="列表视图" @click="state.view = 'list'">
            <svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <button :class="{ active: state.view === 'grid' }" title="封面视图" @click="state.view = 'grid'">
            <svg viewBox="0 0 24 24" width="16" height="16"><rect x="4" y="4" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
          </button>
        </div>
      </div>
    </header>

    <div v-if="!state.selection.kind" class="empty-hint">
      从左侧选择一个音乐文件夹<br />或「我的喜欢」/ 播放列表开始播放
    </div>

    <div v-else-if="!state.tracks.length && !state.loading" class="empty-hint">
      {{ state.selection.kind === 'playlist' ? '这个播放列表还是空的，去音乐库里点 + 添加吧' : '这个文件夹下没有找到音乐' }}
    </div>

    <div v-else-if="state.loading && !state.tracks.length" class="empty-hint">加载中…</div>

    <div v-else class="list-wrap">
      <!-- 列表视图 -->
      <table v-if="state.view === 'list'" class="track-table">
        <thead>
          <tr>
            <th class="col-idx">#</th>
            <th class="col-title">标题</th>
            <th class="col-artist">艺术家</th>
            <th class="col-album">专辑</th>
            <th class="col-dur">时长</th>
            <th class="col-count">播放次数</th>
            <th class="col-act"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(t, i) in filteredTracks"
            :key="t.id"
            class="track-row"
            :class="{ playing: isCurrent(t), 'drop-target': overIndex === i && dragIndex !== i }"
            :draggable="!state.search"
            @dragstart="onDragStart($event, i)"
            @dragover.prevent="onDragOver(i)"
            @dragleave="onDragLeave(i)"
            @drop="onDrop(i)"
            @dragend="onDragEnd"
            @click="onRowClick(t)"
          >
            <td class="col-idx">
              <span class="idx-num" :class="{ hide: isCurrent(t) }">{{ i + 1 }}</span>
              <span class="idx-play" :class="{ show: isCurrent(t) }">
                <svg v-if="isCurrent(t) && state.playing" viewBox="0 0 24 24" width="14" height="14"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>
                <svg v-else viewBox="0 0 24 24" width="14" height="14"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
              </span>
            </td>
            <td class="col-title">
              <div class="title-cell">
                <div class="mini-cover">
                  <img v-if="t.cover" :src="coverUrl(t)" alt="" loading="lazy" />
                  <svg v-else viewBox="0 0 24 24" width="16" height="16"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/></svg>
                </div>
                <div class="title-text">
                  <div class="t-name ellipsis">{{ t.title }}</div>
                  <div class="t-artist-m ellipsis">{{ t.artist || '未知艺术家' }}</div>
                </div>
              </div>
            </td>
            <td class="col-artist ellipsis">{{ t.artist || '—' }}</td>
            <td class="col-album ellipsis">{{ t.album || '—' }}</td>
            <td class="col-dur">{{ fmtTime(t.duration) }}</td>
            <td class="col-count">{{ t.playCount }}</td>
            <td class="col-act">
              <div class="row-actions">
                <button class="row-btn like" :class="{ on: t.liked }" title="喜欢" @click.stop="toggleLike(t)">
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 20s-7-4.35-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.65 12 20 12 20z" :fill="t.liked ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
                </button>
                <button class="row-btn" title="添加到播放列表" @click.stop="openAdd(t)">
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                </button>
                <button
                  v-if="state.selection.kind === 'playlist'"
                  class="row-btn"
                  title="从列表移除"
                  @click.stop="onRemove(t)"
                >
                  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- 封面视图 -->
      <div v-else class="grid">
        <div
          v-for="t in filteredTracks"
          :key="t.id"
          class="card"
          :class="{ playing: isCurrent(t) }"
          @click="playTrack(t)"
        >
          <div class="card-cover">
            <img v-if="t.cover" :src="coverUrl(t)" alt="" loading="lazy" />
            <svg v-else viewBox="0 0 24 24" width="34" height="34"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/></svg>
            <div class="card-play">
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
            </div>
            <button class="card-like" :class="{ on: t.liked }" @click.stop="toggleLike(t)">
              <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 20s-7-4.35-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.65 12 20 12 20z" :fill="t.liked ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
            </button>
          </div>
          <div class="card-title ellipsis">{{ t.title }}</div>
          <div class="card-artist ellipsis">{{ t.artist || '未知艺术家' }}</div>
        </div>
      </div>
    </div>

    <AddToPlaylistDialog v-model:visible="addVisible" :track="addTarget" />
  </section>
</template>

<script>
import { ref, computed } from 'vue'
import {
  state,
  playTrack,
  toggleLike,
  setSort,
  reorderTrack,
  removeFromPlaylist,
  toast
} from '../store/player.js'
import api from '../api'
import AddToPlaylistDialog from './AddToPlaylistDialog.vue'

export default {
  name: 'TrackList',
  components: { AddToPlaylistDialog },
  setup() {
    const dragIndex = ref(-1)
    const overIndex = ref(-1)
    const dragging = ref(false)
    const addVisible = ref(false)
    const addTarget = ref(null)

    const sortOptions = [
      { value: 'manual', label: '自定义顺序' },
      { value: 'name_asc', label: '名称 正序' },
      { value: 'name_desc', label: '名称 倒序' },
      { value: 'mtime_asc', label: '更新时间 正序' },
      { value: 'mtime_desc', label: '更新时间 倒序' },
      { value: 'duration_asc', label: '时长 正序' },
      { value: 'duration_desc', label: '时长 倒序' },
      { value: 'playcount_asc', label: '播放次数 正序' },
      { value: 'playcount_desc', label: '播放次数 倒序' }
    ]

    const filteredTracks = computed(() => {
      const q = state.search.trim().toLowerCase()
      if (!q) return state.tracks
      return state.tracks.filter((t) => {
        const title = (t.title || '').toLowerCase()
        const artist = (t.artist || '').toLowerCase()
        const fn = (t.filename || '').toLowerCase()
        return title.indexOf(q) >= 0 || artist.indexOf(q) >= 0 || fn.indexOf(q) >= 0
      })
    })

    function isCurrent(t) {
      if (!state.current) return false
      return state.current.id === t.id
    }

    function fmtTime(s) {
      if (!s || !isFinite(s)) return '--:--'
      const m = Math.floor(s / 60)
      const sec = Math.floor(s % 60)
      return m + ':' + (sec < 10 ? '0' + sec : String(sec))
    }

    function coverUrl(t) {
      return api.coverUrl(t)
    }

    function onSort(e) {
      setSort(e.target.value)
    }

    function onRowClick(t) {
      if (dragging.value) return
      playTrack(t)
    }

    function openAdd(t) {
      addTarget.value = t
      addVisible.value = true
    }

    async function onRemove(t) {
      try {
        await removeFromPlaylist(state.selection.playlistId, t.id)
        toast('已移除')
      } catch (e) {
        toast(e.message)
      }
    }

    function onDragStart(e, i) {
      if (state.search) {
        e.preventDefault()
        return
      }
      dragIndex.value = i
      dragging.value = true
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(i))
    }

    function onDragOver(i) {
      if (dragIndex.value < 0) return
      overIndex.value = i
    }

    function onDragLeave(i) {
      if (overIndex.value === i) overIndex.value = -1
    }

    function onDrop(i) {
      if (dragIndex.value >= 0 && dragIndex.value !== i) {
        reorderTrack(dragIndex.value, i)
      }
      dragIndex.value = -1
      overIndex.value = -1
    }

    function onDragEnd() {
      dragIndex.value = -1
      overIndex.value = -1
      setTimeout(() => {
        dragging.value = false
      }, 50)
    }

    return {
      state,
      dragIndex,
      overIndex,
      dragging,
      addVisible,
      addTarget,
      sortOptions,
      filteredTracks,
      isCurrent,
      fmtTime,
      coverUrl,
      onSort,
      onRowClick,
      openAdd,
      onRemove,
      playTrack,
      toggleLike,
      onDragStart,
      onDragOver,
      onDragLeave,
      onDrop,
      onDragEnd
    }
  }
}
</script>

<style scoped>
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 24px 14px;
  border-bottom: 1px solid var(--line);
}

.tb-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.tb-title {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  max-width: 320px;
}

.tb-sub {
  font-size: 12px;
  color: var(--text-faint);
  white-space: nowrap;
}

.tb-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
}

.search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  background: var(--bg-soft);
  border: 1px solid var(--line);
  color: var(--text-faint);
}

.search input {
  width: 150px;
  background: none;
  border: none;
  outline: none;
  color: var(--text);
}

.search input::placeholder {
  color: var(--text-faint);
}

.search-clear {
  color: var(--text-faint);
  font-size: 16px;
  line-height: 1;
}

.search-clear:hover {
  color: var(--text);
}

.sort-select {
  height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  background: var(--bg-soft);
  border: 1px solid var(--line);
  color: var(--text);
  outline: none;
  cursor: pointer;
}

.view-toggle {
  display: flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--bg-soft);
  border: 1px solid var(--line);
}

.view-toggle button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 28px;
  border-radius: 6px;
  color: var(--text-faint);
}

.view-toggle button.active {
  background: var(--bg-raise);
  color: var(--text);
}

.list-wrap {
  flex: 1;
  overflow: auto;
  padding: 8px 16px 24px;
}

.track-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.track-table th {
  text-align: left;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-faint);
  padding: 10px 10px;
  position: sticky;
  top: 0;
  background: var(--bg);
  z-index: 2;
}

.col-idx {
  width: 44px;
  text-align: center;
}

.col-title {
  width: 34%;
}

.col-artist {
  width: 18%;
}

.col-album {
  width: 20%;
}

.col-dur {
  width: 72px;
}

.col-count {
  width: 88px;
}

.col-act {
  width: 116px;
}

.track-row {
  cursor: pointer;
}

.track-row td {
  padding: 7px 10px;
  border-radius: 8px;
  color: var(--text-dim);
  font-size: 13px;
}

.track-row:hover td {
  background: var(--bg-soft);
}

.track-row.playing td {
  color: var(--text);
}

.track-row.playing .t-name {
  color: var(--accent);
}

.track-row.drop-target td {
  box-shadow: inset 0 2px 0 var(--accent);
}

.col-idx {
  position: relative;
}

.idx-num {
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}

.idx-num.hide {
  display: none;
}

.idx-play {
  display: none;
  color: var(--accent);
  justify-content: center;
}

.idx-play.show {
  display: flex;
}

.track-row:hover .idx-num {
  display: none;
}

.track-row:hover .idx-play {
  display: flex;
  color: var(--text);
}

.track-row.playing:hover .idx-play {
  color: var(--accent);
}

.title-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.mini-cover {
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  border-radius: 6px;
  overflow: hidden;
  background: var(--bg-raise);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}

.mini-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.title-text {
  min-width: 0;
}

.t-name {
  color: var(--text);
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.t-artist-m {
  display: none;
  font-size: 12px;
  color: var(--text-faint);
}

.col-dur {
  font-variant-numeric: tabular-nums;
  color: var(--text-faint);
}

.col-count {
  font-variant-numeric: tabular-nums;
  color: var(--text-faint);
}

.row-actions {
  display: flex;
  gap: 2px;
  justify-content: flex-end;
  opacity: 0;
}

.track-row:hover .row-actions,
.track-row.playing .row-actions {
  opacity: 1;
}

.row-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--text-faint);
}

.row-btn:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.row-btn.like.on {
  color: var(--like);
}

/* 封面视图 */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 18px;
  padding: 6px 8px;
}

.card {
  cursor: pointer;
}

.card-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 12px;
  overflow: hidden;
  background: var(--bg-raise);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}

.card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card-play {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  opacity: 0;
  transition: opacity 0.15s;
}

.card:hover .card-play {
  opacity: 1;
}

.card-like {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
  opacity: 0;
  transition: opacity 0.15s;
}

.card:hover .card-like,
.card-like.on {
  opacity: 1;
}

.card-like.on {
  color: var(--like);
}

.card.playing .card-title {
  color: var(--accent);
}

.card-title {
  margin-top: 9px;
  font-size: 13px;
  color: var(--text);
}

.card-artist {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-faint);
}
</style>
