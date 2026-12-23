---
title: "在调试器里辨认窗口、子控件和布局对象"
description: "在 Qt Creator 的调试器里把 SettingsWindow、它的子控件和布局对象一个个认出来：变量视图怎么看，children() 和 findChildren() 的真实输出长什么样，objectName 为空时对象怎么混成一片，给控件起名之后一切怎么对上号。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 在调试器里辨认窗口、子控件和布局对象

窗口关掉的时候，咱们上一卷留了个问题没答：那一串对象谁删谁、按什么顺序删。咱们想回答它，咱们就得把这些对象一个个认出来，这一篇干的就是这件事：您在 Qt Creator 的调试器里停一次断点，咱们把 `SettingsWindow` 本体、它的子控件和布局对象一个个认过去。本篇用到的代码笔者在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 下编译运行过，涉及 Qt 行为的地方咱们对照了 Qt 6.9.1 的文档和源码，出处咱们随文标注。咱们读完这一篇，您就能随手指着一个窗口说出它名下有哪些对象、各自归谁，第二卷开篇问的“归谁管”题咱们也就接得住了。

您手里的工程应该还是上一篇收尾时的手写版 `reader-settings/`，三个控件咱们都挂在窗口名下，日志和断点您也用熟了。要是您刚才去 04 篇的 Designer 版逛了一圈，您就按那一篇结尾的办法回到手写版，咱们这边所有实验都在手写版上做。

## 断点停住后，窗口长什么样

咱们在 `applyFontSize` 的第一行打断点（就是加了 `qDebug` 的那个槽），咱们按 F5 启动调试，您点一下“增大字号”，您就看到程序停在红点上。底下的视图页里有个变量视图（Locals），咱们能在里面看到 `pointSize` 和 `this` 两个名字：`pointSize` 是传进来的字号，`this` 就是咱们这个 `SettingsWindow`。

`this` 前面有个小三角等着您，您点开它，Qt Creator 就把对象一层层展开给咱们看。咱们看到最外层是 `SettingsWindow`，往下翻能看到它继承来的 `QWidget`，再往下还有 `QObject` 的内部数据。咱们自己加的 `preview_label_`、`font_size_spin_`、`increase_button_` 三个指针也在里面，每个指针展开又是一个完整的控件对象。具体的显示格式随 Qt Creator 版本略有差别，您以本机的显示为准就好。

咱们在这里会碰上一个不方便的地方：控件对象一多，光看类型和地址，咱们分不清谁是谁。三个指针咱们还好认，咱们看指针名字就有线索了，可布局里的对象、控件内部悄悄带着的对象，变量视图里咱们就得一个个展开翻。调试器给咱们看的是内存的形状，咱们想要一份念得出来的清单，咱们就自己动手把它打出来。

## 把对象清单打出来看

Qt 给了咱们现成的清单接口：`children()` 返回一个 `QObject` 直接孩子的列表，每个对象都用 `metaObject()->className()` 报自己的类名、用 `objectName()` 报自己的名字。咱们临时把 `main.cpp` 换成下面这样（跑完咱们就换回去）：

```cpp
#include <cstdio>
#include <QApplication>
#include "settings_window.h"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    SettingsWindow window;

    const QList<QObject*> kids = window.children();
    std::fprintf(stderr, "构造完还没命名，children() 里 %d 个对象：\n", kids.size());
    for (QObject* kid : kids) {
        std::fprintf(stderr, "  %-12s objectName=\"%s\"\n",
                     kid->metaObject()->className(), kid->objectName().toUtf8().constData());
    }

    return 0;
}
```

咱们在本机跑出来的真实输出是这样的：

```text
构造完还没命名，children() 里 5 个对象：
  QLabel       objectName=""
  QLabel       objectName=""
  QSpinBox     objectName=""
  QPushButton  objectName=""
  QVBoxLayout  objectName=""
```

咱们陪您读一遍。两个 `QLabel` 是按创建顺序排的：头一个是预览文字，第二个就是咱们第 1 篇里摆的那行字号标签，咱们当时只把它存进过局部变量 `size_label`，成员指针里咱们没给它留位置，所以光看成员咱们翻不到它。`QVBoxLayout` 也在孩子的名单里，布局是一个货真价实的对象，画布上的辅助线才不是，咱们得给它找个爹安身。名字一栏在咱们眼前全是空字符串，咱们想找字号输入框的话，咱们就只能靠类型加顺序来猜。

`children()` 只给咱们报直接孩子。咱们换 `findChildren<QObject*>()` 递归地找一遍（把上面取清单的那一行换成它即可），连孙辈都给咱们翻出来，这个实验咱们放在下一节跟命名版一起跑，您马上就能看到名单变长的样子。清单法有个好处是它不依赖任何界面：咱们在调试器里也能干同样的事，在变量视图底部的表达式输入里敲 `window.findChildren<QObject*>()`，展开出来的就是同一份名单。

## 给控件起名

认对象认得这么费劲，咱们一看就知道根子在 `objectName` 全空着。咱们在构造函数里给每个对象补上名字，这一段咱们当正式代码用，咱们把它留在工程里（第 1 篇的窗口标题、后缀、标签入排和初始调用，咱们都原样保留，咱们只添命名这一层）：

```cpp
SettingsWindow::SettingsWindow(QWidget* parent) : QWidget(parent)
{
    setObjectName("settings_window");
    setWindowTitle(QStringLiteral("阅读器设置"));

    preview_label_ = new QLabel(QStringLiteral("窗外下着雨，图书馆里很安静。"), this);
    preview_label_->setObjectName("preview_label");

    auto* size_label = new QLabel(QStringLiteral("字号"), this);
    size_label->setObjectName("size_label");
    font_size_spin_ = new QSpinBox(this);
    font_size_spin_->setObjectName("font_size_spin");
    font_size_spin_->setRange(8, 48);
    font_size_spin_->setValue(12);
    font_size_spin_->setSuffix(QStringLiteral(" 磅"));

    increase_button_ = new QPushButton(QStringLiteral("增大字号"), this);
    increase_button_->setObjectName("increase_button");

    auto* size_row = new QHBoxLayout;
    size_row->setObjectName("size_row");
    size_row->addWidget(size_label);
    size_row->addWidget(font_size_spin_);
    size_row->addWidget(increase_button_);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->setObjectName("main_layout");
    main_layout->addWidget(preview_label_);
    main_layout->addLayout(size_row);

    connect(font_size_spin_, &QSpinBox::valueChanged, this, &SettingsWindow::applyFontSize);
    connect(increase_button_, &QPushButton::clicked, this, &SettingsWindow::increaseFontSize);

    applyFontSize(font_size_spin_->value());
}
```

咱们改完再跑一遍清单程序（这回把取清单那一行换成 `findChildren<QObject*>()`），本机的真实输出是这样的，您会看到开头多了一声“字号变为 12 磅”，它是构造函数末尾那次初始调用打出来的：

```text
字号变为 12 磅
都命名后，findChildren<QObject*>() 找到 9 个对象：
  QLabel       objectName="preview_label"
  QLabel       objectName="size_label"
  QSpinBox     objectName="font_size_spin"
  QLineEdit    objectName="qt_spinbox_lineedit"
  QWidgetLineControl objectName=""
  QValidator   objectName="qt_spinboxvalidator"
  QPushButton  objectName="increase_button"
  QVBoxLayout  objectName="main_layout"
  QHBoxLayout  objectName="size_row"
```

您一数，名单从 5 个变 9 个了，多出来的四个都在 `QSpinBox` 的肚子里：咱们点开 `QSpinBox` 的肚子看，里面住着一个让您手敲数字的 `QLineEdit`，这个 `QLineEdit` 的名下又有输入控制和一个校验器跟着。咱们在画布上摆一个旋钮框，Qt 实际建出来的对象比您看见的多得多。现在咱们回到调试器里就顺手了：断点停住时展开 `this`，子对象的 `objectName` 一栏写着 `preview_label` 的就是预览标签，写着 `font_size_spin` 的就是字号框。内部对象 Qt 用 `qt_` 开头的名字给自己留了记号，`qt_spinbox_lineedit` 一看就知道是旋钮框自带的行编辑器，咱们起名时避开 `qt_` 前缀就好。

名字在这儿不只是给调试器看的。`objectName` 是 QObject 的属性，查找对象、样式表选择器、自动化测试都要用它的，咱们这个窗口后面卷里还会回来。眼下一件更近的事是：窗口关闭的时候，这一串对象谁删谁、按什么顺序删，变量视图里那几个指针到不了答案。咱们第二卷开篇的[《窗口关了，控件归谁管》](/gui/02-object-collaboration/01-who-owns-the-widgets)一开篇讲的就是这个问题，您读完这一篇就可以顺着它往下走。

临时的清单程序您删掉，`main.cpp` 回到构建窗口的版本。名字的改动留在构造函数里，后面卷里的篇章会接着用它。

## 官方文档参考

本篇三份清单输出都是笔者在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 的环境下编译运行记录下来的，`children()` 与 `findChildren()` 的语义咱们对照过 Qt 6.9.1 的文档和源码。

- [QObject 文档](https://doc.qt.io/qt-6/qobject.html) — `children()`、`findChildren()` 和 `objectName` 属性的出处。
- [QSpinBox 文档](https://doc.qt.io/qt-6/qspinbox.html) — 旋钮框的组成与范围属性。
- [Qt Creator 调试文档](https://doc.qt.io/qtcreator/creator-debugging.html) — 变量视图、断点和表达式求值的官方说明。
