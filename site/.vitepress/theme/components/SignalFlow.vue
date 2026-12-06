<template>
  <div class="sf" :class="{ 'sf-running': running }">
    <div class="sf-controls">
      <label class="sf-ctrl">
        <span class="sf-ctrl-label">连接类型</span>
        <select v-model="connType" :disabled="running">
          <option value="auto">Qt::AutoConnection（默认）</option>
          <option value="direct">Qt::DirectConnection</option>
          <option value="queued">Qt::QueuedConnection</option>
          <option value="blocking">Qt::BlockingQueuedConnection</option>
        </select>
      </label>
      <label class="sf-ctrl">
        <span class="sf-ctrl-label">接收者所在线程</span>
        <select v-model="recvThread" :disabled="running">
          <option value="main">主线程</option>
          <option value="worker">工作线程</option>
        </select>
      </label>
      <button class="sf-btn" :disabled="running" @click="emitSignal">发射信号</button>
    </div>

    <div class="sf-canvas">
      <svg class="sf-wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line class="sf-wire" x1="12" y1="24" x2="66" :y2="recvY" />
        <line class="sf-wire" x1="66" :y1="recvY" x2="88" :y2="recvY" />
        <line v-if="!cross" class="sf-wire sf-wire-direct" x1="12" y1="24" x2="88" :y2="recvY" />
      </svg>

      <div class="sf-lane" :class="{ 'sf-lane-active': laneActive.main }" :style="laneStyle('main')">
        <span class="sf-lane-tag">主线程（GUI + 事件循环）</span>
      </div>
      <div class="sf-lane" :class="{ 'sf-lane-active': laneActive.worker }" :style="laneStyle('worker')">
        <span class="sf-lane-tag">工作线程</span>
      </div>

      <div class="sf-card sf-sender" :class="{ 'sf-card-blocked': senderBlocked }">
        <span class="sf-card-name">Sender</span>
        <span class="sf-card-sub" :class="{ 'sf-sub-danger': senderBlocked }">{{ senderSub }}</span>
      </div>

      <div class="sf-card sf-receiver" :class="{ 'sf-card-flash': receiverFlash, 'sf-card-danger': dangerFlash }" :style="cardStyle('recv')">
        <span class="sf-card-name">Receiver</span>
        <span class="sf-card-sub">{{ receiverSub }}</span>
      </div>

      <div class="sf-queue" :class="{ 'sf-queue-full': queueFull }" :style="queueStyle">
        <span class="sf-queue-title">事件队列</span>
        <span class="sf-queue-item" v-show="queueFull">signal(int)</span>
      </div>

      <div class="sf-loop" :class="{ 'sf-loop-spin': spinning }" :style="loopStyle" title="事件循环">
        <span>⟳</span>
      </div>

      <div class="sf-dot" v-show="dot.visible" :style="dotStyle"></div>
    </div>

    <p class="sf-caption" :class="{ 'sf-caption-danger': captionDanger }">{{ caption }}</p>
    <p class="sf-hint">重新连接（换类型或挪线程）后再点一次，对比投递路径。系统开了「减少动态效果」时跳过动画直接给结果。</p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const connType = ref('auto')
const recvThread = ref('main')
const running = ref(false)

const senderBlocked = ref(false)
const receiverFlash = ref(false)
const dangerFlash = ref(false)
const queueFull = ref(false)
const spinning = ref(false)
const caption = ref('点「发射信号」，看参数怎么从 Sender 走到 Receiver。')
const captionDanger = ref(false)

const dot = ref({ visible: false, x: 12, y: 24 })

const cross = computed(() => recvThread.value === 'worker')
const recvY = computed(() => (cross.value ? 76 : 24))

// AutoConnection 的判定结果：同线程走 Direct，跨线程走 Queued
const resolved = computed(() => {
  if (connType.value === 'auto') return cross.value ? 'queued' : 'direct'
  if (connType.value === 'blocking') return 'blocking'
  return connType.value
})

const laneActive = computed(() => ({
  main: resolved.value === 'direct' && !cross.value,
  worker: cross.value,
}))

const senderSub = computed(() =>
  senderBlocked.value ? '阻塞中，等槽执行完…' : 'emit 之后立刻返回'
)
const receiverSub = computed(() =>
  receiverFlash.value
    ? '槽执行中'
    : dangerFlash.value
      ? '槽在这里执行了 GUI 操作！'
      : '待命'
)

const cardStyle = (which) => {
  if (which === 'recv') return { left: '88%', top: `${recvY.value}%` }
  return {}
}
const laneStyle = (which) => (which === 'main' ? { top: '2%' } : { top: '54%' })
const queueStyle = computed(() => ({ left: '60%', top: `${recvY.value}%` }))
const loopStyle = computed(() => ({ left: '76%', top: `calc(${recvY.value}% - 22px)` }))

const dotStyle = computed(() => ({
  left: `${dot.value.x}%`,
  top: `${dot.value.y}%`,
  transition: reducedMotion.value ? 'none' : 'left 0.55s ease, top 0.55s ease',
}))

// 减少动态效果：跳过动画，直接给出每步结果
const reducedMotion = ref(false)
onMounted(() => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
})

const sleep = (ms) =>
  new Promise((r) => setTimeout(r, reducedMotion.value ? 0 : ms))

const TYPE_NAME = {
  auto: 'Qt::AutoConnection',
  direct: 'Qt::DirectConnection',
  queued: 'Qt::QueuedConnection',
  blocking: 'Qt::BlockingQueuedConnection',
}

async function moveDot(x, y) {
  dot.value = { visible: true, x, y }
  await sleep(600)
}

async function emitSignal() {
  if (running.value) return
  running.value = true
  receiverFlash.value = false
  dangerFlash.value = false
  queueFull.value = false
  spinning.value = false
  senderBlocked.value = false
  captionDanger.value = false
  caption.value = `连接类型 ${TYPE_NAME[connType.value]}，接收者在${cross.value ? '工作线程' : '主线程'}。`
  await sleep(350)

  const mode = resolved.value

  if (mode === 'direct') {
    caption.value = cross.value
      ? 'DirectConnection：无视线程差异，槽立刻在当前（发射者）线程执行——如果槽里碰了 GUI，这里就是事故现场。'
      : '同线程：槽被直接调用，发射处等到槽执行完才继续，跟普通函数调用没区别。'
    if (cross.value) captionDanger.value = true
    dot.value = { visible: true, x: 12, y: 24 }
    await sleep(120)
    await moveDot(88, recvY.value)
    if (cross.value) dangerFlash.value = true
    receiverFlash.value = true
    await sleep(650)
    receiverFlash.value = false
    dangerFlash.value = false
    caption.value = cross.value
      ? '槽跑在了发射者线程。工作线程的 GUI 操作本来就该被拦下，这就是 DirectConnection 跨线程的危险。'
      : '槽执行完，控制权回到发射处。同步调用到此结束。'
  } else {
    // queued / blocking / auto 跨线程：先打包入队
    caption.value = '信号发射，参数打包成事件…'
    if (mode === 'blocking') senderBlocked.value = true
    await sleep(350)
    await moveDot(66, recvY.value)
    queueFull.value = true
    caption.value = `参数包进了${cross.value ? '工作线程' : '主线程'}的事件队列，等事件循环取件。`
    await sleep(450)
    spinning.value = true
    await sleep(850)
    spinning.value = false
    queueFull.value = false
    await moveDot(88, recvY.value)
    receiverFlash.value = true
    caption.value = '事件循环取出参数包，槽在接收者线程执行。'
    await sleep(650)
    receiverFlash.value = false
    if (mode === 'blocking') {
      senderBlocked.value = false
      caption.value = '槽执行完毕，阻塞的发送者被唤醒，拿到结果后继续跑。'
    } else {
      caption.value = cross.value
        ? '发射早就返回了，槽在接收者线程慢慢执行——这就是「跨线程天生安全」的代价与收益。'
        : '同线程也能强制排队：发射立刻返回，槽晚一点才执行。'
    }
  }

  dot.value = { ...dot.value, visible: false }
  running.value = false
}
</script>

<style scoped>
.sf {
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  padding: 14px 16px 10px;
  margin: 4px 0 16px;
  background: var(--vp-c-bg);
  overflow-x: auto;
}
.sf-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  align-items: end;
  margin-bottom: 12px;
}
.sf-ctrl {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 13px;
}
.sf-ctrl-label {
  color: var(--vp-c-text-2);
}
.sf-ctrl select {
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 13px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}
.sf-btn {
  border: 1px solid var(--vp-c-brand-1);
  border-radius: 6px;
  padding: 5px 14px;
  font-size: 13px;
  cursor: pointer;
  background: var(--vp-c-brand-1);
  color: var(--vp-button-brand-text);
}
.sf-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.sf-canvas {
  position: relative;
  min-width: 540px;
  height: 230px;
}
.sf-wires {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.sf-wire {
  stroke: var(--vp-c-divider);
  stroke-width: 0.5;
  vector-effect: non-scaling-stroke;
}
.sf-lane {
  position: absolute;
  left: 0;
  right: 0;
  height: 44%;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  transition: border-color 0.4s;
}
.sf-lane-active {
  border-color: var(--vp-c-brand-1);
}
.sf-lane-tag {
  position: absolute;
  top: 6px;
  left: 10px;
  font-size: 12px;
  color: var(--vp-c-text-2);
}
.sf-card {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 104px;
  padding: 8px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  text-align: center;
  z-index: 2;
}
.sf-card-name {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}
.sf-card-sub {
  display: block;
  font-size: 11px;
  color: var(--vp-c-text-2);
}
.sf-sub-danger {
  color: var(--vp-c-danger-1);
}
.sf-card-flash {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--vp-c-brand-1) 25%, transparent);
}
.sf-card-danger {
  border-color: var(--vp-c-danger-1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--vp-c-danger-1) 25%, transparent);
}
.sf-card-blocked {
  border-color: var(--vp-c-danger-1);
}
.sf-queue {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 84px;
  min-height: 44px;
  padding: 4px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  text-align: center;
  z-index: 2;
}
.sf-queue-full {
  border-color: var(--vp-c-brand-1);
}
.sf-queue-title {
  display: block;
  font-size: 11px;
  color: var(--vp-c-text-2);
}
.sf-queue-item {
  display: block;
  font-size: 11px;
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono, monospace);
}
.sf-loop {
  position: absolute;
  width: 24px;
  height: 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg);
  z-index: 2;
}
.sf-loop-spin {
  color: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  animation: sf-rotate 0.8s linear infinite;
}
@keyframes sf-rotate {
  to {
    transform: rotate(360deg);
  }
}
.sf-dot {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--vp-c-brand-1);
  box-shadow: 0 0 8px color-mix(in srgb, var(--vp-c-brand-1) 60%, transparent);
  transform: translate(-50%, -50%);
  z-index: 3;
}
.sf-caption {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--vp-c-text-1);
  min-height: 1.5em;
}
.sf-caption-danger {
  color: var(--vp-c-danger-1);
}
.sf-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--vp-c-text-3);
}
@media (prefers-reduced-motion: reduce) {
  .sf-loop-spin {
    animation: none;
  }
}
</style>
