import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import type { Theme } from 'vitepress'
import BookHome from './components/home/BookHome.vue'
import BookContents from './components/BookContents.vue'
import CardGrid from './components/CardGrid.vue'
import CardLink from './components/CardLink.vue'
import FontSizeSwitcher from './components/FontSizeSwitcher.vue'
import ResizableSidebar from './components/ResizableSidebar.vue'
import SidebarRail from './components/SidebarRail.vue'
import StatusToast from './components/StatusToast.vue'
import ReadingProgress from './components/ReadingProgress.vue'
import ModuleCard from './components/ModuleCard.vue'
import ChapterHero from './components/ChapterHero.vue'
import MermaidLightbox from './components/MermaidLightbox.vue'
import SignalFlow from './components/SignalFlow.vue'
import GrayscaleCompare from './components/GrayscaleCompare.vue'
import AdditionWindow from './components/AdditionWindow.vue'
import EditorWindow from './components/EditorWindow.vue'
import { setupMermaid } from './mermaid-client'
import './custom.css'
import './article-code.css'
import './article-quote.css'

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'layout-top': () => [
        h(ReadingProgress),
        h(StatusToast),
        h(ResizableSidebar),
        h(SidebarRail),
        h(MermaidLightbox),
      ],
      // 字号切换器：桌面顶栏右侧 + 移动端汉堡菜单展开后
      'nav-bar-content-after': () => h(FontSizeSwitcher),
      'nav-screen-content-after': () => h(FontSizeSwitcher),
    })
  },
  setup() {
    setupMermaid()
  },
  enhanceApp({ app }) {
    app.component('BookHome', BookHome)
    app.component('BookContents', BookContents)
    app.component('CardGrid', CardGrid)
    app.component('CardLink', CardLink)
    app.component('ModuleCard', ModuleCard)
    app.component('ChapterHero', ChapterHero)
    // 文章内嵌交互图例：信号投递路径演示（beginner/01-qtbase/02-signal-slot 首用）
    app.component('SignalFlow', SignalFlow)
    // 文章内嵌交互图例：颜色与灰度亮度对比，拖 RGB 看灰度下还分不分得开（journey/status-led 首用）
    app.component('GrayscaleCompare', GrayscaleCompare)
    app.component('AdditionWindow', AdditionWindow)
    // 文章内嵌交互图例：编辑器窗口的七个部件，移到部件上看名称和归属（gui/00-gui-bootstrap/03-anatomy-of-a-window 首用）
    app.component('EditorWindow', EditorWindow)
  },
} satisfies Theme
