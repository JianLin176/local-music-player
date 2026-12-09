# 我的音乐（My Music Player）

本地音乐库 Web 播放器：本机 Node 服务 + SQLite 持久化 + Vue 3 前端。

## 启动

```bash
npm install
npm run dev        # 同时启动后端(:4310)和前端(:5174)
```

打开 http://localhost:5174

生产模式（可选）：`npm run build && npm start`，后端直接托管 `dist`，访问 http://localhost:4310

> 如果 4310 端口被占用：`PORT=xxxx npm run dev`，并同步修改 `vite.config.js` 里的代理目标。

## 使用

1. 左侧「音乐库」点 **+** 选择本机音乐文件夹，自动递归扫描（支持 mp3/flac/m4a/aac/wav/ogg/opus/wma/aiff/ape/wv），解析标题、艺术家、专辑、时长、封面并入库；之后重复扫描只处理有变动的文件（增量）
2. 点击任意文件夹 → 播放列表即该文件夹递归下所有音乐
3. 排序：名称/更新时间/时长/播放次数 正序倒序、自定义拖拽顺序；每个文件夹、每个播放列表各自记住自己的排序
4. 随机播放：底部播放器切换「随机 / 顺序」模式
5. 爱心标记 → 自动进入「我的喜欢」
6. 自定义播放列表：新建 / 重命名 / 删除 / 添加音乐 / 从列表移除 / 拖拽排序
7. 播放次数：单次会话内累计播放 ≥30 秒或进度 ≥50% 时 +1
8. 列表 / 封面两种视图切换（默认列表），顶部搜索按标题/艺术家/文件名过滤
9. 音量、上次播放曲目与进度自动记忆，重新打开接着听

## 架构

```
server/            Express + better-sqlite3
  db.js            SQLite schema（roots/tracks/playlists/playlist_items/dir_views/settings）
  scanner.js       递归扫描 + music-metadata 解析 + 封面缓存(data/covers)
  index.js         REST API（音频流支持 Range，可拖进度条）
src/
  store/player.js  播放核心（队列、模式、音量、播放位置持久化、播放计数）
  components/      SideBar / FolderTree / TrackList / PlayerBar / 弹窗组件
```

数据库文件：`data/library.db`（删除该目录即重置全部数据，不影响磁盘音乐文件）。
