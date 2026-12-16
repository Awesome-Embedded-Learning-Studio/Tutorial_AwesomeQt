---
title: "执行一次命令还是保持一种状态：从 QAbstractButton 看按钮行为"
description: "把设置窗口的增大按钮和一个可勾选的夜间模式按钮放在一起，咱们用一次真实的点击看 pressed、toggled、released、clicked 四条信号的出场顺序，再弄清 autoExclusive 是在哪些按钮之间才生效的。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 执行一次命令还是保持一种状态：从 QAbstractButton 看按钮行为

您照第一卷把 reader-settings 工程搭到今天，咱们手里已经有一颗“增大字号”按钮了，它点一下就把字号涨了上去，点完什么都不留。这一篇咱们请第二颗按钮进场，一个夜间模式的开关，它的长相跟增大按钮一样，脾气却是不同的，点了下去状态就留在按钮身上了，再点一下的话它才让位。您读完会拿到一份能复现的实验输出，看到一次点击里四条信号的出场顺序，也会弄明白 `autoExclusive` 是在哪些按钮之间才生效的。本篇对照的是 Qt 6.9.1 的源码，示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 命令按钮和状态按钮，差在一道 checkable 属性上

咱们把两颗按钮摆在一起看，它们都是 `QPushButton` 的直系子类，都是从 `QAbstractButton` 继承来的，这个基类把按下、弹起、切换状态的活全包了。两类按钮的分界在 `checkable` 这道属性上，它在 [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) 里的说法是，按钮能不能保持被选中的状态，它的默认值是 false。增大按钮的这道属性咱们没动过，所以每回点都是执行一次命令，点完就回到原来的样子。夜间模式按钮咱们给它 `setCheckable(true)`，它就有了两种身份，弹起来之后还带着选中与否的记号，`isChecked()` 咱们随时能问它一声。

所以咱们挑按钮的时候，问题落在用户的意图上，这个控件表达的是一次动作，还是一种要停留的状态？要动作的话就交给普通按钮，要状态的话就开 `checkable`，粗体开关、自动换行开关都是后者的同伙。

## 一次点击，四条信号排队出场

状态按钮好用了，可咱们要接哪条信号，得看清一次点击里都发生了什么。笔者在临时目录里建了个 checked-buttons 工程，咱们在窗口里摆了夜间模式按钮和一对字体按钮，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QPushButton>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("可勾选按钮"));

    auto* night_mode = new QPushButton(QStringLiteral("夜间模式"), &window);
    night_mode->setCheckable(true);

    auto* song_ti = new QPushButton(QStringLiteral("宋体"), &window);
    song_ti->setCheckable(true);
    song_ti->setAutoExclusive(true);
    auto* hei_ti = new QPushButton(QStringLiteral("黑体"), &window);
    hei_ti->setCheckable(true);
    hei_ti->setAutoExclusive(true);

    QObject::connect(night_mode, &QPushButton::pressed, &app,
                     [] { fprintf(stderr, "night_mode: pressed\n"); });
    QObject::connect(night_mode, &QPushButton::toggled, &app,
                     [](bool checked) {
                         fprintf(stderr, "night_mode: toggled, checked = %d\n", checked);
                     });
    QObject::connect(night_mode, &QPushButton::released, &app,
                     [] { fprintf(stderr, "night_mode: released\n"); });
    QObject::connect(night_mode, &QPushButton::clicked, &app,
                     [](bool checked) {
                         fprintf(stderr, "night_mode: clicked, checked = %d\n", checked);
                     });
    QObject::connect(song_ti, &QPushButton::toggled, &app,
                     [](bool checked) {
                         fprintf(stderr, "song_ti: toggled, checked = %d\n", checked);
                     });
    QObject::connect(hei_ti, &QPushButton::toggled, &app,
                     [](bool checked) {
                         fprintf(stderr, "hei_ti: toggled, checked = %d\n", checked);
                     });

    fprintf(stderr, "-- click night_mode twice\n");
    night_mode->click();
    night_mode->click();
    fprintf(stderr, "-- click song_ti, then hei_ti\n");
    song_ti->click();
    hei_ti->click();
    return 0;
}
```

咱们看这段里的 `click()`，它是程序替用户点了一下，等于把鼠标按下和弹起的整段流程走了一遍。笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/checked-buttons` 跑，看到的是：

```text
-- click night_mode twice
night_mode: pressed
night_mode: toggled, checked = 1
night_mode: released
night_mode: clicked, checked = 1
night_mode: pressed
night_mode: toggled, checked = 0
night_mode: released
night_mode: clicked, checked = 0
-- click song_ti, then hei_ti
song_ti: toggled, checked = 1
song_ti: toggled, checked = 0
hei_ti: toggled, checked = 1
```

您看头一组输出，一次点击里四条信号是排着队来的，`pressed` 报告的是按下，接着 `toggled` 报告状态切成了选中，随后 `released` 报告的是弹起，`clicked` 在末尾收的尾。这个顺序咱们在源码里能对上号，Qt 6.9.1 的 `qtbase/src/widgets/widgets/qabstractbutton.cpp` 第 825 行起的 `QAbstractButton::click()`，它发出的是 pressed，中间走了 `nextCheckState()` 把状态切掉，然后发的才是 released 和 clicked。还有一处咱们要留意，`clicked` 带的那个布尔参数是点击之后的状态，第一次点击它带的是 1，第二次带的才是 0，`toggled` 带的也是同一个东西。所以咱们接信号的时候就能分派任务了，执行命令的活交给 `clicked`，关心状态的活交给 `toggled`，它们各管各的。

## autoExclusive 把一组按钮编成单选

第二组输出咱们接着看。宋体按钮点下去就是选中的，黑体按钮点下去的时候，输出里冒出来的是 `song_ti: toggled, checked = 0`，然后才是黑体的选中，这就是 `autoExclusive` 的互斥，同属一个父控件的按钮开了它就自动编成一组，组里同时只能有一颗是选中的。文档在 [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) 里写明了它的默认值是关着的，单选按钮天生就是例外的，这句话笔者对着 Qt 6.9.1 源码里 `qradiobutton.cpp` 第 58 行附近的类说明核实过。

这个实验里还藏着一条文档没往显眼处写的限制，咱们是绕了弯才看清的。第一版演示里笔者只给黑体按钮开了 `autoExclusive`，宋体那颗漏了，结果互斥完全没生效，选中了的宋体纹丝不动。咱们追到源码才明白，Qt 6.9.1 的 `qabstractbutton.cpp` 第 153 行起的 `queryButtonList()`，它第 158 行起的过滤把没开 `autoExclusive` 的兄弟剔了出去，第 176 行的 `queryCheckedButton()` 再在这批过滤后的名单里找选中者。所以互斥是双向的，组里的每个按钮都得开着它，缺了成员，那个成员就游离在组的外面。您想再细一步的话，第 593 行还留了一道挡板，互斥组里已经选中的那个，`setChecked(false)` 会被源码直接挡了回去，单选组的选中项不能靠编程改成不选，这跟普通可勾选按钮是不一样的。

互斥的活做到复杂了，比如咱们有两组互斥按钮要共用一个父控件，咱们就请 [QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html) 出场，它是纯逻辑的分组，不画任何的东西，文档里把这个用法的说明交代得很清楚。

## 命令交给 clicked，状态交给 toggled

咱们回到设置窗口，增大字号按钮咱们保持原样，接 `clicked` 干执行命令的活。夜间模式这类开关咱们开上 `checkable`，接 `toggled` 等状态落地，界面上别的元素跟着它变。字体要是咱们想给用户提供几种选一种，就摆一组开了 `autoExclusive` 的按钮，互斥的活 Qt 替咱们干了。挑选的问句就一句，用户点下它的时候，要的是程序替他办事，还是程序帮他把状态留了下来。下一篇咱们沿着按钮的线索继续走，看工具栏里的 `QToolButton` 和表单底部的 `QPushButton` 各自该站在哪。

## 官方文档参考

- [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)：checkable、autoExclusive 和四条信号的说明，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html)：互斥分组的纯逻辑方案。
- [给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化](/gui/01-first-window/06-increase-button-and-logs)：增大按钮的来历在这一篇里。
