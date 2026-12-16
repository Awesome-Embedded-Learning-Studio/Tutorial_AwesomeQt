---
title: "选项卡、侧边导航和逐步引导的取舍"
description: "咱们用 QTabWidget、QStackedWidget 加侧栏和 QWizard 各搭一个最小示例，跑通了再拿任务长度和用户控制感来比它们。"
current_status:
  title: 示例有试跑记录
  detail: 第 3 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 选项卡、侧边导航和逐步引导的取舍

上一篇咱们把相册的页面分好了工，这一篇就轮到咱们选容器了，同一个内容咱们可以装进选项卡、侧边导航，也可以切成一段一段的引导页。三样东西在咱们嘴里听起来差别不大，用户走起来的感觉却不一样，咱们这篇就把它们各搭一个最小的示例，跑通了再比。您读过上一篇，也跟着第一卷写过多文件的工程，这些就是咱们的起点。读完之后您手里会有三个能编译运行的小工程，外加一套从任务长度和用户控制感出发的取舍依据。三个工程笔者都在 Qt 6.12.0 上编译运行过，类的行为笔者对照了 Qt 6 文档里的 [QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html)、[QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html) 和 [QWizard](https://doc.qt.io/qt-6/qwizard.html) 页面，输出都是笔者照实贴的。

## 一排选项卡，任务短的时候顺手

咱们拿相册的两种浏览方式来当内容，一个走按日期的路，一个走按相册的路，咱们用 `QTabWidget` 把它们装起来。它在 Qt 里的角色是一个标签栏加一叠页面，用户点中了哪个标签，就翻到了哪一页。咱们建一个 tab-demo 工程，`main.cpp` 咱们完整地贴在下面：

```cpp
#include <cstdio>

#include <QApplication>
#include <QLabel>
#include <QTabWidget>
#include <QVBoxLayout>

static QWidget* makePage(const QString& text)
{
    auto* page = new QWidget;
    auto* layout = new QVBoxLayout(page);
    layout->addWidget(new QLabel(text, page));
    return page;
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QTabWidget tabs;
    tabs.addTab(makePage(QStringLiteral("按拍摄日期整理")), QStringLiteral("按日期"));
    tabs.addTab(makePage(QStringLiteral("按人物相册整理")), QStringLiteral("按相册"));

    fprintf(stderr, "tab count = %d\n", tabs.count());
    fprintf(stderr, "current index = %d\n", tabs.currentIndex());
    tabs.setCurrentIndex(1);
    fprintf(stderr, "after setCurrentIndex(1), current index = %d\n", tabs.currentIndex());
    return 0;
}
```

两个标签咱们用 `addTab` 挂进去，每个标签背后都站着它自己的页面对象。笔者构建运行之后看到的输出是这样的：

```text
tab count = 2
current index = 0
after setCurrentIndex(1), current index = 1
```

计数和切换的行为跟文档说的对得上。对咱们身边的用户来说，选项卡的好处是所有的入口一排全亮着，他想去哪儿都不用问咱们，点一下就到了，代价是页面之间的内容互相看不见，入口一多起来标签栏就挤了。

## 侧边导航，把目录一直亮在旁边

侧边导航用的是另一对搭档，`QStackedWidget` 装下了页面，咱们在旁边给它配一个列表当目录。文档里的话说得很直白，`QStackedWidget` 自己不带任何翻页的手段，翻页得由咱们配一个导航控件来指路。咱们建一个 sidebar-stack 工程，`main.cpp` 咱们贴在下面：

```cpp
#include <cstdio>

#include <QApplication>
#include <QHBoxLayout>
#include <QLabel>
#include <QListWidget>
#include <QStackedWidget>
#include <QVBoxLayout>

static QWidget* makePage(const QString& text)
{
    auto* page = new QWidget;
    auto* layout = new QVBoxLayout(page);
    layout->addWidget(new QLabel(text, page));
    return page;
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    auto* sidebar = new QListWidget;
    sidebar->addItem(QStringLiteral("按日期"));
    sidebar->addItem(QStringLiteral("按相册"));

    auto* stack = new QStackedWidget;
    stack->addWidget(makePage(QStringLiteral("按拍摄日期整理")));
    stack->addWidget(makePage(QStringLiteral("按人物相册整理")));

    // 侧栏选中的行，直接换算成页面的序号
    QObject::connect(sidebar, &QListWidget::currentRowChanged,
                     stack, &QStackedWidget::setCurrentIndex);
    sidebar->setCurrentRow(0);

    fprintf(stderr, "stack count = %d, current index = %d\n",
            stack->count(), stack->currentIndex());
    sidebar->setCurrentRow(1);
    fprintf(stderr, "after sidebar row 1, stack current index = %d\n",
            stack->currentIndex());
    return 0;
}
```

连接还是咱们熟悉的四参数写法，侧栏的当前行一变，页面的序号就跟着换。笔者看到的输出如下：

```text
stack count = 2, current index = 0
after sidebar row 1, stack current index = 1
```

跟选项卡比起来的话，侧边导航多出来的是纵向的余量和层级感，目录长了咱们可以往下排，咱们还能给每项配上图标和分组，用户随时知道了自己能去哪。控制感这一项它倒是跟选项卡打平了，用户想去哪一页还是自己说了算。

## 逐步引导，把长任务切成一段一段

第三个候选是咱们要试的 `QWizard`，它把任务切成了能一页一页走的样子，用户只能顺着下一页走下去了。咱们给相册配一个导出的流程，选照片、选尺寸、完成这三页的事，一共三页的流程。咱们建一个 wizard-demo 工程，`main.cpp` 咱们贴在下面：

```cpp
#include <cstdio>

#include <QApplication>
#include <QLabel>
#include <QVBoxLayout>
#include <QWizard>
#include <QWizardPage>

static QWizardPage* makePage(const QString& title, const QString& text)
{
    auto* page = new QWizardPage;
    page->setTitle(title);
    auto* layout = new QVBoxLayout(page);
    layout->addWidget(new QLabel(text, page));
    return page;
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWizard wizard;
    wizard.addPage(makePage(QStringLiteral("选择照片"),
                            QStringLiteral("这一页勾选要导出的照片。")));
    wizard.addPage(makePage(QStringLiteral("选尺寸"),
                            QStringLiteral("这一页选导出尺寸。")));
    wizard.addPage(makePage(QStringLiteral("完成"),
                            QStringLiteral("点完成开始导出。")));

    fprintf(stderr, "page count = %d, current id = %d\n",
            wizard.pageIds().size(), wizard.currentId());
    wizard.restart();
    fprintf(stderr, "after restart, current id = %d\n", wizard.currentId());
    wizard.next();
    fprintf(stderr, "after next, current id = %d, visited count = %d\n",
            wizard.currentId(), wizard.visitedIds().size());
    wizard.back();
    fprintf(stderr, "after back, current id = %d, visited count = %d\n",
            wizard.currentId(), wizard.visitedIds().size());
    return 0;
}
```

页面的顺序就是 `addPage` 挂上去的顺序。笔者构建运行，看到的输出是：

```text
page count = 3, current id = -1
after restart, current id = 0
after next, current id = 1, visited count = 2
after back, current id = 0, visited count = 1
```

最后一行值得咱们停下来看一看。用户往后翻了一页，走过的页面就记进了足迹，他往回退了一页，当前页的足迹又被抹掉了，文档管这个叫把页面重新标成未访问的做法。引导式界面的控制感就是从这里让出去的，用户前进的路和后退的路都开着，可跳着走是办不到的，顺序是咱们在代码里定好的。

## 取舍落在任务长度和控制感上

三个工程都跑通了，咱们把它们放到一张表里比一比：

| | QTabWidget | QStackedWidget 加侧栏 | QWizard |
| ---- | ---------- | --------------------- | ------- |
| 适合的任务 | 一两步的切换 | 内容多、来回对照 | 步骤多、顺序固定的长任务 |
| 用户控制感 | 高，随便跳 | 高，随便跳 | 低，顺着走 |
| 页面数量涨了之后 | 标签栏挤 | 侧栏往下排 | 加页但要重排流程 |

咱们给的取舍是这样的：用户要频繁来回对照的，咱们就交给选项卡或者侧栏，控制感留在用户的手里。步骤之间有依赖、少一步就做不成的任务，才值得咱们请出 `QWizard`，咱们用顺序换省心。介于两者之间的，咱们回到上一篇的办法，看用户嘴里说出来的是任务还是浏览，咱们再定容器。

## 官方文档参考

- [Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html)：标签栏与页面的组织方式，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html)：不带翻页手段的页面容器，配导航控件的官方说法在这里。
- [Qt 文档 · QWizard](https://doc.qt.io/qt-6/qwizard.html)：引导式界面的页面、足迹与校验机制。

上一篇的目录咱们在 [按任务组织页面，还是按数据分类组织页面](/gui/03-task-and-structure/09-organize-by-task-or-by-data) 里已经分好了，容器定了之后，下一步咱们看同一页的四种面貌。
