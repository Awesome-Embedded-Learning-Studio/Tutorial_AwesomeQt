---
title: "QCheckBox：三态、两个信号和层级复选"
description: "点一下状态按什么次序走，半选在 isChecked() 眼里算什么，setCheckState 为什么会悄悄打开三态，setChecked 又为什么保不住半选。行为对照 Qt 6.9.1 源码。"
classes:
  - QCheckBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QCheckBox：三态、两个信号和层级复选

QCheckBox 管的是一排互不牵连的开关，您勾上哪个，程序就收到哪个的通知，别的框不会跟着动。要一圈互斥的选项，用的是 QRadioButton，它们共同的底座写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页里。复选框比单选按钮多出的本事是第三态，咱们叫它半选，本页讲的几处机制都绕着它转。

创建您只要两行，文字和父对象一起传了进去，要第三态的话再多写一句：

```cpp
#include <QCheckBox>

auto *wrap = new QCheckBox("自动换行", this);
wrap->setTristate(true);   // 要半选才写
connect(wrap, &QCheckBox::checkStateChanged, this,
        &SettingsDialog::setWrap);
```

它自己加的东西不多，数得出来的是一个 tristate 属性、一对读状态的函数和一个新信号，但是三态一开，您点一下它走哪一格，半选落在 isChecked() 眼里算什么，咱们在程序里又该怎么设怎么读，处处都和您的直觉差着一步，咱们顺着走一遍，走完了您再看页尾的工程。

## 您点一下，状态走的是哪一格

两态的复选框，您点一下它在选中和未选中之间翻，这是 QAbstractButton 留下的路。三态开了，次序就由 QCheckBox 自己定的，它的 nextCheckState() 把当前的状态加一再模三（`qcheckbox.cpp:347–356`），您点出来的循环是未选中、半选、选中，又回到了未选中。click() 的路径咱们也看了一眼，它调完了 nextCheckState() 之后跟着发的是 released 和 clicked（`qabstractbutton.cpp:364–374`），停在半选的那一下，clicked 照样发到了您的槽里。

咱们在 6.12 上跑出来的次序和源码是同一条，用户的手是能亲手点出半选来的：

```text
停在半选时点一下: checkState=2 (Checked)
再点一下: checkState=0 (Unchecked)
再点一下: checkState=1 (PartiallyChecked)
```

您不想让用户碰到它，就在 checkStateChanged 的槽里把半选拦下，把它改写成两端的状态，而半选只该由程序来算的场合，三态您不开，设值照下一节的法子走。

## 没开三态，半选也设得进去

常见的印象是半选要开了 tristate 才设得进去，咱们对着 setCheckState() 的源码看，它见到 Qt::PartiallyChecked 就把 d->tristate 改成了 true（`qcheckbox.cpp:223–225`），模式是它顺手替您开的。咱们在 6.12 上实测的输出：

```text
新框一句 setCheckState(Qt::PartiallyChecked): isTristate()=1 checkState()=1
```

设是设进去了，副作用也跟着来了：框从此进了三态模式，用户的点击成了三格一循环，您要程序独占半选，设完了您把模式关回去，setTristate(false) 补了一句在后面，再落一句两端状态的 setCheckState()。

## 半选在 isChecked() 眼里是选中的

setCheckState() 落到底走的是 setChecked()，`qcheckbox.cpp:230` 里是它递过去的判断。三个状态里只有 Unchecked 报了 false，半选和选中折成了 bool，您看到的就成了同一个值。咱们实测的输出：

```text
Unchecked 的框设成 PartiallyChecked: isChecked()=1
```

所以您连 toggled(bool)，半选时收到的也是 true，把它当成取消的担心是反的，真正的麻烦是 bool 里分不出选中与半选。您要分得清，您的槽接 checkStateChanged(Qt::CheckState)，它的参数是枚举本身，三个值各是各的。

## toggled 之外，QCheckBox 自己的两个信号

QCheckBox 的头文件里住着两个信号，新的是 checkStateChanged(Qt::CheckState)（`qcheckbox.h:43`），旧的是 stateChanged(int)，它自 6.9 起标了废弃（`qcheckbox.h:39–42`）。设状态的时候两个是一起发的（`qcheckbox.cpp:233–240`），旧信号收到的是同一个枚举折成的 int，Qt 留着它是为了老代码能编译，新写的代码您直接用新的。两态的框其实用不着它们，toggled(bool) 够您使，三态的才用得上枚举给的分辨力。

## setChecked 会把半选顶回两端

半选的框挨了一句 setChecked(true)，落到的就是选中，半选没了。带它去的是虚函数 checkStateSet()，QCheckBox 对它的实现进门就把 noChange 清成了 false（`qcheckbox.cpp:328–332`），半选的记号没了，读回来的自然是两端里的一个。咱们实测的输出：

```text
半选上 setChecked(true): checkState()=2 (Checked)
```

所以程序里设状态，您要保住半选就写 setCheckState()，写 setChecked() 的地方半选是留不住的。反过来看它也算一条现成的路，卡在半选的框，您一句 setChecked() 就把它拉回了两端。

## 点的范围比方框大

您给框旁边配了文字，用户点在了文字上，框的状态也照样翻了。QCheckBox 的 hitButton() 问的是样式的 SE_CheckBoxClickRect（`qcheckbox.cpp:318–323`），范围是样式算的，文字通常也被它圈了进去。您想收紧到只有方框能点，您在子类里重写 hitButton()，让它只认 indicator 的矩形就够了。

## 跑一跑配套的工程

入门示例的上半是三态的全选框带着三个普通子项，您点全选，子项跟着全亮或者全灭了，您单独点子项的话，全选框自己走到了半选。下半是一棵两层的 QTreeWidget，您勾父节点它往下传，您勾子节点它往上传，窗口底部的标签报着两边的选中数。

```bash
cmake -S src/examples/beginner/03-qtwidgets/20-qcheckbox-beginner -B build/qcheckbox-beginner
cmake --build build/qcheckbox-beginner
./build/qcheckbox-beginner/20-qcheckbox-beginner
```

它是个带界面的程序，终端里是没有输出的，您要看的都在窗口里。您把三个子项全勾上，全选框是选中的，全取消时它是未选中的，勾了其中一个，它停在了半选。树的半边您勾顶层节点，子项也跟着亮了，您勾底层的话，半选顺着冒了上去，底部的标签把两边的数报给您。

进阶示例摆的是一棵权限树，Administrator、Editor、Viewer 是它顶上的三个角色，您的每个角色底下挂了模块，模块底下又挂了 View、Edit、Delete 权限。您勾一个角色，九个权限一次全亮了，您勾亮单个权限，半选沿着它的路径一层层冒到了角色上。

```bash
cmake -S src/examples/advanced/03-qtwidgets/20-qcheckbox-advanced -B build/qcheckbox-advanced
cmake --build build/qcheckbox-advanced
./build/qcheckbox-advanced/20-qcheckbox-advanced
```

它同样是个带界面的程序，窗口里是咱们说的权限树，您从勾一个角色玩到勾单个权限，半选上来又退下去的路径是一眼看得完的。

## 另见

- [速查：QCheckBox](/cheatsheet/03-qtwidgets/20-qcheckbox)，创建、三态和信号的速查卡。
- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，几种按钮共用的底座。
- [手册：QRadioButton](/beginner/03-qtwidgets/19-qradiobutton)，互斥的单选按钮。
- [教程：全选、部分选中和未选中：QCheckBox 的第三种状态](/gui/06-choosing-controls/05-checkbox-tristate)，全选框和子项的联动写法。
- [教程：一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合](/gui/13-style-and-custom-widgets/02-qss-selectors-and-states)，indicator 外观的定制。
- [文档：QCheckBox（Qt 6）](https://doc.qt.io/qt-6/qcheckbox.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)，[QTreeWidgetItem](https://doc.qt.io/qt-6/qtreewidgetitem.html)。
