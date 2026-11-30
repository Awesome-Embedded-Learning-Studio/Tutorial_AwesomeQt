import type { DefaultTheme } from 'vitepress'

// 教程分三条线（issue #35）：入门（旧入门+进阶合并）、Qt 源码分析（旧专家）、journey（待建）。
// 旧版整套归档在 tutorial/legacy/，停止维护，只作素材。
export const navZh: DefaultTheme.NavItem[] = [
  { text: '首页', link: '/' },
  { text: '入门', link: '/beginner/' },
  { text: 'Qt 源码分析', link: '/expert/' },
  {
    text: '旧版教程',
    items: [
      { text: '总入口', link: '/legacy/' },
      { text: '入门教程', link: '/legacy/beginner/' },
      { text: '进阶教程', link: '/legacy/advanced/' },
      { text: '专家教程', link: '/legacy/expert/' },
      { text: '实例文档', link: '/legacy/engineering/' },
    ],
  },
]
