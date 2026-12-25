import type { DefaultTheme } from 'vitepress'
import { readdirSync, statSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'

type SidebarItem = DefaultTheme.SidebarItem

const DOCS_ROOT = join(import.meta.dirname, '../../../tutorial')

function extractTitle(filePath: string): string | null {
  try {
    const content = readFileSync(filePath, 'utf-8')
    const fmMatch = content.match(/^---[\s\S]*?^title:\s*['"]?(.+?)['"]?\s*$/m)
    if (fmMatch) return fmMatch[1]
    const h1 = content.match(/^#\s+(.+)$/m)
    if (h1) return h1[1].replace(/\{.*?\}/g, '').trim()
  } catch { /* ignore */ }
  return null
}

function humanize(name: string): string {
  return name
    .replace(/^\d+[-]?/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

function sortEntries(a: string, b: string): number {
  const na = a.match(/^(\d+)/)?.[1]
  const nb = b.match(/^(\d+)/)?.[1]
  if (na && nb) return parseInt(na) - parseInt(nb)
  if (na) return -1
  if (nb) return 1
  return a.localeCompare(b, 'zh-CN')
}

function scanDir(dir: string, urlPrefix: string, depth = 0): SidebarItem[] {
  if (depth > 5) return []

  let entries: string[]
  try {
    entries = readdirSync(dir).filter(e =>
      !e.startsWith('.') &&
      e !== 'stylesheets' &&
      e !== 'hooks' &&
      e !== 'javascripts' &&
      e !== 'images' &&
      e !== 'public'
    )
  } catch { return [] }

  entries.sort(sortEntries)
  const items: SidebarItem[] = []

  for (const name of entries) {
    const fullPath = join(dir, name)
    if (!statSync(fullPath).isDirectory() && !name.endsWith('.md')) continue

    if (statSync(fullPath).isDirectory()) {
      const subItems = scanDir(fullPath, `${urlPrefix}/${name}`, depth + 1)
      const indexPath = join(fullPath, 'index.md')
      const title = extractTitle(indexPath) || humanize(name)

      if (subItems.length > 0) {
        items.push({
          text: title,
          link: existsSync(indexPath) ? `${urlPrefix}/${name}/` : undefined,
          items: subItems,
          collapsed: depth > 0,
        })
      } else if (existsSync(indexPath)) {
        items.push({ text: title, link: `${urlPrefix}/${name}/` })
      }
    } else if (name !== 'index.md' && name !== 'tags.md') {
      const title = extractTitle(fullPath) || humanize(name.replace(/\.md$/, ''))
      items.push({ text: title, link: `${urlPrefix}/${name.replace(/\.md$/, '')}` })
    }
  }

  return items
}

function hasContent(dir: string): boolean {
  try {
    return readdirSync(dir).some(e => e.endsWith('.md'))
  } catch { return false }
}

export function buildSidebar(): DefaultTheme.Sidebar {
  const sidebar: DefaultTheme.Sidebar = {}
  const developPage = (slug: string, fallback: string) => ({
    text: extractTitle(join(DOCS_ROOT, 'develop', `${slug}.md`)) ?? fallback,
    link: `/develop/${slug}`,
  })
  const installLink = developPage('01-install-qt', '安装 Qt 6')
  sidebar['/develop/'] = [{
    text: 'Qt 开发环境与工具',
    link: '/develop/',
    items: [
      installLink,
      developPage('02-cmake-first-project', '第一个 CMake Qt 6 工程'),
      developPage('04-debug-in-qt-creator', '在 Qt Creator 里调试'),
      developPage('05-ide-setup', 'IDE 配置'),
    ],
  }]

  const chapterNames: Record<string, string> = {
    '00': '初识图形界面程序设计',
    '01': '第一个窗口', '02': '对象之间的协作', '03': '任务与程序结构',
    '04': '字体、颜色与层次', '05': '可伸缩的窗口', '06': '选择控件',
    '07': '输入与无障碍', '08': '窗口命令与对话框', '09': '文档与文件',
    '10': '文本编辑与搜索', '11': '同一份数据的多种视图', '12': '从像素到画布',
    '13': '样式与自定义控件', '14': '设计系统与动效', '15': '读懂桌面软件',
    '16': '可中断的耗时任务', '17': '应对应用变化', '18': '测试、兼容与交付',
    '19': '网络与 Web', '20': '设备与现场数据', '21': '数据库、报表与打印',
    '22': '音视频与语音', '23': '从 Widgets 到 QML', '24': 'GPU 与三维图形',
  }
  sidebar['/gui/'] = scanDir(join(DOCS_ROOT, 'gui'), '/gui').map(chapter => {
    const number = chapter.items?.[0]?.link?.match(/^\/gui\/(\d+)-/)?.[1]
    if (!number) return chapter
    // 第一节引用公共安装指南，让后续节号与正文里的引用保持一致。
    if (number === '01') chapter.items?.unshift(installLink)
    return { ...chapter, text: `${number}　${chapterNames[number] ?? chapter.text}`, collapsed: true }
  })

  const beginnerNew = join(DOCS_ROOT, 'beginner')
  if (hasContent(beginnerNew)) {
    sidebar['/beginner/'] = scanDir(beginnerNew, '/beginner')
  }
  const expertNew = join(DOCS_ROOT, 'expert')
  if (hasContent(expertNew)) {
    const items = scanDir(expertNew, '/expert')
    if (items.length > 0) {
      sidebar['/expert/'] = items
    }
  }

  // 速查专栏：手册页里的速查表单独成卡，目录按手册的模块目录镜像
  const cheatsheetRoot = join(DOCS_ROOT, 'cheatsheet')
  if (hasContent(cheatsheetRoot)) {
    const items = scanDir(cheatsheetRoot, '/cheatsheet')
    if (items.length > 0) {
      sidebar['/cheatsheet/'] = items
    }
  }

  // journey 线：做项目、做控件，按主题组织，控件当载体
  const journeyRoot = join(DOCS_ROOT, 'journey')
  if (hasContent(journeyRoot)) {
    sidebar['/journey/'] = scanDir(journeyRoot, '/journey')
  }

  // 旧版教程归档在 tutorial/legacy/ 下（issue #35），侧栏与网址统一带 legacy 前缀
  const legacyRoot = join(DOCS_ROOT, 'legacy')

  const beginnerDir = join(legacyRoot, 'beginner')
  if (hasContent(beginnerDir)) {
    sidebar['/legacy/beginner/'] = scanDir(beginnerDir, '/legacy/beginner')
  }

  const engineeringDir = join(legacyRoot, 'engineering')
  if (hasContent(engineeringDir)) {
    sidebar['/legacy/engineering/'] = scanDir(engineeringDir, '/legacy/engineering')
  }

  const advancedDir = join(legacyRoot, 'advanced')
  if (hasContent(advancedDir)) {
    const items = scanDir(advancedDir, '/legacy/advanced')
    if (items.length > 0) {
      sidebar['/legacy/advanced/'] = items
    }
  }

  const expertDir = join(legacyRoot, 'expert')
  if (hasContent(expertDir)) {
    const items = scanDir(expertDir, '/legacy/expert')
    if (items.length > 0) {
      sidebar['/legacy/expert/'] = items
    }
  }

  return sidebar
}
