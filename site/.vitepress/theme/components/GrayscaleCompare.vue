<template>
  <div class="gc">
    <div class="gc-head">
      <span class="gc-title">拖一拖每个颜色的 R、G、B，看灰度亮度怎么跟着变。</span>
      <button class="gc-btn" @click="reset">回到四种状态色</button>
    </div>
    <div class="gc-row">
      <div v-for="c in colors" :key="c.name" class="gc-card">
        <div class="gc-tags"><span>彩色</span><span>灰度</span></div>
        <div class="gc-pair">
          <span class="gc-led" :style="ledStyle(c.rgb)" aria-hidden="true"></span>
          <span class="gc-led" :style="ledStyle(grayRgb(c.rgb))" aria-hidden="true"></span>
        </div>
        <div class="gc-name">{{ c.name }} ({{ c.rgb.join(', ') }})</div>
        <div class="gc-gray">灰度亮度 {{ grayOf(c.rgb).toFixed(2) }}</div>
        <div class="gc-sliders">
          <label v-for="(ch, i) in channels" :key="ch" class="gc-slider">
            <span class="gc-ch">{{ ch }}</span>
            <input type="range" min="0" max="255" v-model.number="c.rgb[i]" :aria-label="`${c.name}的${ch}通道`" />
            <span class="gc-val">{{ c.rgb[i] }}</span>
          </label>
        </div>
      </div>
    </div>
    <p class="gc-caption" :class="{ 'gc-warn': closest.diff < 0.1 }">{{ caption }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const DEFAULTS = [
  { name: '绿', rgb: [0, 200, 0] },
  { name: '黄', rgb: [255, 180, 0] },
  { name: '红', rgb: [255, 40, 40] },
  { name: '灰', rgb: [160, 160, 160] },
]
const channels = ['R', 'G', 'B']

const colors = ref(DEFAULTS.map((c) => ({ ...c, rgb: [...c.rgb] })))

// 和页面里报的数值用同一个公式：BT.601 权重的灰度转换
const grayOf = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255
const grayRgb = (rgb) => {
  const l = Math.round(grayOf(rgb) * 255)
  return [l, l, l]
}
const ledStyle = (rgb) => ({ '--gc-base': `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` })

// 灰度亮度最接近的一对，差得太近就在说明里点名
const closest = computed(() => {
  let best = null
  for (let i = 0; i < colors.value.length; i++) {
    for (let j = i + 1; j < colors.value.length; j++) {
      const diff = Math.abs(grayOf(colors.value[i].rgb) - grayOf(colors.value[j].rgb))
      if (!best || diff < best.diff) best = { a: colors.value[i], b: colors.value[j], diff }
    }
  }
  return best
})

const caption = computed(() => {
  const { a, b, diff } = closest.value
  return diff < 0.1
    ? `${a.name}和${b.name}在灰度下只差 ${diff.toFixed(2)}，打印成黑白或者开了高对比度主题，这两种状态就分不出来了。`
    : `四种颜色在灰度下最近的也差 ${diff.toFixed(2)}（${a.name}和${b.name}），都还分得开。`
})

function reset() {
  colors.value = DEFAULTS.map((c) => ({ ...c, rgb: [...c.rgb] }))
}
</script>

<style scoped>
.gc {
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  padding: 14px 16px 10px;
  margin: 4px 0 16px;
  background: var(--vp-c-bg);
}
.gc-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.gc-btn {
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 4px 12px;
  font-size: 13px;
  cursor: pointer;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}
.gc-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 720px) {
  .gc-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.gc-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 8px 8px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}
.gc-tags {
  display: flex;
  gap: 50px;
  font-size: 11px;
  color: var(--vp-c-text-3);
}
.gc-pair {
  display: flex;
  gap: 10px;
}
.gc-led {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background-color: var(--gc-base);
  background-image:
    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 40%),
    radial-gradient(circle at 50% 50%, transparent 55%, rgba(0, 0, 0, 0.35) 100%);
}
.gc-name {
  font-size: 12px;
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-mono, monospace);
}
.gc-gray {
  font-size: 12px;
  color: var(--vp-c-text-2);
}
.gc-sliders {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
}
.gc-slider {
  display: grid;
  grid-template-columns: 12px 1fr 30px;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--vp-c-text-2);
}
.gc-slider input {
  width: 100%;
  accent-color: var(--vp-c-brand-1);
}
.gc-val {
  text-align: right;
  font-family: var(--vp-font-family-mono, monospace);
}
.gc-caption {
  margin: 12px 0 0;
  font-size: 13px;
  color: var(--vp-c-text-1);
}
.gc-warn {
  color: var(--vp-c-danger-1);
}
</style>
