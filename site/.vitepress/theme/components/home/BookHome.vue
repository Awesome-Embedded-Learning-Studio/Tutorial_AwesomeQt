<script setup lang="ts">
import { withBase } from 'vitepress'

const books = [
  { title: '图形界面编程', description: '从第一个窗口到完整的桌面应用', href: '/gui/' },
  { title: 'Qt 使用手册', description: '按模块查找类、函数与示例', href: '/beginner/' },
  { title: 'Qt 速查', description: '按类名查信号、属性与常用函数', href: '/cheatsheet/' },
  { title: 'Qt 源码分析', description: '对照 Qt 6.9.1 阅读实现', href: '/expert/' },
]
</script>

<template>
  <main class="library">
    <section class="cover">
      <img :src="withBase('/qt-workbench.svg')" width="530" height="410"
           alt="桌面上运行 Qt 应用的显示器和嵌入式开发板" />
      <div>
        <small>AWESOME QT　/　技术丛书</small>
        <h1>Qt 6<br /> 图形界面编程</h1>
        <p>用 C++ 和 Qt Widgets<br />为 PC 和嵌入式设备开发图形界面。</p>
        <a class="start" :href="withBase('/gui/01-first-window/01-install-qt')">开始阅读　→</a>
        <a :href="withBase('/gui/')">浏览目录</a>
      </div>
    </section>
    <nav aria-label="丛书目录">
      <a v-for="(book, index) in books" :key="book.href" :href="withBase(book.href)">
        <i>0{{ index + 1 }}</i>{{ book.title }}
        <span>{{ book.description }}</span>
      </a>
    </nav>
    <div class="resources">
      <a href="https://github.com/Awesome-Embedded-Learning-Studio/Tutorial_AwesomeQt/tree/main/src/examples">示例工程 ↗</a>
      <a :href="withBase('/legacy/')">旧版归档</a>
    </div>
  </main>
</template>

<style scoped>
.library { width: min(88%, 1180px); margin: auto; color: var(--aq-ink); }
.cover { display: grid; grid-template-columns: 50% 1fr; align-items: center; gap: 6%; padding: clamp(48px, 6vw, 96px) 0; }
img { width: 100%; height: auto; }
:global(.dark) .cover img { filter: brightness(.83); }
small { color: var(--vp-c-brand-1); font: 13px var(--aq-mono); letter-spacing: .12em; }
h1 { font-size: clamp(38px, 5.4vw, 72px); font-weight: 700; line-height: 1.22; letter-spacing: -.035em; margin: 20px 0; }
p { color: var(--vp-c-text-2); font-size: clamp(17px, 1.5vw, 21px); line-height: 1.85; margin-bottom: 32px; }
a { font-weight: 600; }
a:hover { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 5px; }
.start { background: var(--vp-c-brand-1); color: var(--vp-c-bg); display: inline-block; padding: 13px 24px; margin-right: 26px; border-radius: 6px; }
.start:hover { background: var(--vp-c-brand-2); color: var(--vp-c-bg); text-decoration: none; }
nav { border-block: 1px solid var(--vp-c-divider); display: grid; grid-template-columns: repeat(4, 1fr); column-gap: 24px; }
nav a { padding: 32px 0; font-size: clamp(19px, 1.8vw, 24px); }
i { color: var(--vp-c-brand-1); font: italic 22px Georgia, serif; margin-right: 16px; }
span { display: block; font-size: 15px; font-weight: 400; color: var(--vp-c-text-2); margin-top: 12px; }
.resources { display: flex; justify-content: flex-end; gap: 24px; padding: 24px 0 48px; color: var(--vp-c-text-2); font-size: 14px; }
@media (max-width: 1020px) {
  nav { grid-template-columns: repeat(2, 1fr); }
  nav a:nth-child(n+3) { border-top: 1px solid var(--vp-c-divider); }
}
@media (max-width: 760px) {
  .cover { display: flex; flex-direction: column; gap: 24px; text-align: center; padding: 24px 0 40px; }
  img { width: min(82%, 320px); }
  h1 { margin: 12px 0; font-size: clamp(30px, 8vw, 42px); }
  h1 br { display: none; }
  p { margin-bottom: 20px; }
  nav { grid-template-columns: 1fr; }
  nav a { padding: 20px 0; }
  nav a + a { border-top: 1px solid var(--vp-c-divider); }
  span { margin-top: 5px; }
}
</style>
