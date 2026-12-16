---
title: "放大系统字体、关闭动画后，界面上还剩哪些操作线索"
description: "咱们把应用字体放大看布局哪里顶不住，查动画时长归谁管，再在动画关掉后靠颜色、文字和位置把线索补回来。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 放大系统字体、关闭动画后，界面上还剩哪些操作线索

不少用户会把系统的字体调大一档，也会把系统的动画关掉，前者为了看清，后者为了省电或者眼花时不受干扰。等开关按了下去，界面就换了一个环境住，字体变大了，原来排好的布局就要重新查。动画没了之后，原来靠动效递出的反馈要另找载体。咱们把两个开关都拨了一遍，看看界面的哪里顶不住，再把丢了的线索补回来。您已经熟悉第五卷的布局约束和本卷前面的控件行为了，本篇验证过的行为都发生在 Qt 6.12.0 上。

## 字体放大以后，布局要重新查

字体是全局的，咱们一改 `QApplication::setFont()`，每个控件的理想尺寸就都该跟着重算了。这里有一个容易漏的角落，字体要是在控件创建之后才改的，已经算好的尺寸不会自动刷新。咱们用一段程序把这件事量了出来，窗口里住着咱们准备的一个按钮，改字体前后各量一次理想的尺寸，再另造一个新按钮来对比它的读数：

```cpp
QFont big = app.font();
big.setPointSize(16);
app.setFont(big);
std::printf("late sizeHint after setFont, no repolish = %d x %d\n",
            late->sizeHint().width(), late->sizeHint().height());
QPushButton fresh("应用字号");
fresh.setFont(app.font());
std::printf("fresh sizeHint at 16pt = %d x %d\n",
            fresh.sizeHint().width(), fresh.sizeHint().height());
```

笔者在 Qt 6.12.0（Linux）上编译运行了它，输出是这样的：

```text
style=fusion
hint default = 200
late sizeHint at 10pt = 80 x 26
late sizeHint after setFont, no repolish = 80 x 26
fresh sizeHint at 16pt = 98 x 39
isEffectEnabled(UI_AnimateCombo) = 0
hint after effects off = 200
```

尺寸的数字跟字体和样式走，在您的机器上会不同，hint 的三行值也随样式而变，笔者读到的是 fusion 样式给的默认。咱们把前五行数字摆在一起，差别一眼就能看出来了，老按钮在 16 磅的字体下量出来的还是 10 磅时的尺寸，新按钮量出的是 98×39。布局拿了旧尺寸排出来的窗口，文字就被裁掉了一截，这样的毛病在截图和录屏里都不容易复现，因为复现的步骤里藏着字体是后改的秘密。躲开它的办法有两个，改字体的时机放在创建控件之前，或者改完之后咱们把字体重新设回每个控件，逼着它们重新抛光了一遍。[第五卷讲过的建议尺寸、最小尺寸和尺寸策略](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)这时也是保险，字号变了，下限还是站得住的防线。

## 动画时长是样式提示给的

关动画之前咱们要弄清动画归谁管。Qt Widgets 的动画时长是一条样式的提示给出的，`QStyle::SH_Widget_Animation_Duration`，返回的是毫秒数，零就等于关掉了。咱们核对过 Qt 6.9.1 的源码，这个提示从 Qt 5.10 起就有了，`QCommonStyle` 给的默认值是 200 毫秒。树视图的展开收起读的也是这个提示，它把大于零当开关用了，毫秒数反而不读。控件各自去问样式的值，比如标签栏移动页签时问的就是这样的提示。

运行时验证它的值很简单，咱们一行 printf 就够了：

```cpp
std::printf("hint default = %d\n",
            win.style()->styleHint(QStyle::SH_Widget_Animation_Duration));
```

上面输出里读到的那一行 `hint default = 200`，就是它在 Qt 6.12.0、fusion 样式下被读到的值。样式表里留了对应的键，Qt 6.9.1 的源码里能看到 `widget-animation-duration` 这个名字（`src/widgets/styles/qstylesheetstyle.cpp`）。不过笔者在 6.12.0 上给窗口挂了 `widget-animation-duration: 0` 的样式表，再读到的还是 200，提示还是没有生效的，这一点咱们如实记录，咱们不替它打包票。

真正开关动画的官方旋钮在 `QApplication` 上，咱们调它就行：

```cpp
app.setEffectEnabled(Qt::UI_General, false);
std::printf("isEffectEnabled(UI_AnimateCombo) = %d\n",
            static_cast<int>(QApplication::isEffectEnabled(Qt::UI_AnimateCombo)));
```

笔者实测 `UI_General` 关掉之后，`UI_AnimateCombo` 的开关也跟着变成了 0，输出就在上一节程序的末尾。您在本机调试时可以用同一对函数模拟用户关掉动画的环境，不必真的去改系统的设置。

## 动画没了之后，线索住进颜色、文字和位置

动画递出的线索不少，最要紧的一条是“接到操作了”，东西动了，用户就知道程序听见了。淡出和滑入也各说各的话，一个在收走什么，一个在送来什么。一旦关掉了动画，这些线索就同时断了供，界面立刻就显得没反应了。咱们补回来的思路是给同一件事准备不依赖动画的载体。

东西从哪里来的，位置就可以说清了。折叠的面板展开之后，展开按钮所在的行会变高，咱们看得见的这一段变高本身就是线索，前提是布局真的跟着内容走了，这也是上一节的布局重查那么要紧的原因。咱们要问操作到底收到没有，颜色和文字是接得住的，按钮按下时样式给一个更深的底色，长任务的旁边放一行“正在扫描第 3 页”，比一段进度动画更能让眼花的用户定心。状态的变化留个字，拷贝完成的提示直接写“已复制 4 张照片”，动画的余韵没了，意思还在留下的文字里。

咱们建议的检查法很直接，用 `setEffectEnabled()` 把动画全关了，再把字体开到 16 磅的档位，拿键盘把主要的操作走一遍。每按一下您就问自己一句，这个反馈要是只看它的颜色、只读它的文字、只看它的位置，您还找得到吗？您找不到的那个地方，就是动画在替界面扛线索的地方，这样的走查跟[菲茨定律那一篇](/gui/07-input-and-accessibility/07-fitts-law-search-to-clear)量时间的办法是同一套路数，咱们把它排进同一轮做正合适。

第七卷到这里就收束了。这一卷里咱们跟着键盘用户走了一遍，Tab 把焦点送到哪儿、回车和输入法怎么商量，然后咱们换到指针这边，量了指向要花的时间，也量了误点落在哪里。触摸和读屏的读者接过了同一份界面，咱们给他们补上了长按的入口和控件的名字。这些角度合起来说的是一句话，界面要为手和眼都不同的用户各留一条路。第八卷换了一个话题，窗口和命令要开始登场了，第一篇讲的是[给阅读器分出正文区、工具区和状态区](/gui/08-window-commands-dialogs/01-qmainwindow-areas)，请读者从那里接着走。

## 参考与延伸

- [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html)：`SH_Widget_Animation_Duration` 提示自 Qt 5.10 起的说明。
- [Qt 文档 · QApplication](https://doc.qt.io/qt-6/qapplication.html)：`setEffectEnabled()` 与 `UI_General` 等效果的开关。
- [WCAG 2.2 · 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)：自动移动与闪烁的内容对部分用户是干扰，关动画不只是偏好。
