<script setup lang="ts">
import { onMounted, ref } from 'vue'

type Owner = 'system' | 'app'
interface Part {
  name: string
  note: string
  owner: Owner
  // 命中区域，和底图的 viewBox 同一坐标系
  box: [number, number, number, number]
  // 边框只有一圈线可点，用描边而不是填充接收指针
  ring?: boolean
}

const parts: Part[] = [
  { name: '边框', note: '窗口最外面的一圈细线，和标题栏一样由窗口系统画出来。', owner: 'system', box: [50, 92, 740, 440], ring: true },
  { name: '标题栏', note: '左边是图标和标题文字，右边是最小化、最大化、关闭三个按钮。', owner: 'system', box: [50, 92, 740, 44] },
  { name: '菜单栏', note: '一排菜单名，点开一个，下面垂下一列菜单项，一项对应一条命令。', owner: 'app', box: [50, 136, 740, 32] },
  { name: '工具栏', note: '把最常用的命令做成图标摆在手边，保存在这里往往也有一份。', owner: 'app', box: [50, 168, 740, 40] },
  { name: '编辑区', note: '您敲的字落在这里，字后面那根竖线是光标。', owner: 'app', box: [50, 208, 714, 288] },
  { name: '滚动条', note: '内容比窗口长的时候，拖它翻看前后的内容。', owner: 'app', box: [764, 208, 24, 288] },
  { name: '状态栏', note: '最底下的一条，这里显示光标在第几行第几列。', owner: 'app', box: [50, 496, 740, 36] },
]
const ownerName: Record<Owner, string> = {
  system: '窗口系统画的',
  app: '客户区，归程序支配',
}

const ready = ref(false)
const active = ref(0)
onMounted(() => { ready.value = true })
</script>

<template>
  <div class="editor-window">
    <div v-if="ready" class="demo">
      <svg class="scene" viewBox="0 0 820 548" role="group" aria-label="文本编辑器窗口的各个部件">
        <!-- 图例 -->
        <g class="legend">
          <rect x="50" y="36" width="14" height="14" rx="3" class="swatch system" />
          <text x="72" y="48">边框和标题栏：窗口系统画的</text>
          <rect x="50" y="60" width="14" height="14" rx="3" class="swatch app" />
          <text x="72" y="72">客户区：归程序支配，在 Qt 眼里每一块都是控件</text>
        </g>

        <clipPath id="editor-window-clip"><rect x="50" y="92" width="740" height="440" rx="10" /></clipPath>

        <!-- 底图 -->
        <g class="art" clip-path="url(#editor-window-clip)">
          <rect x="50" y="92" width="740" height="440" fill="#ffffff" />
          <rect x="50" y="92" width="740" height="44" fill="#fdeacc" />
          <rect x="70" y="104" width="16" height="16" rx="3" fill="#9ca3af" />
          <text x="96" y="120" font-size="15" fill="#1f2937">笔记.txt - 文本编辑器</text>
          <line x1="665" y1="118" x2="681" y2="118" class="icon" />
          <rect x="714" y="112" width="12" height="12" class="icon" />
          <path d="M761,111 l12,12 M773,111 l-12,12" class="icon" />

          <rect x="50" y="136" width="740" height="32" fill="#f9fafb" />
          <text x="72" y="157" font-size="15" fill="#1f2937">文件</text>
          <text x="128" y="157" font-size="15" fill="#1f2937">编辑</text>
          <text x="184" y="157" font-size="15" fill="#1f2937">查看</text>
          <text x="240" y="157" font-size="15" fill="#1f2937">帮助</text>

          <rect x="50" y="168" width="740" height="40" fill="#f3f4f6" />
          <rect x="64" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <path d="M72,179 h6 l4,4 v10 h-10 z" fill="#ffffff" stroke="#4b5563" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M78,179 v4 h4" class="icon" stroke-width="1.3" />
          <rect x="100" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <path d="M106,192 v-10 h5 l2,2 h7 v8 z" fill="#ffffff" stroke="#4b5563" stroke-width="1.3" stroke-linejoin="round" />
          <rect x="136" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <path d="M142,179 h10 l4,4 v10 h-14 z" fill="#ffffff" stroke="#4b5563" stroke-width="1.3" stroke-linejoin="round" />
          <rect x="145" y="179" width="8" height="5" fill="#4b5563" />
          <rect x="145" y="188" width="8" height="5" fill="none" stroke="#4b5563" stroke-width="1.3" />
          <line x1="172" y1="176" x2="172" y2="200" stroke="#d1d5db" />
          <rect x="184" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <path d="M189,181 a6,6 0 1 0 7,-1" class="icon" />
          <path d="M193,176 l3,4 l-4,2" class="icon" />
          <rect x="220" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <path d="M231,181 a6,6 0 1 1 -7,-1" class="icon" />
          <path d="M227,176 l-3,4 l4,2" class="icon" />
          <line x1="256" y1="176" x2="256" y2="200" stroke="#d1d5db" />
          <rect x="268" y="174" width="28" height="28" rx="5" fill="#ffffff" stroke="#d1d5db" />
          <circle cx="279" cy="185" r="4.5" class="icon" />
          <line x1="282.5" y1="188.5" x2="287" y2="193" class="icon" />

          <rect x="50" y="208" width="44" height="288" fill="#f3f4f6" />
          <g font-size="14" fill="#9ca3af" text-anchor="middle">
            <text x="72" y="236">1</text>
            <text x="72" y="264">2</text>
            <text x="72" y="292">3</text>
            <text x="72" y="320">4</text>
            <text x="72" y="348">5</text>
            <text x="72" y="376">6</text>
            <text x="72" y="404">7</text>
            <text x="72" y="432">8</text>
            <text x="72" y="460">9</text>
          </g>
          <g font-size="16" fill="#111827">
            <text x="94" y="236">今天把窗口拆开认了一遍。</text>
            <text x="94" y="264">边框和标题栏是窗口系统画的，</text>
            <text x="94" y="292" textLength="208">剩下的那一整块归程序支配。</text>
          </g>
          <line x1="304" y1="279" x2="304" y2="297" stroke="#111827" stroke-width="2" />

          <rect x="764" y="208" width="24" height="288" fill="#e5e7eb" />
          <rect x="768" y="232" width="16" height="90" rx="4" fill="#b8bec7" />

          <rect x="50" y="496" width="740" height="36" fill="#f3f4f6" />
          <g font-size="13" fill="#4b5563">
            <text x="72" y="519">第 3 行，第 15 列</text>
            <text x="580" y="519">UTF-8</text>
            <text x="672" y="519">CRLF</text>
            <text x="768" y="519" text-anchor="end">100%</text>
          </g>
        </g>
        <rect x="50" y="92" width="740" height="440" rx="10" class="frame" />

        <!-- 当前部件的高亮 -->
        <g class="lights" clip-path="url(#editor-window-clip)">
          <template v-for="(p, i) in parts" :key="p.name">
            <rect v-if="active === i" :x="p.box[0]" :y="p.box[1]" :width="p.box[2]" :height="p.box[3]"
              :rx="p.ring ? 10 : 0" :class="[p.owner, { ring: p.ring }]" />
          </template>
        </g>

        <!-- 编号 -->
        <g class="numbers">
          <circle cx="28" cy="400" r="13" class="dot system" /><text x="28" y="405" class="num">1</text>
          <line x1="41" y1="400" x2="48" y2="400" stroke="#e8913a" stroke-width="2" />
          <circle cx="460" cy="114" r="13" class="dot system" /><text x="460" y="119" class="num">2</text>
          <circle cx="460" cy="152" r="13" class="dot app" /><text x="460" y="157" class="num">3</text>
          <circle cx="460" cy="188" r="13" class="dot app" /><text x="460" y="193" class="num">4</text>
          <circle cx="460" cy="400" r="13" class="dot app" /><text x="460" y="405" class="num">5</text>
          <circle cx="746" cy="430" r="13" class="dot app" /><text x="746" y="435" class="num">6</text>
          <line x1="759" y1="430" x2="764" y2="430" stroke="#1f6b5b" stroke-width="2" />
          <circle cx="460" cy="514" r="13" class="dot app" /><text x="460" y="519" class="num">7</text>
        </g>

        <!-- 接收指针和键盘焦点的命中区域 -->
        <g class="hits">
          <template v-for="(p, i) in parts" :key="p.name">
            <rect :x="p.box[0]" :y="p.box[1]" :width="p.box[2]" :height="p.box[3]"
              :class="['hit', { ring: p.ring }]" tabindex="0" role="button"
              :aria-label="`${p.name}：${ownerName[p.owner]}`" :aria-pressed="active === i"
              @mouseenter="active = i" @focus="active = i" @click="active = i" />
          </template>
        </g>
      </svg>

      <div class="hint">将鼠标移到部件上，点按部件或按 Tab 键查看说明。示意图按 Windows 上常见的摆法画，macOS 的菜单栏横在屏幕顶部，不在窗口里。</div>

      <div class="note" aria-live="polite" aria-atomic="true">
        <span class="number" :class="parts[active].owner" aria-hidden="true">{{ active + 1 }}</span>
        <div>
          <strong>{{ parts[active].name }}</strong>
          <span class="owner" :class="parts[active].owner">{{ ownerName[parts[active].owner] }}</span>
          <br>{{ parts[active].note }}
        </div>
      </div>
    </div>
    <div class="fallback" :class="{ ready }"><slot /></div>
  </div>
</template>

<style scoped>
.editor-window { margin: 1.5rem auto; max-width: 760px; break-inside: avoid; }
.demo { padding: 16px; background: var(--vp-c-bg-soft); border-radius: 14px; }
.scene { display: block; width: 100%; height: auto; }
.scene text { font-family: 'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', 'Source Han Sans SC', 'Segoe UI', system-ui, sans-serif; }
.legend text { font-size: 15px; fill: var(--vp-c-text-1); }
.swatch.system { fill: #e8913a; }
.swatch.app { fill: #1f6b5b; }
.art, .frame, .numbers { pointer-events: none; }
.frame { fill: none; stroke: #e8913a; stroke-width: 3; }
.icon { fill: none; stroke: #4b5563; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.dot.system { fill: #e8913a; }
.dot.app { fill: #1f6b5b; }
.num { font-size: 14px; font-weight: 700; fill: #ffffff; text-anchor: middle; }

.lights { pointer-events: none; }
.lights rect { stroke-width: 2; }
.lights rect.system { fill: rgba(232, 145, 58, 0.22); stroke: #e8913a; }
.lights rect.app { fill: rgba(17, 131, 117, 0.14); stroke: #118375; }
.lights rect.ring { fill: none; stroke-width: 5; }

.hit { fill: transparent; stroke: transparent; stroke-width: 0; pointer-events: all; cursor: help; }
.hit.ring { fill: none; stroke-width: 14; pointer-events: stroke; }
.hit:focus-visible { stroke: #2057bf; stroke-width: 3; }
.hit.ring:focus-visible { stroke: rgba(32, 87, 191, 0.45); stroke-width: 14; }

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
.note .number {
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
.note .number.system { background: #d97f2a; }
.note .owner {
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  vertical-align: 2px;
  color: #fff;
}
.note .owner.system { background: #d97f2a; }
.note .owner.app { background: #116b60; }
@media screen { .ready { display: none; } }
@media print { .demo { display: none; } }
</style>
