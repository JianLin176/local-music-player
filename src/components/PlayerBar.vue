<template>
  <footer class="playerbar">
    <div class="pb-left">
      <div class="pb-cover">
        <img v-if="state.current && state.current.cover" :src="coverUrl(state.current)" alt="" />
        <svg v-else viewBox="0 0 24 24" width="24" height="24"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/></svg>
      </div>
      <div class="pb-info" v-if="state.current">
        <div class="pb-title ellipsis">{{ state.current.title }}</div>
        <div class="pb-artist ellipsis">{{ state.current.artist || '未知艺术家' }}</div>
      </div>
      <div class="pb-info" v-else>
        <div class="pb-title dim">未在播放</div>
        <div class="pb-artist">选择一首歌开始</div>
      </div>
      <button
        v-if="state.current"
        class="pb-like"
        :class="{ on: state.current.liked }"
        title="喜欢"
        @click="toggleLike(state.current)"
      >
        <svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 20s-7-4.35-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.65 12 20 12 20z" :fill="state.current.liked ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
      </button>
    </div>

    <div class="pb-center">
      <div class="pb-controls">
        <button class="pb-btn" title="上一首" @click="prev">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 6v12M19 6l-9 6 9 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button class="pb-play" title="播放/暂停" @click="togglePlay">
          <svg v-if="state.playing" viewBox="0 0 24 24" width="20" height="20"><rect x="7" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>
          <svg v-else viewBox="0 0 24 24" width="20" height="20"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
        </button>
        <button class="pb-btn" title="下一首" @click="next">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M17 6v12M5 6l9 6-9 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>

      <div class="pb-progress">
        <span class="pb-time">{{ fmtTime(state.position) }}</span>
        <input
          class="range"
          type="range"
          min="0"
          max="1000"
          :value="progressValue"
          :disabled="!state.current"
          @input="onSeek"
        />
        <span class="pb-time">{{ fmtTime(state.duration) }}</span>
      </div>
    </div>

    <div class="pb-right">
      <button class="pb-btn mode" :class="{ on: state.mode === 'random' }" :title="state.mode === 'random' ? '随机播放' : '顺序播放'" @click="toggleMode">
        <svg v-if="state.mode === 'random'" viewBox="0 0 24 24" width="18" height="18"><path d="M4 7h4l8 10h4M4 17h4l2-2.5M16 7h4M18 5l2 2-2 2M18 15l2 2-2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <svg v-else viewBox="0 0 24 24" width="18" height="18"><path d="M4 7h11M4 12h11M4 17h7M17 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>

      <div class="pb-volume">
        <svg viewBox="0 0 24 24" width="17" height="17"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        <input class="range vol" type="range" min="0" max="100" :value="Math.round(state.volume * 100)" @input="onVolume" />
      </div>
    </div>
  </footer>
</template>

<script>
import { computed } from 'vue'
import { state, togglePlay, next, prev, seek, setVolume, toggleMode, toggleLike } from '../store/player.js'
import api from '../api'

export default {
  name: 'PlayerBar',
  setup() {
    const progressValue = computed(() => {
      if (!state.duration) return 0
      return Math.round((state.position / state.duration) * 1000)
    })

    function fmtTime(s) {
      if (!s || !isFinite(s)) return '0:00'
      const m = Math.floor(s / 60)
      const sec = Math.floor(s % 60)
      return m + ':' + (sec < 10 ? '0' + sec : String(sec))
    }

    function onSeek(e) {
      const ratio = Number(e.target.value) / 1000
      seek(ratio)
    }

    function onVolume(e) {
      setVolume(Number(e.target.value) / 100)
    }

    function coverUrl(t) {
      return api.coverUrl(t)
    }

    return {
      state,
      progressValue,
      fmtTime,
      onSeek,
      onVolume,
      coverUrl,
      togglePlay,
      next,
      prev,
      toggleMode,
      toggleLike
    }
  }
}
</script>

<style scoped>
.playerbar {
  height: 86px;
  flex: 0 0 86px;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 22px;
  background: var(--bg-soft);
  border-top: 1px solid var(--line);
}

.pb-left {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 300px;
  flex: 0 0 300px;
  min-width: 0;
}

.pb-cover {
  width: 54px;
  height: 54px;
  flex: 0 0 auto;
  border-radius: 9px;
  overflow: hidden;
  background: var(--bg-raise);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-faint);
}

.pb-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pb-info {
  min-width: 0;
  flex: 1;
}

.pb-title {
  font-size: 14px;
  color: var(--text);
}

.pb-title.dim {
  color: var(--text-dim);
}

.pb-artist {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-faint);
}

.pb-like {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: var(--text-faint);
}

.pb-like:hover {
  background: var(--bg-raise);
  color: var(--text);
}

.pb-like.on {
  color: var(--like);
}

.pb-center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.pb-controls {
  display: flex;
  align-items: center;
  gap: 14px;
}

.pb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: var(--text-dim);
}

.pb-btn:hover {
  color: var(--text);
  background: var(--bg-raise);
}

.pb-btn.mode.on {
  color: var(--accent);
}

.pb-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  transition: transform 0.1s;
}

.pb-play:hover {
  transform: scale(1.05);
}

.pb-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 560px;
}

.pb-time {
  font-size: 11px;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
  width: 40px;
  text-align: center;
  flex: 0 0 auto;
}

.range {
  flex: 1;
  -webkit-appearance: none;
  appearance: none;
  height: 4px;
  border-radius: 4px;
  background: var(--bg-raise);
  outline: none;
  cursor: pointer;
}

.range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--accent);
  border: none;
}

.range:disabled {
  opacity: 0.4;
  cursor: default;
}

.pb-right {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 220px;
  flex: 0 0 220px;
  justify-content: flex-end;
}

.pb-volume {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-faint);
  width: 120px;
}

.range.vol {
  height: 4px;
}
</style>
