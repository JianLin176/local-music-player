import { reactive } from 'vue'
import api from '../api'

export const state = reactive({
  ready: false,
  roots: [],
  tree: [],
  playlists: [],
  expanded: {},
  selection: { kind: '', dir: '', playlistId: 0, name: '' },
  tracks: [],
  sortMode: 'name_asc',
  search: '',
  view: 'list',
  loading: false,
  scan: { running: false, total: 0, done: 0, current: '' },
  toast: '',
  // 播放状态
  current: null,
  index: -1,
  playing: false,
  duration: 0,
  position: 0,
  volume: 1,
  mode: 'order'
})

const audio = new Audio()
audio.preload = 'metadata'

let countedFor = null
let accumulated = 0
let lastTime = 0
let saveTick = 0
let toastTimer = null
let scanTimer = null

/* ---------- 提示 ---------- */
export function toast(msg) {
  state.toast = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    state.toast = ''
  }, 2600)
}

/* ---------- 加载数据 ---------- */
export async function loadRoots() {
  try {
    state.roots = await api.getRoots()
  } catch (e) {
    toast(e.message)
  }
}

export async function loadTree() {
  try {
    state.tree = await api.getTree()
  } catch (e) {
    toast(e.message)
  }
}

export async function loadPlaylists() {
  try {
    state.playlists = await api.getPlaylists()
  } catch (e) {
    toast(e.message)
  }
}

/* ---------- 选中 ---------- */
export async function selectDir(node) {
  state.selection = { kind: 'dir', dir: node.path, playlistId: 0, name: node.name }
  state.search = ''
  try {
    const v = await api.getDirView(node.path)
    state.sortMode = v.sortMode || 'name_asc'
  } catch (e) {
    state.sortMode = 'name_asc'
  }
  await loadTracks()
}

export async function selectPlaylist(p) {
  state.selection = { kind: 'playlist', dir: '', playlistId: p.id, name: p.name }
  state.search = ''
  state.sortMode = p.sortMode || 'manual'
  await loadTracks()
}

export async function loadTracks() {
  state.loading = true
  try {
    if (state.selection.kind === 'dir') {
      state.tracks = await api.getTracks(state.selection.dir, state.sortMode)
    } else if (state.selection.kind === 'playlist') {
      state.tracks = await api.getPlaylistTracks(state.selection.playlistId, state.sortMode)
    } else {
      state.tracks = []
    }
    if (state.current) {
      state.index = state.tracks.findIndex((t) => t.id === state.current.id)
    }
  } catch (e) {
    toast(e.message)
  } finally {
    state.loading = false
  }
}

export async function setSort(mode) {
  state.sortMode = mode
  try {
    if (state.selection.kind === 'dir') {
      await api.saveDirView(state.selection.dir, mode)
    } else if (state.selection.kind === 'playlist') {
      await api.updatePlaylist(state.selection.playlistId, { sortMode: mode })
      const p = state.playlists.find((x) => x.id === state.selection.playlistId)
      if (p) p.sortMode = mode
    }
  } catch (e) {
    toast(e.message)
  }
  await loadTracks()
}

export async function reorderTrack(fromIndex, toIndex) {
  const list = state.tracks.slice()
  if (fromIndex < 0 || fromIndex >= list.length) return
  const item = list.splice(fromIndex, 1)[0]
  let to = toIndex
  if (to < 0) to = 0
  if (to > list.length) to = list.length
  list.splice(to, 0, item)
  state.tracks = list
  state.sortMode = 'manual'
  if (state.current) {
    state.index = state.tracks.findIndex((t) => t.id === state.current.id)
  }
  const ids = list.map((t) => t.id)
  try {
    if (state.selection.kind === 'dir') {
      await api.saveDirView(state.selection.dir, 'manual', ids)
    } else if (state.selection.kind === 'playlist') {
      await api.reorderPlaylistItems(state.selection.playlistId, ids)
    }
  } catch (e) {
    toast(e.message)
  }
}

/* ---------- 播放 ---------- */
function randomIndex() {
  if (state.tracks.length <= 1) return 0
  let i = state.index
  let guard = 0
  while (i === state.index && guard < 50) {
    i = Math.floor(Math.random() * state.tracks.length)
    guard++
  }
  return i
}

function playAt(index) {
  const list = state.tracks
  if (index < 0 || index >= list.length) return
  const track = list[index]
  state.index = index
  state.current = track
  countedFor = null
  accumulated = 0
  lastTime = 0
  state.duration = track.duration || 0
  state.position = 0
  audio.src = api.streamUrl(track.id)
  const p = audio.play()
  if (p && p.catch) {
    p.catch(() => {
      state.playing = false
      toast('无法播放：' + track.title)
    })
  }
  state.playing = true
  persistLastTrack(track)
}

export function playTrack(track) {
  const i = state.tracks.findIndex((t) => t.id === track.id)
  if (i >= 0) {
    playAt(i)
  } else {
    state.tracks = [track].concat(state.tracks)
    playAt(0)
  }
}

export function togglePlay() {
  if (!state.current) {
    if (state.tracks.length > 0) playAt(0)
    return
  }
  if (audio.paused) {
    const p = audio.play()
    if (p && p.catch) p.catch(() => {})
    state.playing = true
  } else {
    audio.pause()
    state.playing = false
    persistPosition()
  }
}

export function next() {
  if (state.tracks.length === 0) return
  if (state.mode === 'random') {
    playAt(randomIndex())
    return
  }
  if (state.index < 0) {
    playAt(0)
    return
  }
  const ni = state.index + 1
  if (ni >= state.tracks.length) playAt(0)
  else playAt(ni)
}

export function prev() {
  if (state.tracks.length === 0) return
  if (audio.currentTime > 3) {
    audio.currentTime = 0
    return
  }
  if (state.mode === 'random') {
    playAt(randomIndex())
    return
  }
  if (state.index <= 0) playAt(state.tracks.length - 1)
  else playAt(state.index - 1)
}

export function seek(ratio) {
  if (!state.duration) return
  const t = Math.max(0, Math.min(1, ratio)) * state.duration
  if (isFinite(t)) {
    audio.currentTime = t
    state.position = t
  }
}

export function setVolume(v) {
  const vol = Math.max(0, Math.min(1, v))
  audio.volume = vol
  state.volume = vol
  api.saveSetting('volume', vol).catch(() => {})
}

export function toggleMode() {
  state.mode = state.mode === 'order' ? 'random' : 'order'
}

/* ---------- 计数与持久化 ---------- */
function reportPlay(track) {
  api
    .reportPlay(track.id)
    .then((r) => {
      track.playCount = r.playCount
      for (const t of state.tracks) {
        if (t.id === track.id) t.playCount = r.playCount
      }
    })
    .catch(() => {})
}

function persistLastTrack(track) {
  api
    .saveSetting('lastTrack', {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      cover: track.cover,
      coverVersion: track.coverVersion,
      duration: track.duration,
      liked: track.liked
    })
    .catch(() => {})
  api.saveSetting('lastPosition', 0).catch(() => {})
}

function persistPosition() {
  if (!state.current) return
  api.saveSetting('lastPosition', audio.currentTime || 0).catch(() => {})
}

audio.addEventListener('timeupdate', () => {
  state.position = audio.currentTime
  if (audio.duration && isFinite(audio.duration)) state.duration = audio.duration

  const delta = audio.currentTime - lastTime
  if (delta > 0 && delta < 2) accumulated += delta
  lastTime = audio.currentTime

  const track = state.current
  if (track && countedFor !== track.id) {
    const dur = audio.duration || track.duration || 0
    const reached = accumulated >= 30 || (dur > 0 && audio.currentTime / dur >= 0.5)
    if (reached) {
      countedFor = track.id
      reportPlay(track)
    }
  }

  saveTick += 1
  if (saveTick >= 20) {
    saveTick = 0
    persistPosition()
  }
})

audio.addEventListener('loadedmetadata', () => {
  if (audio.duration && isFinite(audio.duration)) state.duration = audio.duration
})

audio.addEventListener('ended', () => {
  next()
})

audio.addEventListener('play', () => {
  state.playing = true
})

audio.addEventListener('pause', () => {
  state.playing = false
})

audio.addEventListener('error', () => {
  if (!state.current) return
  toast('播放出错：' + state.current.title)
  state.playing = false
})

/* ---------- 喜欢 ---------- */
export async function toggleLike(track) {
  const nextLiked = !track.liked
  track.liked = nextLiked
  for (const t of state.tracks) {
    if (t.id === track.id) t.liked = nextLiked
  }
  if (state.current && state.current.id === track.id) state.current.liked = nextLiked
  try {
    if (nextLiked) await api.likeTrack(track.id)
    else await api.unlikeTrack(track.id)
    await loadPlaylists()
    if (state.selection.kind === 'playlist' && !nextLiked) {
      const fav = state.playlists.find((p) => p.type === 'favorites')
      if (fav && state.selection.playlistId === fav.id) await loadTracks()
    }
  } catch (e) {
    track.liked = !nextLiked
    toast(e.message)
  }
}

/* ---------- 播放列表操作 ---------- */
export async function createPlaylist(name) {
  const p = await api.createPlaylist(name)
  await loadPlaylists()
  return p
}

export async function renamePlaylist(id, name) {
  await api.updatePlaylist(id, { name })
  await loadPlaylists()
  if (state.selection.playlistId === id) state.selection.name = name
}

export async function deletePlaylist(id) {
  await api.deletePlaylist(id)
  await loadPlaylists()
  if (state.selection.playlistId === id) {
    state.selection = { kind: '', dir: '', playlistId: 0, name: '' }
    state.tracks = []
  }
}

export async function addToPlaylist(playlistId, trackIds) {
  await api.addPlaylistItems(playlistId, trackIds)
  await loadPlaylists()
  if (state.selection.playlistId === playlistId) await loadTracks()
}

export async function removeFromPlaylist(playlistId, trackId) {
  await api.removePlaylistItem(playlistId, trackId)
  await loadPlaylists()
  if (state.selection.playlistId === playlistId) await loadTracks()
}

/* ---------- 根目录与扫描 ---------- */
export async function addRoot(path) {
  const r = await api.addRoot(path)
  await loadRoots()
  await startScan(r)
  return r
}

export async function removeRoot(id) {
  await api.removeRoot(id)
  await loadRoots()
  await loadTree()
  if (state.selection.kind === 'dir') {
    const stillExists = state.tree.some((n) => n.path === state.selection.dir || isUnder(state.selection.dir, n.path))
    if (!stillExists) {
      state.selection = { kind: '', dir: '', playlistId: 0, name: '' }
      state.tracks = []
    }
  }
}

function isUnder(child, parent) {
  if (child === parent) return true
  const base = parent.endsWith('/') ? parent : parent + '/'
  return child.startsWith(base)
}

export async function startScan(root) {
  try {
    await api.scanRoot(root.id)
    state.scan.running = true
    pollScan()
  } catch (e) {
    toast(e.message)
  }
}

function pollScan() {
  if (scanTimer) clearInterval(scanTimer)
  scanTimer = setInterval(async () => {
    try {
      const s = await api.scanStatus()
      state.scan = { running: s.running, total: s.total, done: s.done, current: s.current }
      if (!s.running) {
        clearInterval(scanTimer)
        scanTimer = null
        await loadTree()
        await loadRoots()
        if (state.selection.kind === 'dir') await loadTracks()
        if (s.error) toast('扫描出错：' + s.error)
      }
    } catch (e) {
      // 忽略轮询错误
    }
  }, 700)
}

/* ---------- 初始化 ---------- */
export async function init() {
  await Promise.all([loadRoots(), loadPlaylists()])
  await loadTree()

  for (const node of state.tree) {
    state.expanded[node.key] = true
  }

  try {
    const s = await api.getSettings()
    if (typeof s.volume === 'number') {
      state.volume = s.volume
      audio.volume = s.volume
    }
    if (s.lastTrack && s.lastTrack.id) {
      state.current = s.lastTrack
      state.duration = s.lastTrack.duration || 0
      state.position = s.lastPosition || 0
      const startPos = s.lastPosition || 0
      audio.src = api.streamUrl(s.lastTrack.id)
      audio.addEventListener(
        'loadedmetadata',
        function onMeta() {
          audio.removeEventListener('loadedmetadata', onMeta)
          if (startPos > 0 && isFinite(startPos)) {
            audio.currentTime = startPos
            state.position = startPos
          }
        }
      )
    }
  } catch (e) {
    // 忽略设置读取失败
  }

  state.ready = true

  if (state.tree.length > 0 && state.tree[0].count > 0) {
    await selectDir(state.tree[0])
  }
}

export default {
  state,
  init,
  toast,
  loadTree,
  loadPlaylists,
  selectDir,
  selectPlaylist,
  loadTracks,
  setSort,
  reorderTrack,
  playTrack,
  togglePlay,
  next,
  prev,
  seek,
  setVolume,
  toggleMode,
  toggleLike,
  createPlaylist,
  renamePlaylist,
  deletePlaylist,
  addToPlaylist,
  removeFromPlaylist,
  addRoot,
  removeRoot,
  startScan
}
