import fs from 'node:fs'
import path from 'node:path'
import { parseFile } from 'music-metadata'
import { db, COVER_DIR } from './db.js'

export const AUDIO_EXT = new Set([
  '.mp3', '.flac', '.m4a', '.aac', '.wav', '.ogg', '.opus',
  '.wma', '.aiff', '.aif', '.ape', '.wv'
])

export const scanState = {
  running: false,
  rootId: 0,
  total: 0,
  done: 0,
  current: '',
  startedAt: 0,
  finishedAt: 0,
  error: ''
}

async function collectFiles(dir, out) {
  let entries
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true })
  } catch (e) {
    return
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) {
      await collectFiles(full, out)
    } else if (ent.isFile() && AUDIO_EXT.has(path.extname(ent.name).toLowerCase())) {
      out.push(full)
    }
  }
}

async function upsertTrack(rootId, file, mtime, size, prev) {
  const dir = path.dirname(file)
  const filename = path.basename(file)
  const ext = path.extname(filename).toLowerCase()

  let title = null
  let artist = null
  let album = null
  let duration = 0
  let picture = null

  try {
    const meta = await parseFile(file, { duration: true })
    if (meta.common) {
      title = meta.common.title || null
      artist = meta.common.artist || null
      album = meta.common.album || null
      if (meta.common.picture && meta.common.picture.length > 0) {
        picture = meta.common.picture[0]
      }
    }
    if (meta.format && meta.format.duration) duration = meta.format.duration
  } catch (e) {
    // 解析失败就退化为文件名
  }

  const now = Date.now()
  let id
  if (prev) {
    db.prepare(
      `UPDATE tracks SET dir=?, filename=?, ext=?, title=?, artist=?, album=?, duration=?,
        size=?, mtime=?, is_missing=0, scanned_at=? WHERE id=?`
    ).run(dir, filename, ext, title, artist, album, duration, size, mtime, now, prev.id)
    id = prev.id
  } else {
    const info = db.prepare(
      `INSERT INTO tracks (root_id, path, dir, filename, ext, title, artist, album, duration,
        size, mtime, is_missing, scanned_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?)`
    ).run(rootId, file, dir, filename, ext, title, artist, album, duration, size, mtime, now)
    id = info.lastInsertRowid
  }

  let coverName = null
  if (picture && picture.data) {
    const fmt = String(picture.format || '').toLowerCase()
    let pext = 'jpg'
    if (fmt.indexOf('png') >= 0) pext = 'png'
    else if (fmt.indexOf('webp') >= 0) pext = 'webp'
    else if (fmt.indexOf('gif') >= 0) pext = 'gif'
    coverName = id + '.' + pext
    try {
      await fs.promises.writeFile(path.join(COVER_DIR, coverName), picture.data)
    } catch (e) {
      coverName = null
    }
  }

  if (prev && prev.cover && prev.cover !== coverName) {
    try {
      await fs.promises.unlink(path.join(COVER_DIR, prev.cover))
    } catch (e) {
      // 旧封面不存在，忽略
    }
  }

  db.prepare('UPDATE tracks SET cover=? WHERE id=?').run(coverName, id)
}

export async function scanRoot(root) {
  if (scanState.running) {
    throw new Error('已有扫描任务在进行中')
  }
  scanState.running = true
  scanState.rootId = root.id
  scanState.total = 0
  scanState.done = 0
  scanState.current = ''
  scanState.startedAt = Date.now()
  scanState.finishedAt = 0
  scanState.error = ''

  try {
    const files = []
    await collectFiles(root.path, files)
    scanState.total = files.length

    const existing = new Map()
    const rows = db.prepare('SELECT id, path, mtime, size, cover FROM tracks WHERE root_id=?').all(root.id)
    for (const row of rows) existing.set(row.path, row)

    const seen = new Set()
    for (const file of files) {
      scanState.current = file
      let st
      try {
        st = await fs.promises.stat(file)
      } catch (e) {
        scanState.done++
        continue
      }
      const mtime = Math.floor(st.mtimeMs)
      const size = st.size
      const prev = existing.get(file)
      seen.add(file)

      if (prev && prev.mtime === mtime && prev.size === size) {
        if (prev.is_missing) db.prepare('UPDATE tracks SET is_missing=0 WHERE id=?').run(prev.id)
        scanState.done++
        continue
      }

      try {
        await upsertTrack(root.id, file, mtime, size, prev)
      } catch (e) {
        // 单文件失败不影响整体
      }
      scanState.done++
    }

    for (const entry of existing) {
      const p = entry[0]
      const row = entry[1]
      if (!seen.has(p)) {
        db.prepare('UPDATE tracks SET is_missing=1 WHERE id=?').run(row.id)
      }
    }

    scanState.finishedAt = Date.now()
  } catch (e) {
    scanState.error = e.message || String(e)
  } finally {
    scanState.running = false
  }

  return scanState
}
