const BASE = ''

async function request(url, options) {
  const opts = options || {}
  const init = { method: opts.method || 'GET' }
  if (opts.body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' }
    init.body = JSON.stringify(opts.body)
  }
  const res = await fetch(BASE + url, init)
  if (!res.ok) {
    let msg = '请求失败 (' + res.status + ')'
    try {
      const data = await res.json()
      if (data && data.error) msg = data.error
    } catch (e) {
      // 非 JSON 响应
    }
    throw new Error(msg)
  }
  const ct = res.headers.get('content-type') || ''
  if (ct.indexOf('application/json') >= 0) {
    return res.json()
  }
  return null
}

export default {
  // 根目录
  getRoots: () => request('/api/roots'),
  addRoot: (path) => request('/api/roots', { method: 'POST', body: { path } }),
  removeRoot: (id) => request('/api/roots/' + id, { method: 'DELETE' }),
  // 目录浏览
  fsList: (path) => request('/api/fs/list?path=' + encodeURIComponent(path || '')),
  // 扫描
  scanRoot: (id) => request('/api/roots/' + id + '/scan', { method: 'POST' }),
  scanStatus: () => request('/api/scan/status'),
  // 树
  getTree: () => request('/api/tree'),
  // 曲目
  getTracks: (dir, sort) =>
    request('/api/tracks?dir=' + encodeURIComponent(dir) + '&sort=' + encodeURIComponent(sort || 'name_asc')),
  reportPlay: (id) => request('/api/tracks/' + id + '/play', { method: 'POST' }),
  likeTrack: (id) => request('/api/tracks/' + id + '/like', { method: 'POST' }),
  unlikeTrack: (id) => request('/api/tracks/' + id + '/like', { method: 'DELETE' }),
  // 播放列表
  getPlaylists: () => request('/api/playlists'),
  createPlaylist: (name) => request('/api/playlists', { method: 'POST', body: { name } }),
  updatePlaylist: (id, patch) => request('/api/playlists/' + id, { method: 'PATCH', body: patch }),
  deletePlaylist: (id) => request('/api/playlists/' + id, { method: 'DELETE' }),
  getPlaylistTracks: (id, sort) =>
    request('/api/playlists/' + id + '/tracks?sort=' + encodeURIComponent(sort || 'manual')),
  addPlaylistItems: (id, trackIds) =>
    request('/api/playlists/' + id + '/items', { method: 'POST', body: { trackIds } }),
  removePlaylistItem: (id, trackId) =>
    request('/api/playlists/' + id + '/items/' + trackId, { method: 'DELETE' }),
  reorderPlaylistItems: (id, trackIds) =>
    request('/api/playlists/' + id + '/items/order', { method: 'PUT', body: { trackIds } }),
  // 目录视图
  getDirView: (dir) => request('/api/dir-views?dir=' + encodeURIComponent(dir)),
  saveDirView: (dir, sortMode, customOrder) =>
    request('/api/dir-views', { method: 'PUT', body: { dir, sortMode, customOrder } }),
  // 设置
  getSettings: () => request('/api/settings'),
  saveSetting: (key, value) => request('/api/settings', { method: 'PUT', body: { key, value } }),
  // 资源地址
  streamUrl: (id) => '/api/stream/' + id,
  coverUrl: (track) => (track && track.cover ? '/api/cover/' + track.id + '?v=' + track.coverVersion : '')
}
