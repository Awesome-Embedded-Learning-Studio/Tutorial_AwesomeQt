---
title: "换台电脑从源码构建设置窗口，用键盘复做应用、取消和重开实验"
description: "咱们只凭书里的片段，在一台新电脑上把设置窗口的工程拼出来、编起来，再用键盘把应用 12、改到 20、取消、重开那条实验线完整复做一遍。"
current_status:
  title: 教材已成稿
  detail: 第 18 章 · 第 12 节
  variant: published
---

# 换台电脑从源码构建设置窗口，用键盘复做应用、取消和重开实验

您跟着书走到了这里，手头的机器上有一路搭起来的工程，可实验的成色要换一台电脑才算数的：您把源码交给另一位读者，咱们要的是他照着书就能编出同一个窗口来，把您做过的实验再做一遍，两边看到的东西就对得上了。这一篇咱们就做这件事，只凭书里的片段把设置窗口的工程从零拼了出来，也把它编了起来，再用键盘把全书开篇的实验线完整复做一遍，也就是应用 12、改到 20、点取消、重开窗口的这个顺序。您读完之后，您的工程在别的电脑上立得起来了，您手里也多了一份别人能照着走的实验记录。

## 从哪些片段拼起

咱们要拼的工程有五个文件，来源都在前面读过的地方。窗口的模样，咱们取自[《给阅读器摆上预览文字和字号输入框》](/gui/01-first-window/04-preview-and-font-size)里您布置好的那套控件。联动的那根 connect，咱们从[《一改字号，预览就变：第一次连接信号与槽》](/gui/01-first-window/05-first-signal-slot)里取的，接上预览就动了。按钮条的写法，咱们照的是第八卷的那一篇，[《给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox》](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)里给的做法，咱们原样学来了。日志的接法，咱们学的是[《临时预览和已应用的字号分别存在哪里》](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)里的做法。安装与构建的命令您要是生疏了，安装的事咱们回看[《安装桌面版 Qt，选对编译器和构建工具》](/gui/01-first-window/01-install-qt)的那一篇，构建的事呢，咱们回看[《用 CMake 构建第一个窗口：从 QApplication 到 QWidget》](/gui/01-first-window/02-first-window-with-cmake)的那一篇就够用了，您把两篇都翻一遍，环境的事就备齐了。头文件咱们拼出来，是咱们要用的样子：

```cpp
#pragma once

#include <QDialog>

class QLabel;
class QSpinBox;
class QDialogButtonBox;

/// @brief 阅读器设置窗口：预览文字、字号输入框和应用、确定、取消按钮。
class SettingsWindow : public QDialog
{
    Q_OBJECT

public:
    explicit SettingsWindow(QWidget* parent = nullptr);

public slots:
    /// @brief 把字号 pointSize 记为最近一次应用的值，并刷新预览。
    void applyFontSize(int pointSize);

private:
    QLabel* preview_label_;
    QSpinBox* font_size_spin_;
    QDialogButtonBox* button_box_;
    int applied_size_ = 0;
};
```

实现文件把四处来源接在了一起，日志的打印咱们按第八卷第 9 篇的做法写在槽里，改动的每一步它都替咱们记了下来：

```cpp
#include "settings_window.h"

#include <QDialogButtonBox>
#include <QHBoxLayout>
#include <QLabel>
#include <QSpinBox>
#include <QTextStream>
#include <QVBoxLayout>

SettingsWindow::SettingsWindow(QWidget* parent) : QDialog(parent)
{
    setWindowTitle(QStringLiteral("阅读器设置"));

    preview_label_ = new QLabel(QStringLiteral("窗外下着雨，图书馆里很安静。"), this);

    auto* size_label = new QLabel(QStringLiteral("字号"), this);
    font_size_spin_ = new QSpinBox(this);
    font_size_spin_->setRange(8, 48);
    font_size_spin_->setValue(12);
    font_size_spin_->setSuffix(QStringLiteral(" 磅"));

    button_box_ = new QDialogButtonBox(this);
    button_box_->addButton(QStringLiteral("应用"), QDialogButtonBox::ApplyRole);
    button_box_->addButton(QStringLiteral("确定"), QDialogButtonBox::AcceptRole);
    button_box_->addButton(QStringLiteral("取消"), QDialogButtonBox::RejectRole);

    auto* size_row = new QHBoxLayout;
    size_row->addWidget(size_label);
    size_row->addWidget(font_size_spin_);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->addWidget(preview_label_);
    main_layout->addLayout(size_row);
    main_layout->addWidget(button_box_);

    connect(font_size_spin_, &QSpinBox::valueChanged, this, [this](int value) {
        QFont font = preview_label_->font();
        font.setPointSize(value);
        preview_label_->setFont(font);
        QTextStream out(stdout);
        out << "preview: " << value << "\n";
    });
    connect(button_box_, &QDialogButtonBox::accepted, this, [this] {
        applyFontSize(font_size_spin_->value());
        accept();
    });
    connect(button_box_, &QDialogButtonBox::rejected, this, [this] {
        font_size_spin_->setValue(applied_size_);
        reject();
    });

    applyFontSize(font_size_spin_->value());
}

void SettingsWindow::applyFontSize(int pointSize)
{
    applied_size_ = pointSize;
    QFont font = preview_label_->font();
    font.setPointSize(pointSize);
    preview_label_->setFont(font);
    QTextStream out(stdout);
    out << "applied: " << applied_size_ << "\n";
}
```

入口文件咱们让它只管创建、显示和结果码的打印：

```cpp
#include "settings_window.h"

#include <QApplication>

#include <cstdio>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    SettingsWindow window;
    QObject::connect(&window, &QDialog::finished, &window, [](int result) {
        std::printf("finished: %d\n", result);
    });
    window.show();

    return app.exec();
}
```

CMakeLists.txt 咱们单独拿出来看，AUTOMOC 的开关在这个工程里是要命的，您忘了开它的话，头文件里的 `Q_OBJECT` 就没人加工，链接器会拿 vtable 的错误拦住您，咱们在失败点的地方再细说它：

```cmake
cmake_minimum_required(VERSION 3.26)
project(reader-settings LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets)

qt_add_executable(reader-settings
    settings_window.h
    settings_window.cpp
    main.cpp
)

target_link_libraries(reader-settings PRIVATE Qt6::Widgets)
```

## 编起来，把实验线用键盘走完

构建的命令咱们在工程目录里跑：

```bash
cmake -B build
cmake --build build
```

笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 的 Linux 机器上把工程编过了，编译器别的输出咱们就不贴了，两步都干净收尾就是您的参照。您跑出来的 CMake 版本提示跟笔者的不一样也没有关系，`cmake_minimum_required` 写的 3.26 是工程的要求，您那边的版本比它新就行。

实验的操作咱们一步一步走，全程只用手上的键盘。您启动程序，窗口出来之后您点一下字号输入框，让它拿到焦点（您也可以连按 Tab 键把焦点挪过去，焦点框落在谁的身上，屏幕上是看得见的）。接着您按上箭头，按一下预览的字号就涨了一磅，日志里也就多出一行 preview 的记录，您按到 20 磅为止，一共按八下就到了。然后您按 Tab 键把焦点挪到按钮区去，等您把焦点挪到“取消”按钮上了，它的焦点框会亮起来，您按一下空格。窗口关了，最后您再启动一次程序，看看输入框起步的字号是几磅。笔者把整条线在无显示器的环境下用 Qt Test 的按键模拟替您走了一遍（取消那一步因为无屏环境收不到按键投递，笔者改用了触发同一个按钮的点击，走的还是同一段代码），日志笔者原样贴在下面：

```text
applied: 12
preview: 13
preview: 14
preview: 15
preview: 16
preview: 17
preview: 18
preview: 19
preview: 20
preview: 12
finished: 0
```

咱们逐段对一遍。头一行 applied: 12 是构造函数里的初始提交，窗口一出生就已应用的值就是 12 了。中间那八行 preview 对着您按下的八下上箭头，您每按一下，`valueChanged` 就给您发一回，预览也就跟着走了一步，这一点您在自己的机器上会得到同样的记录。preview: 12 是取消送来的，取消的分支把输入框设回了 `applied_size_`，valueChanged 被这一下触发了，预览跟着退回了 12，20 没有留下任何的痕迹。finished: 0 是咱们看结果码的地方，取消记下的就是 0。您再启动一次程序，窗口里输入框起步是 12 磅了，日志的头一行又是 applied: 12，重开的窗口拿到的还是基线，跟第八卷第 9 篇的记录对得上。

有一处按键的行为您要分清楚，Esc 键也会关窗的，可它调的只是 `reject()`，它是不走咱们取消分支的，输入框里的 20 不会被退回去。咱们看到的这个行为，Qt 文档在 QDialog 的 Escape Key 一节写明了。您想把值一起退回来，就得把您的焦点真正挪到取消按钮上，再按一下空格键就对了。

## 几个常见的失败点

头一个失败点是链接期的 `undefined reference to vtable for SettingsWindow`，笔者拼工程的时候就碰上了它。原因多半是您的 AUTOMOC 没开，或者是您把 settings_window.h 漏在了 `qt_add_executable` 的文件列表外面，moc 没扫过您的头文件，`Q_OBJECT` 的代码就没人生成了。您把 `set(CMAKE_AUTOMOC ON)` 加回去，把您的头文件也列回到列表里去，重新跑一遍 cmake 再编一次就好了。

第二个失败点是按了空格没反应，那是焦点还停在输入框上的缘故，您按着 Tab 看焦点框挪，挪到取消上再按就是了。第三个失败点是您把 Esc 当取消用了，窗口是关了，可 20 还留在您的输入框里，下次启动前您会一直纳闷值为什么没回去，它是不走回退分支的，您照上面的步骤走就不会上当。笔者编过一遍的工程在您那里也一样能立起来，您要是用的 Qt 版本比笔者的新，构建脚本一般是不用改的，报了错您就把错误信息对着 Qt 文档查。

## 这条线走到了收口的地方

咱们把整条主线回头看一眼。第一卷您装好了 Qt，编出了第一个窗口，把预览和输入框连上了第一根信号槽。中间的那些卷里，窗口学会了伸缩，输入学会了只用键盘，文档有了生命周期，像素上了画布，长任务让出了界面。第十七卷您把会变化的应用组织出了章法，第十八卷您给窗口配上了测试、翻译、资源和交付的路数。走到咱们的这一篇，您在一台新的电脑上从源码把窗口重建了出来，用键盘把全书开篇的那道题重新答了一遍，应用 12、改到 20、取消之后回到的还是 12。窗口重开会回到基线的，这件事第九卷的 `QSettings` 已经教过咱们把它变成持久的记忆了，第八卷第 9 篇讲过的两种状态今天一个字都没有改。从头一回的一次点击认识图形程序，到把程序交到别人的手里，走通它的就是您自己。

## 官方文档参考

Esc 触发 `reject()`、`finished(int)` 的结果码与 `accepted()`、`rejected()` 信号的分工，笔者按 [Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) 核对过（该页笔者打开看过），行为基线是 Qt 6.9.1 的文档，本篇工程与日志笔者在 Qt 6.12.0（Linux）上完成。

- [Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html)：`accept()`、`reject()`、结果码与 Esc 键的行为。
- `QSpinBox::valueChanged` 逐次触发的事实，出处是本篇的实验日志，第八卷第 9 篇在 Qt 6.9.1 源码里也核对过同一行为。
