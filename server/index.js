import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { db, COVER_DIR, FAVORITES_ID } from './db.js'
import { scanRoot, scanState, AUDIO_EXT } from './scanner.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 4310

app.use(express.json({ limit: '2mb' }))
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  next()
})

/* ---------------- 工具函数 ---------------- */

const MIME = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.ape': 'audio/x-ape',
  '.wv': 'audio/x-wavpack'
}

const SORTS = {
  name_asc: "ORDER BY COALESCE(NULLIF(title, ''), filename) COLLATE NOCASE ASC",
  name_desc: "ORDER BY COALESCE(NULLIF(title, ''), filename) COLLATE NOCASE DESC",
  mtime_asc: 'ORDER BY mtime ASC, id ASC',
  mtime_desc: 'ORDER BY mtime DESC, id DESC',
  duration_asc: 'ORDER BY duration ASC, id ASC',
  duration_desc: 'ORDER BY duration DESC, id DESC',
  playcount_asc: 'ORDER BY play_count ASC, id ASC',
  playcount_desc: 'ORDER BY play_count DESC, id DESC'
}

function escapeLike(s) {
  return String(s).replace(/[\\%_]/g, (m) => '\\' + m)
}

function isInside(child, parent) {
  if (child === parent) return true
  const base = parent.endsWith(path.sep) ? parent : parent + path.sep
  return child.startsWith(base)
}

function likedIdSet() {
  const rows = db.prepare('SELECT track_id FROM playlist_items WHERE playlist_id=?').all(FAVORITES_ID)
  const set = new Set()
  for (const r of rows) set.add(r.track_id)
  return set
}

function mapTrack(row, likedSet) {
  return {
    id: row.id,
    path: row.path,
    dir: row.dir,
    filename: row.filename,
    ext: row.ext,
    title: row.title || row.filename.replace(/\.[^.]+$/, ''),
    artist: row.artist || '',
    album: row.album || '',
    duration: row.duration || 0,
    size: row.size,
    mtime: row.mtime,
    cover: row.cover || null,
    coverVersion: row.scanned_at,
    playCount: row.play_count,
    isMissing: !!row.is_missing,
    liked: likedSet.has(row.id)
  }
}

function sortManual(rows, orderIds) {
  const pos = new Map()
  for (let i = 0; i < orderIds.length; i++) pos.set(orderIds[i], i)
  const list = rows.slice()
  list.sort((a, b) => {
    const pa = pos.has(a.id) ? pos.get(a.id) : 1e15
    const pb = pos.has(b.id) ? pos.get(b.id) : 1e15
    if (pa !== pb) return pa - pb
    const na = a.title || a.filename
    const nb = b.title || b.filename
    return na.localeCompare(nb, 'zh-Hans-CN')
  })
  return list
}

/* ---------------- 根目录 ---------------- */

app.get('/api/roots', (req, res) => {
  const rows = db.prepare('SELECT * FROM roots ORDER BY id ASC').all()
  const countStmt = db.prepare('SELECT COUNT(*) AS c FROM tracks WHERE root_id=? AND is_missing=0')
  const list = rows.map((r) => {
    const c = countStmt.get(r.id)
    return { id: r.id, path: r.path, name: r.name, createdAt: r.created_at, trackCount: c.c }
  })
  res.json(list)
})

app.post('/api/roots', (req, res) => {
  const p = String(req.body.path || '').trim()
  if (!p) return res.status(400).json({ error: '缺少目录路径' })
  let st
  try {
    st = fs.statSync(p)
  } catch (e) {
    return res.status(400).json({ error: '目录不存在或不可访问' })
  }
  if (!st.isDirectory()) return res.status(400).json({ error: '不是目录' })
  const name = String(req.body.name || path.basename(p) || p).trim()
  const exist = db.prepare('SELECT * FROM roots WHERE path=?').get(p)
  if (exist) return res.json({ id: exist.id, path: exist.path, name: exist.name })
  const info = db
    .prepare('INSERT INTO roots (path, name, created_at) VALUES (?,?,?)')
    .run(p, name, Date.now())
  res.json({ id: info.lastInsertRowid, path: p, name })
})

app.delete('/api/roots/:id', (req, res) => {
  const id = Number(req.params.id)
  const root = db.prepare('SELECT * FROM roots WHERE id=?').get(id)
  if (!root) return res.status(404).json({ error: '不存在' })
  const covers = db.prepare('SELECT cover FROM tracks WHERE root_id=? AND cover IS NOT NULL').all(id)
  db.prepare('DELETE FROM playlist_items WHERE track_id IN (SELECT id FROM tracks WHERE root_id=?)').run(id)
  db.prepare('DELETE FROM tracks WHERE root_id=?').run(id)
  db.prepare('DELETE FROM roots WHERE id=?').run(id)
  for (const c of covers) {
    try {
      fs.unlinkSync(path.join(COVER_DIR, c.cover))
    } catch (e) {
      // 忽略
    }
  }
  res.json({ ok: true })
})

/* ---------------- 目录浏览（添加根目录用） ---------------- */

app.get('/api/fs/list', (req, res) => {
  const raw = String(req.query.path || '')
  if (!raw) {
    const dirs = []
    const home = os.homedir()
    dirs.push({ name: '主目录', path: home })
    dirs.push({ name: '根目录 /', path: '/' })
    const candidates = ['/Volumes', path.join(home, 'Music'), path.join(home, 'Downloads'), path.join(home, 'Documents'), path.join(home, 'Desktop')]
    for (const c of candidates) {
      try {
        if (fs.statSync(c).isDirectory()) {
          dirs.push({ name: c === '/Volumes' ? '外接磁盘 /Volumes' : c.replace(home, '~'), path: c })
        }
      } catch (e) {
        // 忽略
      }
    }
    return res.json({ path: '', parent: null, dirs })
  }

  const target = path.resolve(raw)
  let entries
  try {
    entries = fs.readdirSync(target, { withFileTypes: true })
  } catch (e) {
    return res.status(400).json({ error: '无法读取目录：' + e.message })
  }
  const dirs = []
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue
    if (!ent.isDirectory()) continue
    dirs.push({ name: ent.name, path: path.join(target, ent.name) })
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
  const parent = path.dirname(target)
  res.json({ path: target, parent: parent === target ? null : parent, dirs })
})

/* ---------------- 扫描 ---------------- */

app.post('/api/roots/:id/scan', async (req, res) => {
  const id = Number(req.params.id)
  const root = db.prepare('SELECT * FROM roots WHERE id=?').get(id)
  if (!root) return res.status(404).json({ error: '根目录不存在' })
  if (scanState.running) return res.status(409).json({ error: '已有扫描任务进行中' })
  scanRoot(root).catch(() => {})
  res.json({ started: true, rootId: id })
})

app.get('/api/scan/status', (req, res) => {
  res.json(scanState)
})

/* ---------------- 目录树 ---------------- */

app.get('/api/tree', (req, res) => {
  const roots = db.prepare('SELECT * FROM roots ORDER BY id ASC').all()
  const dirRows = db.prepare('SELECT dir, COUNT(*) AS c FROM tracks WHERE is_missing=0 GROUP BY dir').all()
  const dirCount = new Map()
  for (const r of dirRows) dirCount.set(r.dir, r.c)

  const tree = []
  for (const root of roots) {
    const rootNode = { key: root.path, name: root.name, path: root.path, rootId: root.id, count: 0, children: [] }
    const nodes = new Map()
    nodes.set(root.path, rootNode)

    const dirs = []
    for (const entry of dirCount) {
      if (isInside(entry[0], root.path)) dirs.push(entry[0])
    }
    dirs.sort((a, b) => a.length - b.length)

    for (const dir of dirs) {
      const rel = path.relative(root.path, dir)
      let curPath = root.path
      let curNode = rootNode
      if (rel) {
        const segs = rel.split(path.sep)
        for (const seg of segs) {
          const next = path.join(curPath, seg)
          let node = nodes.get(next)
          if (!node) {
            node = { key: next, name: seg, path: next, rootId: root.id, count: 0, children: [] }
            nodes.set(next, node)
            curNode.children.push(node)
          }
          curPath = next
          curNode = node
        }
      }
      curNode.count += dirCount.get(dir)
    }

    finalizeTree(rootNode)
    tree.push(rootNode)
  }

  res.json(tree)
})

function finalizeTree(node) {
  node.children.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
  let total = node.count
  for (const child of node.children) total += finalizeTree(child)
  node.count = total
  node.children = node.children.filter((c) => c.count > 0)
  return total
}

/* ---------------- 曲目查询 ---------------- */

app.get('/api/tracks', (req, res) => {
  const dir = String(req.query.dir || '').trim()
  const sort = String(req.query.sort || 'name_asc')
  if (!dir) return res.status(400).json({ error: '缺少 dir 参数' })

  const liked = likedIdSet()
  let rows

  if (sort === 'manual') {
    rows = db
      .prepare("SELECT * FROM tracks WHERE is_missing=0 AND (dir = ? OR dir LIKE ? ESCAPE '\\')")
      .all(dir, escapeLike(dir) + path.sep + '%')
    const view = db.prepare('SELECT custom_order FROM dir_views WHERE dir=?').get(dir)
    let order = []
    if (view && view.custom_order) {
      try {
        order = JSON.parse(view.custom_order)
      } catch (e) {
        order = []
      }
    }
    rows = sortManual(rows, order)
  } else {
    const orderBy = SORTS[sort] || SORTS.name_asc
    rows = db
      .prepare("SELECT * FROM tracks WHERE is_missing=0 AND (dir = ? OR dir LIKE ? ESCAPE '\\') " + orderBy)
      .all(dir, escapeLike(dir) + path.sep + '%')
  }

  res.json(rows.map((r) => mapTrack(r, liked)))
})

/* ---------------- 播放次数 / 喜欢 ---------------- */

app.post('/api/tracks/:id/play', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT id FROM tracks WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '曲目不存在' })
  db.prepare('UPDATE tracks SET play_count = play_count + 1 WHERE id=?').run(id)
  const after = db.prepare('SELECT play_count FROM tracks WHERE id=?').get(id)
  res.json({ playCount: after.play_count })
})

app.post('/api/tracks/:id/like', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT id FROM tracks WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '曲目不存在' })
  const max = db.prepare('SELECT COALESCE(MAX(position),0) AS m FROM playlist_items WHERE playlist_id=?').get(FAVORITES_ID).m
  db.prepare('INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?,?,?,?)').run(
    FAVORITES_ID,
    id,
    max + 1,
    Date.now()
  )
  res.json({ liked: true })
})

app.delete('/api/tracks/:id/like', (req, res) => {
  const id = Number(req.params.id)
  db.prepare('DELETE FROM playlist_items WHERE playlist_id=? AND track_id=?').run(FAVORITES_ID, id)
  res.json({ liked: false })
})

/* ---------------- 播放列表 ---------------- */

app.get('/api/playlists', (req, res) => {
  const rows = db.prepare('SELECT * FROM playlists ORDER BY type DESC, id ASC').all()
  const countStmt = db.prepare('SELECT COUNT(*) AS c FROM playlist_items WHERE playlist_id=?')
  const list = rows.map((r) => {
    const c = countStmt.get(r.id)
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      sortMode: r.sort_mode,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      trackCount: c.c
    }
  })
  res.json(list)
})

app.post('/api/playlists', (req, res) => {
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ error: '名称不能为空' })
  const now = Date.now()
  const info = db
    .prepare("INSERT INTO playlists (name, type, sort_mode, created_at, updated_at) VALUES (?, 'custom', 'manual', ?, ?)")
    .run(name, now, now)
  res.json({ id: info.lastInsertRowid, name, type: 'custom', sortMode: 'manual', trackCount: 0 })
})

app.patch('/api/playlists/:id', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM playlists WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '列表不存在' })
  const fields = []
  const values = []
  if (typeof req.body.name === 'string' && req.body.name.trim()) {
    fields.push('name=?')
    values.push(req.body.name.trim())
  }
  if (typeof req.body.sortMode === 'string') {
    fields.push('sort_mode=?')
    values.push(req.body.sortMode)
  }
  if (fields.length === 0) return res.status(400).json({ error: '没有可更新字段' })
  fields.push('updated_at=?')
  values.push(Date.now())
  values.push(id)
  db.prepare('UPDATE playlists SET ' + fields.join(', ') + ' WHERE id=?').run(...values)
  res.json({ ok: true })
})

app.delete('/api/playlists/:id', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM playlists WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '列表不存在' })
  if (row.type === 'favorites') return res.status(400).json({ error: '「我的喜欢」不可删除' })
  db.prepare('DELETE FROM playlist_items WHERE playlist_id=?').run(id)
  db.prepare('DELETE FROM playlists WHERE id=?').run(id)
  res.json({ ok: true })
})

app.get('/api/playlists/:id/tracks', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM playlists WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '列表不存在' })
  const sort = String(req.query.sort || row.sort_mode || 'manual')
  const liked = likedIdSet()

  const items = db
    .prepare('SELECT t.*, pi.position AS pi_position FROM playlist_items pi JOIN tracks t ON t.id = pi.track_id WHERE pi.playlist_id=?')
    .all(id)

  let rows
  if (sort === 'manual' || !SORTS[sort]) {
    rows = items.slice()
    rows.sort((a, b) => a.pi_position - b.pi_position)
  } else {
    const key = sort
    rows = items.slice()
    rows.sort((a, b) => compareRows(a, b, key))
  }

  res.json(rows.map((r) => mapTrack(r, liked)))
})

function compareRows(a, b, key) {
  const desc = key.indexOf('_desc') > 0
  let av
  let bv
  if (key.indexOf('name') === 0) {
    av = a.title || a.filename
    bv = b.title || b.filename
    const r = String(av).localeCompare(String(bv), 'zh-Hans-CN')
    return desc ? -r : r
  }
  if (key.indexOf('mtime') === 0) {
    av = a.mtime
    bv = b.mtime
  } else if (key.indexOf('duration') === 0) {
    av = a.duration
    bv = b.duration
  } else {
    av = a.play_count
    bv = b.play_count
  }
  if (av === bv) return 0
  const r = av < bv ? -1 : 1
  return desc ? -r : r
}

app.post('/api/playlists/:id/items', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM playlists WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '列表不存在' })
  const trackIds = Array.isArray(req.body.trackIds) ? req.body.trackIds : []
  if (trackIds.length === 0) return res.status(400).json({ error: '没有曲目' })
  let max = db.prepare('SELECT COALESCE(MAX(position),0) AS m FROM playlist_items WHERE playlist_id=?').get(id).m
  const insert = db.prepare(
    'INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?,?,?,?)'
  )
  const tx = db.transaction((ids) => {
    for (const tid of ids) {
      max += 1
      insert.run(id, tid, max, Date.now())
    }
  })
  tx(trackIds)
  db.prepare('UPDATE playlists SET updated_at=? WHERE id=?').run(Date.now(), id)
  res.json({ ok: true })
})

app.delete('/api/playlists/:id/items/:trackId', (req, res) => {
  const id = Number(req.params.id)
  const trackId = Number(req.params.trackId)
  db.prepare('DELETE FROM playlist_items WHERE playlist_id=? AND track_id=?').run(id, trackId)
  db.prepare('UPDATE playlists SET updated_at=? WHERE id=?').run(Date.now(), id)
  res.json({ ok: true })
})

app.put('/api/playlists/:id/items/order', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT * FROM playlists WHERE id=?').get(id)
  if (!row) return res.status(404).json({ error: '列表不存在' })
  const trackIds = Array.isArray(req.body.trackIds) ? req.body.trackIds : []
  const update = db.prepare('UPDATE playlist_items SET position=? WHERE playlist_id=? AND track_id=?')
  const tx = db.transaction((ids) => {
    for (let i = 0; i < ids.length; i++) update.run(i + 1, id, ids[i])
  })
  tx(trackIds)
  db.prepare('UPDATE playlists SET sort_mode=?, updated_at=? WHERE id=?').run('manual', Date.now(), id)
  res.json({ ok: true })
})

/* ---------------- 目录视图（排序/拖拽顺序） ---------------- */

app.get('/api/dir-views', (req, res) => {
  const dir = String(req.query.dir || '').trim()
  if (!dir) return res.status(400).json({ error: '缺少 dir' })
  const row = db.prepare('SELECT * FROM dir_views WHERE dir=?').get(dir)
  if (!row) return res.json({ dir, sortMode: 'name_asc', customOrder: [] })
  let order = []
  if (row.custom_order) {
    try {
      order = JSON.parse(row.custom_order)
    } catch (e) {
      order = []
    }
  }
  res.json({ dir: row.dir, sortMode: row.sort_mode, customOrder: order })
})

app.put('/api/dir-views', (req, res) => {
  const dir = String(req.body.dir || '').trim()
  if (!dir) return res.status(400).json({ error: '缺少 dir' })
  const sortMode = String(req.body.sortMode || 'name_asc')
  let orderJson = null
  if (Array.isArray(req.body.customOrder)) orderJson = JSON.stringify(req.body.customOrder)
  db.prepare(
    `INSERT INTO dir_views (dir, sort_mode, custom_order) VALUES (?,?,?)
     ON CONFLICT(dir) DO UPDATE SET sort_mode=excluded.sort_mode,
       custom_order=COALESCE(excluded.custom_order, dir_views.custom_order)`
  ).run(dir, sortMode, orderJson)
  res.json({ ok: true })
})

/* ---------------- 设置 ---------------- */

app.get('/api/settings', (req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = {}
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value)
    } catch (e) {
      out[r.key] = r.value
    }
  }
  res.json(out)
})

app.put('/api/settings', (req, res) => {
  const key = String(req.body.key || '').trim()
  if (!key) return res.status(400).json({ error: '缺少 key' })
  const value = JSON.stringify(req.body.value === undefined ? null : req.body.value)
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
  ).run(key, value)
  res.json({ ok: true })
})

/* ---------------- 音频流 / 封面 ---------------- */

app.get('/api/stream/:id', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT path, ext FROM tracks WHERE id=?').get(id)
  if (!row) return res.status(404).end()
  let stat
  try {
    stat = fs.statSync(row.path)
  } catch (e) {
    return res.status(404).end()
  }
  const type = MIME[row.ext] || 'audio/mpeg'
  const range = req.headers.range

  if (range) {
    const parts = String(range).replace(/bytes=/, '').split('-')
    const start = parseInt(parts[0], 10) || 0
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1
    if (start >= stat.size || end >= stat.size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size })
      return res.end()
    }
    res.writeHead(206, {
      'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': type
    })
    const stream = fs.createReadStream(row.path, { start, end })
    stream.on('error', () => res.end())
    stream.pipe(res)
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': type,
      'Accept-Ranges': 'bytes'
    })
    const stream = fs.createReadStream(row.path)
    stream.on('error', () => res.end())
    stream.pipe(res)
  }
})

app.get('/api/cover/:id', (req, res) => {
  const id = Number(req.params.id)
  const row = db.prepare('SELECT cover FROM tracks WHERE id=?').get(id)
  if (!row || !row.cover) return res.status(404).end()
  const full = path.join(COVER_DIR, row.cover)
  if (!fs.existsSync(full)) return res.status(404).end()
  res.setHeader('Cache-Control', 'public, max-age=604800')
  res.sendFile(full)
})

/* ---------------- 生产环境静态资源 ---------------- */

const distDir = path.resolve(__dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log('[music] 服务已启动: http://localhost:' + PORT)
})
