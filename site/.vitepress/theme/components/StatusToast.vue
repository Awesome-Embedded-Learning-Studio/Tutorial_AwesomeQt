<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'

const variants = {
  polishing: { color: '#ffbd4a', path: 'M7 1h4v2h2v2h2v3h-3V7h-2v2H8v2H6v2H4v2H1v-3h2v-2h2V8h2V6H5V4H4V3h3z' },
  draft: { color: '#a0c5ea', path: 'M11 1h2v1h1v1h1v2h-2v1h-1L10 4V3h1zM9 4l3 3-7 7-4 1 1-4z' },
  verified: { color: '#83dc9d', path: 'M1 7h3v2h2v2h1V9h2V7h2V5h2V3h2v4h-2v2h-2v2H9v2H7v2H5v-2H3v-2H1z' },
  published: { color: '#9dddcf', path: 'M1 3h5v1h1v8H6v-1H1zM9 4h1V3h5v8h-5v1H9zM1 12h4v1h6v-1h4v1h-3v1H9v1H7v-1H4v-1H1z' },
}

// current_status 支持单行标题或 { title, detail, variant, icon }。
function normalize(raw: unknown) {
  const value = typeof raw === 'string' ? { title: raw } : raw
  if (!value || typeof value !== 'object') return null
  const status = value as Record<string, unknown>
  const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
  const title = text(status.title)
  if (!title) return null
  const variant = text(status.variant) as keyof typeof variants
  const style = Object.prototype.hasOwnProperty.call(variants, variant)
    ? variants[variant] : variants.polishing
  return { title, detail: text(status.detail), icon: text(status.icon), ...style }
}

const { page, frontmatter } = useData()
const status = computed(() => normalize(frontmatter.value.current_status))
const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let remaining = 0
let started = 0
let hovering = false
let focused = false

function close() {
  clearTimeout(timer)
  timer = undefined
  visible.value = false
}

function updateTimer() {
  if (!visible.value) return
  if (hovering || focused) {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
      remaining = Math.max(0, remaining - (performance.now() - started))
    }
  } else if (timer === undefined) {
    started = performance.now()
    timer = setTimeout(close, remaining)
  }
}

function enterPage() {
  close()
  hovering = focused = false
  if (!status.value) return
  timer = setTimeout(() => {
    timer = undefined
    remaining = 6000
    visible.value = true
    updateTimer()
  }, 800)
}

onMounted(enterPage)
// 相邻文章即使状态相同也要重新显示，页内锚点跳转则不重播。
// 在渲染新文章之前收起旧提示，避免新标题跟着旧提示一起退场。
watch([() => page.value.relativePath, status], enterPage, { flush: 'pre' })
onBeforeUnmount(close)
</script>

<template>
  <Teleport to="body">
    <Transition name="achievement">
      <div v-if="visible && status" :key="page.relativePath" class="status-toast"
           :style="{ '--accent': status.color }" role="status" aria-live="polite" aria-atomic="true"
           @mouseenter="hovering = true; updateTimer()" @mouseleave="hovering = false; updateTimer()"
           @focusin="focused = true; updateTimer()" @focusout="focused = false; updateTimer()"
           @keydown.esc="close">
        <span class="icon" aria-hidden="true">
          <template v-if="status.icon">{{ status.icon }}</template>
          <svg v-else width="24" height="24" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges">
            <path :d="status.path" />
          </svg>
        </span>
        <div class="body">
          <strong>{{ status.title }}</strong>
          <div v-if="status.detail">{{ status.detail }}</div>
        </div>
        <button type="button" aria-label="关闭文章状态提示" @click="close">×</button>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.status-toast {
  position: fixed;
  bottom: calc(1.25rem + env(safe-area-inset-bottom));
  right: 1rem;
  z-index: 35;
  display: flex;
  align-items: center;
  gap: .75rem;
  max-width: min(23rem, calc(100vw - 2rem));
  padding: .75rem .35rem .75rem .75rem;
  background: #202420;
  border: 2px solid var(--accent);
  border-radius: 4px;
  box-shadow: inset 0 0 0 2px #ffffff12, 0 6px 24px #0004;
  color: #d3dbd5;
  font: 14px/1.55 var(--vp-font-family);
}
.icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  color: var(--accent);
  font-size: 21px;
  background: #101510;
  border: 2px inset #525951;
}
.body { min-width: 0; overflow-wrap: anywhere; text-wrap: balance; }
strong { display: block; color: var(--accent); font-size: 15px; }
button { align-self: flex-start; flex: none; width: 36px; height: 36px; font-size: 21px; color: inherit; }
button:hover, button:focus-visible { color: var(--accent); }
.achievement-enter-active, .achievement-leave-active { transition: transform .4s ease, opacity .4s ease; }
.achievement-enter-from, .achievement-leave-to { transform: translateX(calc(100% + 2rem)); opacity: 0; }
.achievement-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .achievement-enter-active, .achievement-leave-active { transition: none; }
}
@media print { .status-toast { display: none; } }
</style>
