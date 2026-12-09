# Web 音乐播放器设计（2026-12-09）

## 目标

本地音乐库 Web 播放器，简洁、全量持久化。

## 决策

- 架构：本机 Node 服务 + SQLite（方案 C）。放弃纯浏览器 File System Access 方案（仅 Chromium、重开需授权、状态管理分散），由后端扫描真实目录、流式输出音频，状态全部落库，全浏览器兼容。
- 技术栈：Vue 3 + Vite + 原生 CSS（不引 Pinia/Tailwind），Express + better-sqlite3 + music-metadata；concurrently 一条命令起前后端。
- 端口：后端 4310（3210 被本机其他服务占用），Vite 5174，`/api` 代理。

## 数据模型（SQLite，data/library.db）

- `roots`：多个音乐库根目录
- `tracks`：路径/目录/文件名/标题/艺术家/专辑/时长/大小/mtime/封面/play_count/is_missing；按 path 唯一，mtime+size 相同则扫描跳过（增量）
- `playlists` + `playlist_items`：自定义播放列表；「我的喜欢」是 type='favorites' 的特殊列表，点爱心即增删该列表曲目
- `dir_views`：每个目录各自的 sort_mode + custom_order（拖拽顺序 JSON）
- `settings`：音量、lastTrack、lastPosition

## 关键行为

- 目录树由 tracks 的 dir 聚合构建，只显示含音频的节点，计数为递归计数
- 排序：name/mtime/duration/playcount × asc/desc + manual（custom_order）；随机是播放模式，前端随机跳曲
- 播放计数：单会话单曲目累计 ≥30s 或进度 ≥50% 上报一次
- 音频流支持 Range（206），可拖进度条；封面解析后缓存到 data/covers
- 记忆：音量/上次曲目/上次位置，恢复但不自动播放（浏览器策略）
- 失效文件置灰；扫描带进度轮询

## 验证

无头 Chrome 截图 + curl 冒烟：添加根目录、扫描、树、曲目、排序持久化、喜欢、播放次数、自定义列表增删改序、Range 流、封面均通过。
