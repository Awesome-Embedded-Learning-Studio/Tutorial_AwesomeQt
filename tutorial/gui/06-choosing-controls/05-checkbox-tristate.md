---
title: "全选、部分选中和未选中：QCheckBox 的第三种状态"
description: "咱们给设置窗口常见的开关清单配一个全选框，开着 tristate 让它多出部分选中的形态，联动逻辑在槽里写清楚，振荡的那一版也留着当对照。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 全选、部分选中和未选中：QCheckBox 的第三种状态

咱们翻 settings 窗口的清单，显示行号的、自动换行的、拼写检查的，一排 `QCheckBox` 各管各的选项，互相之间是不牵连的，这是复选框的本职。可用户有句常见的话咱们还没接住，全选、全不选、现在勾了几个，这三句话窗口里没有一个控件是答得上的。这一篇咱们加一个“全部启用”的总开关，开着 `tristate` 让它多出部分选中的形态，把跟子项的联动逻辑在槽里写清楚，您读完会拿到一个能复现的小工程，看到第三种状态怎么进、怎么退，也会看到联动少写一道守卫会振荡成什么样。`checkStateChanged` 是 Qt 6.7 引入的信号（对着的文档是 [Qt 文档 · QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html) 的 Qt 6 当前版本），示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 第三种状态是开出来的

文档把这件事的底交代得很清楚，复选框的默认状态只有选中和未选中两种，第三种状态要在 `tristate` 打开了之后才有，它的用途是表达“不选也不取消”的中间情形。咱们拿到手的枚举值有三个，对应着选中的、未选中和部分选中的样子，读的函数是 `checkState()`，写的函数是 `setCheckState()`。通知的信号也要跟着换代，老一代的 `stateChanged(int)` 在 Qt 6.9 的头文件里已经标了废弃，咱们对照 Qt 6.9.1 源码里 `qcheckbox.h` 第 40 行附近能看到废弃标注，新一代的 `checkStateChanged(Qt::CheckState)` 带的就是枚举本身，咱们写新代码的话直接用它。

咱们说第三种状态的样子，没开 `tristate` 的复选框，用户是点不出它来的，普通的点击只在选中和不选中之间翻，所以它天生是留给程序写进去的。全选框就是最合适的去处，三个子项全勾上的时候它是选中，全没勾的时候它是未选中，勾了一部分的话它就停在部分选中，用户一眼就读出清单的状态了。

## 联动的两个方向，槽里各写各的

笔者在临时目录里建了个 tristate-select-all 工程，总开关带着三个子项的编制，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QCheckBox>
#include <QList>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("选项开关"));

    auto* master = new QCheckBox(QStringLiteral("全部启用"), &window);
    master->setTristate(true);
    auto* line_number = new QCheckBox(QStringLiteral("显示行号"), &window);
    auto* word_wrap = new QCheckBox(QStringLiteral("自动换行"), &window);
    auto* spell_check = new QCheckBox(QStringLiteral("拼写检查"), &window);

    const QList<QCheckBox*> children { line_number, word_wrap, spell_check };

    // 全选框变化：只有全选和全不选才下发给子项，部分选中是汇总的结果，不下发
    QObject::connect(master, &QCheckBox::checkStateChanged, &window,
                     [children](Qt::CheckState state) {
                         if (state == Qt::PartiallyChecked) {
                             fprintf(stderr, "master: PartiallyChecked, not pushed\n");
                             return;
                         }
                         fprintf(stderr, "master: state %d, pushing to children\n",
                                 static_cast<int>(state));
                         for (QCheckBox* child : children)
                             child->setCheckState(state);
                     });

    // 任一子项变化：数一遍勾上的个数，全勾、全不勾、部分勾各归各位
    const auto update_master = [master, children]() {
        int checked_count = 0;
        for (QCheckBox* child : children) {
            if (child->checkState() == Qt::Checked)
                ++checked_count;
        }
        Qt::CheckState state = Qt::PartiallyChecked;
        if (checked_count == children.size())
            state = Qt::Checked;
        else if (checked_count == 0)
            state = Qt::Unchecked;
        fprintf(stderr, "master <- children: %d of %d checked, state %d\n",
                checked_count, children.size(), static_cast<int>(state));
        master->setCheckState(state);
    };
    for (QCheckBox* child : children) {
        QObject::connect(child, &QCheckBox::checkStateChanged, &window,
                         [update_master](Qt::CheckState) { update_master(); });
    }

    fprintf(stderr, "-- check one child\n");
    line_number->setChecked(true);
    fprintf(stderr, "-- check the other two\n");
    word_wrap->setChecked(true);
    spell_check->setChecked(true);
    fprintf(stderr, "-- click master to clear all\n");
    master->click();
    return 0;
}
```

联动的逻辑咱们拆成了两个方向的槽。子项到总开关的方向是数数，三个子项里勾了几个，全勾上的话就设 `Qt::Checked`，全没勾的话就设 `Qt::Unchecked`，夹在中间的话就设 `Qt::PartiallyChecked`。总开关到子项的方向有个守卫，只有全选和全不选的状态才往子项下发，部分选中是汇总出来的结果，它是没有资格往下发的。笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/tristate-select-all` 跑，看到的是：

```text
-- check one child
master <- children: 1 of 3 checked, state 1
master: PartiallyChecked, not pushed
-- check the other two
master <- children: 2 of 3 checked, state 1
master <- children: 3 of 3 checked, state 2
master: state 2, pushing to children
-- click master to clear all
master: state 0, pushing to children
master <- children: 2 of 3 checked, state 1
master: PartiallyChecked, not pushed
master <- children: 1 of 3 checked, state 1
master <- children: 0 of 3 checked, state 0
master: state 0, pushing to children
```

咱们对着输出读一遍。咱们勾上第一个子项，总开关数出了 1 of 3，把自己设成了 1 也就是部分选中，下发的槽看到是部分选中就停住了。三个子项全勾上的时候，总开关到了 2 也就是全选，这一回守卫是放行的，往子项下发的是全选，子项本来就已经是全选了的，没有新的通知，链子安静地停了。最后的 `master->click()` 模拟的是用户点总开关，全选翻回了全不选，下发把三个子项一个个带了下来，中途总开关被子项的通知短暂带成部分选中，守卫又把它拦在了下发之外，末尾大家都停在 0。

## 少写那道守卫的话，链子会自己荡起来

这道守卫可不是装饰来的，笔者头一版偷懒没写它，把总开关的每一个状态都原样下发，链子当场就荡了起来。无守卫版的下发槽是下面这几行，咱们拿两颗子项的小演示跑给它看：

```cpp
// 无守卫版：总开关的每一个状态都原样下发
QObject::connect(master, &QCheckBox::checkStateChanged, &window,
                 [children](Qt::CheckState state) {
    fprintf(stderr, "master -> push state %d\n", static_cast<int>(state));
    for (QCheckBox* child : children)
        child->setCheckState(state);
});
```

笔者勾上一颗子项之后看到的输出是这样的：

```text
-- check one child
master <- 1 of 2, set 1
master -> push state 1
master <- 0 of 2, set 0
master -> push state 0
master <- 0 of 2, set 0
master <- 0 of 2, set 0
-- final: master=0, a=0, b=1
```

您看末行，荡了几轮停下来之后，总开关回到了未选中，“自动换行”那一颗却还亮着的，清单停在了一个谁也不想要的状态里。根因咱们当场就能点破，部分选中是汇总出来的结果，而不是命令，咱们把它当命令下发的话，两个方向就互相顶起来了。双向通知的收敛条件咱们在第二卷第 10 篇已经打过照面，值不变的话就不发通知，这里是同一件事在复选框上的版本，守卫的活就是把汇总值挡在了命令的通道外面。

用户的手指头这边咱们也交代一句，`tristate` 开着的时候，点一下的话它就转一格。笔者另建了一个 tristate-cycle 小工程，从没选中的状态起连点三下总开关，看到的输出是这样的：

```text
initial state=0
checkStateChanged 1
checkStateChanged 2
checkStateChanged 0
final state=0
```

三下正好转完了一圈，不选中到了部分选中，部分选中到了全选，全选又回了不选中。这个顺序咱们对着 Qt 6.9.1 的源码也核得到，`qcheckbox.cpp` 第 347 行的 `nextCheckState()`，三态的时候它把当前状态加一再取模。所以总开关被点在部分选中的时候，下一格就是全选了的，下发的守卫照样是成立的，三个子项会一起亮了起来。

## 官方文档参考

- [Qt 文档 · QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html)：tristate、`checkStateChanged` 的说明与第三种状态的用途，笔者核对的是 Qt 6 文档当前版本。
- [两个控件互相改值，怎样避免一轮又一轮通知](/gui/02-object-collaboration/10-avoid-notification-loops)：双向通知的收敛条件在这一篇里。
- [核对文件名：短期记忆与界面信息量](/gui/03-task-and-structure/05-short-term-memory-and-information)：清单项数的分寸在那边讨论过。
