<script setup lang="ts">
import { onMounted, ref } from 'vue'

const controls = [
  { kind: 'field', value: '3', name: '第一个数的输入框', note: '框里现在是什么文字？这里是“3”。' },
  { kind: 'field', value: '5', name: '第二个数的输入框', note: '这个框里呢？现在是“5”。' },
  { kind: 'calculate', value: '计算', name: '“计算”按钮', note: '这一下算不算点击？如果算，程序就读取两个框里的文字。' },
  { kind: 'result', value: '8', name: '结果标签', note: '这个 8 对应哪一次输入？上次计算时，两个框里是 3 和 5。' },
]
const ready = ref(false)
const active = ref(0)
onMounted(() => { ready.value = true })
</script>

<template>
  <div class="addition">
    <div v-if="ready" class="demo">
      <div class="window">
        <div class="title">加法 <span aria-hidden="true">─　 □　 ×</span></div>
        <div class="controls">
          <button v-for="(item, i) in controls" :key="item.name" type="button"
            :class="[item.kind, { active: active === i }]"
            :aria-label="`${item.name}：${item.value}`" :aria-pressed="active === i"
            @mouseenter="active = i" @focus="active = i" @click="active = i">
            <span class="number" aria-hidden="true">{{ i + 1 }}</span>{{ item.value }}
          </button>
        </div>
      </div>
      <div class="hint">将鼠标移到控件上，点按控件或按 Tab 键查看说明。</div>
      <div class="note" aria-live="polite" aria-atomic="true">
        <span class="number">{{ active + 1 }}</span>
        <div><strong>{{ controls[active].name }}</strong><br>{{ controls[active].note }}</div>
      </div>
    </div>
    <div class="fallback" :class="{ ready }"><slot /></div>
  </div>
</template>

<style scoped>
.addition { margin: 1.5rem auto; max-width: 560px; break-inside: avoid; }
.demo { padding: 16px; background: var(--vp-c-bg-soft); border-radius: 14px; }
.window {
  color: #212936;
  background: #f4f5f7;
  border: 1px solid #bdc5cf;
  border-radius: 10px;
  box-shadow: 0 3px 10px #16263814;
}
.title { display: flex; justify-content: space-between; padding: 6px 14px; font-size: 14px; }
.controls { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 10px 16px 16px; }
.controls button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  min-height: 44px;
  font-size: 18px;
  border-radius: 6px;
  cursor: help;
}
.field, .calculate { background: white; border: 1px solid #ced3da; }
.field { border-bottom-color: #788391; }
.calculate { justify-content: center; max-width: 148px; box-shadow: 0 1px 2px #0001; }
.result { grid-column: 1; justify-self: start; }
.number {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  background: #116b60;
  color: white;
  font: 600 13px/1 sans-serif;
  border-radius: 50%;
}
.controls .active { outline: 2px solid #118375; background: #e3faf4; }
.controls button:focus-visible { outline: 3px solid #2057bf; outline-offset: 2px; }
.hint { margin: 12px 0; font-size: 13px; line-height: 1.6; color: var(--vp-c-text-2); }
.note {
  display: flex;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  background: var(--vp-c-bg);
  font-size: 15px;
  line-height: 1.6;
  min-height: 96px;
}
@media screen { .ready { display: none; } }
@media print { .demo { display: none; } }
</style>
