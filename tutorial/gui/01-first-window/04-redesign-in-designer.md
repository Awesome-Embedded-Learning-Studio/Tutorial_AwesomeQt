---
title: "用 Qt Widgets Designer 重新排一次设置窗口"
description: "把设置窗口搬进 Designer 画一版 .ui 文件：控件和 objectName 怎么摆，CMAKE_AUTOUIC 怎么把 XML 变成 ui_ 头文件，生成的 Ui::SettingsWindow 怎么用，最后咱们对比手写版和 Designer 版各自的代价，说明这本书后面继续用手写版。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Widgets Designer 重新排一次设置窗口

上一篇咱们的窗口已经能靠日志和断点“看见”自己了，这一篇咱们换个干法：您拿着鼠标在 Qt Widgets Designer（Qt 自带的界面设计器，咱们下面就叫它 Designer）里把同一个窗口画一遍，画出来的是一份 `.ui` 文件，CMake 帮咱们把它变成 C++ 代码。画完之后咱们把两版放在一起掂量，掂量完了您就知道这本书后面为什么接着用手写版。

开画之前咱们把工具说清：这一篇的工程咱们在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 下编译运行过，AUTOUIC 的行为咱们对照了 Qt 6.9.1 的构建系统文档，这些出处咱们在文末的参考一节还会列一遍。您手里有上一篇结束时的 `reader-settings/` 工程就够了，咱们要用的 Designer 这个工具，Qt 安装的时候就把它装在您机器上了，您不用另外下载。

## 在 Designer 里把控件摆回去

Designer 咱们要在 Qt Creator 里打开它。咱们在项目名上右键选“添加新文件”，模板列表里咱们挑 Qt 分类下的“Qt 设计师界面”，它的英文名叫 Qt Designer Form。界面模板咱们选 Widget，也就是最普通的 `QWidget` 窗口部件。咱们把它保存成 `settings_window.ui`，这个文件就落在咱们工程目录里、和 `CMakeLists.txt` 做伴。

咱们把画布打开，从左侧的控件盒里拖三样东西进去。咱们拖一个 `QLabel` 当预览文字，再拖一个当字号输入框的 `QSpinBox`，最后那个 `QPushButton` 咱们让它当增大按钮。咱们这一版的目标是和手写版一个样：预览在上面，咱们让下面一行依次摆字号标签、输入框和按钮这三样。布局咱们这样摆：咱们把三个控件用鼠标框起来，咱们右键选“布局”里的“水平布局”，您就能看到它们框成一排。预览的文字框咱们单放着，选中画布本体的布局，咱们让整体竖着排。

关键的一步是给控件起名。咱们在右侧的属性编辑器（property editor）里，把控件的 `objectName` 按变量名本身来填：文字框填 `preview_label`，“字号”这个标签咱们填 `size_label`，输入框咱们填 `font_size_spin`，按钮咱们填 `increase_button`，两个布局咱们也照约定填 `main_layout` 和 `size_row`。顺便把控件的 `text` 属性填好：预览那句“窗外下着雨，图书馆里很安静。”咱们填给文字框，按钮咱们填“增大字号”，`QSpinBox` 咱们还要填一个 `suffix` 属性、值是“ 磅”，这样它和手写版的显示才对得上。`minimum`、`maximum`、`value` 咱们分别填 8、48、12。名字就是待会儿代码里访问它们的钥匙，咱们后面马上用到它。

全部设完咱们保存，您在磁盘上看到 `settings_window.ui` 就是一份 XML。咱们这一版画出来的内容是下面这样的，您画出来的属性多几个少几个都正常，Designer 的版本不同，它记录的细节就略有出入：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<ui version="4.0">
 <class>SettingsWindow</class>
 <widget class="QWidget" name="SettingsWindow">
  <property name="windowTitle">
   <string>阅读器设置</string>
  </property>
  <layout class="QVBoxLayout" name="main_layout">
   <item>
    <widget class="QLabel" name="preview_label">
     <property name="text">
      <string>窗外下着雨，图书馆里很安静。</string>
     </property>
    </widget>
   </item>
   <item>
    <layout class="QHBoxLayout" name="size_row">
     <item>
      <widget class="QLabel" name="size_label">
       <property name="text">
        <string>字号</string>
       </property>
      </widget>
     </item>
     <item>
      <widget class="QSpinBox" name="font_size_spin">
       <property name="suffix">
        <string> 磅</string>
       </property>
       <property name="minimum">
        <number>8</number>
       </property>
       <property name="maximum">
        <number>48</number>
       </property>
       <property name="value">
        <number>12</number>
       </property>
      </widget>
     </item>
     <item>
      <widget class="QPushButton" name="increase_button">
       <property name="text">
        <string>增大字号</string>
       </property>
      </widget>
     </item>
    </layout>
   </item>
  </layout>
 </widget>
 <resources/>
 <connections/>
</ui>
```

## CMake 怎么消化这份 XML

咱们知道 `.ui` 文件是 XML，咱们的 C++ 编译器不认识它，咱们得找人把它翻译成头文件才行。翻译的活儿是 uic（user interface compiler，界面编译器）干的，CMake 用 `CMAKE_AUTOUIC` 这个开关替咱们盯着：开关一开，这个文件一变的话，CMake 就替咱们自动重跑 uic。

咱们要改的只有两处，咱们把 `CMakeLists.txt` 改成下面这样：

```cmake
cmake_minimum_required(VERSION 3.16)
project(reader-settings LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTOUIC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets)

qt_add_executable(reader-settings
    main.cpp
    settings_window.h
    settings_window.cpp
    settings_window.ui
)

target_link_libraries(reader-settings PRIVATE Qt6::Widgets)
```

`set(CMAKE_AUTOUIC ON)` 这一行是咱们新加的，`.ui` 文件咱们也列进了 `qt_add_executable` 的源文件清单，CMake 靠这一行就知道该翻译的是谁。咱们在工程目录照常构建：

```bash
cmake -B build
cmake --build build
```

咱们构建之后，构建目录里 `reader-settings_autogen/include/` 下就多出 `ui_settings_window.h` 来了，那是 uic 的产物（产物落在 autogen 子目录里，这是 AUTOUIC 替咱们安排的路径）。咱们打开它能看到一个命名空间里的类，声明大致是这样的（变量名跟着您的 `objectName` 走，咱们摘的是有代表性的几行）：

```cpp
namespace Ui {
    class SettingsWindow: public Ui_SettingsWindow {};
}

class Ui_SettingsWindow
{
public:
    QVBoxLayout *main_layout;
    QLabel *preview_label;
    QHBoxLayout *size_row;
    QLabel *size_label;
    QSpinBox *font_size_spin;
    QPushButton *increase_button;

    void setupUi(QWidget *SettingsWindow);
};
```

`setupUi` 一被咱们调用，您就能看到它把全部控件和布局建出来、摆好，`objectName` 也是它一个个设上的。所以咱们的 `SettingsWindow` 类自己不再持有那几个成员指针，改持有 `Ui::SettingsWindow` 的指针，咱们用 `ui_->preview_label` 这样的路径访问控件。头文件咱们改成这样：

```cpp
#pragma once

#include <QWidget>

namespace Ui {
class SettingsWindow;
}

class SettingsWindow : public QWidget
{
    Q_OBJECT

public:
    explicit SettingsWindow(QWidget* parent = nullptr);
    ~SettingsWindow();

public slots:
    void applyFontSize(int pointSize);
    void increaseFontSize();

private:
    Ui::SettingsWindow* ui_;
};
```

头文件里咱们只做了 `Ui::SettingsWindow` 的前置声明，完整的定义在生成的 `ui_settings_window.h` 里，所以它的包含挪进了 `settings_window.cpp`：

```cpp
#include "settings_window.h"

#include "ui_settings_window.h"

#include <QDebug>

SettingsWindow::SettingsWindow(QWidget* parent) : QWidget(parent), ui_(new Ui::SettingsWindow)
{
    ui_->setupUi(this);

    connect(ui_->font_size_spin, &QSpinBox::valueChanged, this, &SettingsWindow::applyFontSize);
    connect(ui_->increase_button, &QPushButton::clicked, this, &SettingsWindow::increaseFontSize);
}

SettingsWindow::~SettingsWindow()
{
    delete ui_;
}

void SettingsWindow::applyFontSize(int pointSize)
{
    qDebug() << "字号变为" << pointSize << "磅";
    QFont font = ui_->preview_label->font();
    font.setPointSize(pointSize);
    ui_->preview_label->setFont(font);
}

void SettingsWindow::increaseFontSize()
{
    ui_->font_size_spin->setValue(ui_->font_size_spin->value() + 2);
}
```

`main.cpp` 咱们一行都不用动，咱们在它眼里只有 `SettingsWindow` 这个类。咱们编译运行一遍，您看到的窗口和上一篇长得一样。按钮咱们照常点，字号一路顶到 48 之后您就看到它安静下来，日志里咱们也照常看到记录。

## 两版各自的代价

同一个窗口咱们手里现在有两份都能跑的实现，咱们把它们放在一起掂量。Designer 版的便宜处，咱们画过一遍就知道了：外观归外观、逻辑归逻辑，字面、范围、初始值都是咱们在画布上点出来的，咱们改个文案就不用动代码，咱们双击这个 `.ui` 文件，您就能看着实物调。等界面元素一多的窗口，咱们就越觉得直观是它的长处。

它的代价咱们也要认：咱们在 Designer 里设的属性落到磁盘上就是一份 XML，代码评审时您看不到“字号初值 12”这样的说法，摆在您眼前的是几行 `<property>` 标签，改动历史也跟着变成 XML 的对照。控件在代码里的访问路径多了一层 `ui_->`，咱们拼错 `objectName` 的话编译器帮不上忙，名字对不对您要等 `setupUi` 跑过才有数。预览字号这样的逻辑里，控件的属性要跟着数据走，咱们让 Designer 只负责把初始状态摆好，更新的活儿还是咱们在代码里写。

手写版咱们反过来掂量：它的每一行属性都是代码，评审、查找、改动都在一个地方，成员指针在头文件里一目了然，咱们读自己的窗口不用开画布。它的代价是布局代码啰嗦，咱们摆一版界面就比拖控件慢。

所以咱们给这一篇安排的收尾是这样的：手写版的三个文件您留在工程里别删，咱们把 Designer 那套另存成 `settings_window.designer.ui` 放在旁边当对照。构建清单里咱们把 `.ui` 摘掉，`CMAKE_AUTOUIC` 咱们也关掉，`settings_window.h` 和 `settings_window.cpp` 您恢复成第 3 篇的手写版。05、06 两篇咱们都站在手写版上继续讲，您恢复完咱们再往下走。这本书后面接着用手写版的话，咱们为什么这么定？咱们想让您看清每一个对象是谁、什么时候生的、归谁管，这些事咱们第二卷整卷都在讲，手写版就把它们摆在咱们眼前。Designer 咱们留着画原型用，您哪天拿到一张界面草图想快点看效果，画一版 `.ui` 是最快的路。窗口关了之后 `ui_` 和控件各自归谁管，您回到手写版之后，第二卷开篇的[《窗口关了，控件归谁管》](/gui/02-object-collaboration/01-who-owns-the-widgets)的开头就接着讲这个尾巴。

## 官方文档参考

本篇按文中 XML、CMake 与实现原样建的工程，笔者在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 下编译运行过，AUTOUIC 的产物路径与行为咱们对照了 Qt 6.9.1 的构建系统文档。

- [Qt Widgets Designer 手册](https://doc.qt.io/qt-6/qtdesigner-manual.html) — 画布、属性编辑器和 `.ui` 文件格式的官方说明。
- [Qt 6 的 CMake 构建文档](https://doc.qt.io/qt-6/cmake-manual.html) — `CMAKE_AUTOUIC` 与构建系统其余开关的出处。
- [QSpinBox 文档](https://doc.qt.io/qt-6/qspinbox.html) — `minimum`、`maximum`、`value`、`suffix` 几个属性的说明，行为咱们对照过 6.9.1 源码。
