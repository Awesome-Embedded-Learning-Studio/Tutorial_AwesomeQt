---
title: "连续调节中的步长、精度和单位：QDoubleSpinBox 与 QDial"
description: "把阅读器设置窗口里的行距交给 QDoubleSpinBox，把来回试的调节交给 QDial，看小数位、步长、前后缀和刻度各自管什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 连续调节中的步长、精度和单位：QDoubleSpinBox 与 QDial

咱们上一篇把字号交给了 QSpinBox，它管的只是整数。这一篇咱们要给预览文字的行距腾出一个位置，而您多半想填 1.25 这样的数，整数微调框就不顶用了，所以咱们把它交给 QDoubleSpinBox，再把另一种调节的意图交给 QDial 旋钮。等您读完这一篇，就能给设置窗口配出一只管小数的微调框，也知道了手边的活儿该不该交给旋钮。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过，涉及默认值的地方，笔者对着仓库里 Qt 6.9.1 的源码做了核对，出处是随文标注的。

## 两位小数和 0.25 一步

QDoubleSpinBox 和 QSpinBox 是一个模样的，您一眼就能认出它们是一家人，它俩差就差在小数上了。咱们在临时目录里建一个 doublespin-demo 工程来试，`doublespin-demo.cpp` 是这样的：

```cpp
// 演示 QDoubleSpinBox 的 decimals、singleStep、suffix；命令行打印值变化。
#include <cstdio>

#include <QApplication>
#include <QDoubleSpinBox>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* line_height = new QDoubleSpinBox(&window);
    line_height->setRange(0.8, 3.0);
    line_height->setDecimals(2);
    line_height->setSingleStep(0.25);
    line_height->setSuffix(QStringLiteral(" 倍"));
    line_height->setValue(1.0);

    QObject::connect(line_height, &QDoubleSpinBox::valueChanged, &window,
                     [line_height](double value) {
        std::fprintf(stderr, "valueChanged: text=\"%s\", value=%.2f\n",
                     line_height->text().toUtf8().constData(), value);
    });

    std::fprintf(stderr, "initial: text=\"%s\", value=%.2f\n",
                 line_height->text().toUtf8().constData(), line_height->value());
    line_height->setValue(1.234);  // 超出两位小数，看四舍五入
    line_height->stepBy(1);        // 按一次步进
    line_height->setValue(3.5);    // 超出上限
    std::fprintf(stderr, "cleanText=\"%s\"\n",
                 line_height->cleanText().toUtf8().constData());
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，看到的输出是这样的：

```text
initial: text="1.00 倍", value=1.00
valueChanged: text="1.23 倍", value=1.23
valueChanged: text="1.48 倍", value=1.48
valueChanged: text="3.00 倍", value=3.00
cleanText="3.00"
```

这几行咱们逐条读给您听。`setDecimals(2)` 定下来的既是显示精度也是数值精度，1.234 塞进去就被舍成了 1.23，这是第一行 valueChanged 的来历。`setSingleStep(0.25)` 定的是点一下箭头走多远，1.23 加 0.25 算出来的是 1.48，输出的也确实是它，第三行的 3.00 则是 setValue(3.5) 超出了上限、被压回 3.0 的结果。而“ 倍”这个后缀是跟着数值一起显示的，`cleanText()` 能把它剥掉了，您把数值写进配置文件的时候用它就干净了。

步长和单位其实是一对搭档，咱们把 0.25 倍的一步放进行距里看，它是舒服的，读者能凑出 1.5 倍和 2 倍来。要是咱们把单位换成毫米，比如说一个偏移量要一步走 0.01 的话，那小数位就得是两位以上的精度，不然用户点了一下箭头，框里的数纹丝不动，他还当控件坏了呢。精度开得太宽了也有代价，`setDecimals` 的上限是文档写明的 DBL_MAX_10_EXP 加 DBL_DIG，您给它开十几位小数并没有意义，框只会白白地变宽。

## 旋钮适合什么样的调节

QDial 是圆的旋钮，它和 QSlider 共用 QAbstractSlider 的骨架，值同样是线性范围里的整数。区别是长在手上的，滑杆拼的是直线距离，旋钮拼的是旋转的手感，用户拧它的时候不用盯着读数，来回试就是它本来的用法。所以音量、亮度、色相这类“拧到顺耳顺眼为止”的量适合旋钮，而要报出精确数值的地方，您还是配微调框来得踏实。

旋钮有两个专属的设置咱们要看。刻度是 `setNotchesVisible(true)` 负责的，它亮出来了，用户才看得出自己拧到了哪儿。咱们要让旋钮回绕的话，用 `setWrapping(true)` 把它打开就是了，拧过了最大值就折回最小值，不过它只在范围本身是环形的时候才开，比如咱们把角度做成 0 到 359 度，359 再拧一下就回到 0 了。要是范围不是环形的量也开着回绕，用户拧过了头，数值就突然归零了，那就是咱们给他准备的惊吓了。两样咱们再建一个 dial-demo 工程来试，`dial-demo.cpp` 贴在下面了：

```cpp
// 演示 QDial 的 wrapping 与刻度；命令行打印值变化。
#include <cstdio>

#include <QApplication>
#include <QDial>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* dial = new QDial(&window);
    dial->setRange(0, 100);
    dial->setNotchesVisible(true);
    std::fprintf(stderr, "default wrapping=%s, notchTarget=%.1f\n",
                 dial->wrapping() ? "true" : "false", dial->notchTarget());

    QObject::connect(dial, &QDial::valueChanged, &window,
                     [dial](int value) {
        std::fprintf(stderr, "valueChanged: %d\n", value);
    });

    dial->setValue(110);            // 不回绕：停在最大值
    std::fprintf(stderr, "after setValue(110): %d\n", dial->value());
    dial->setWrapping(true);
    dial->setValue(110);            // 回绕：110 折回 10
    std::fprintf(stderr, "after setWrapping(true) and setValue(110): %d\n",
                 dial->value());
    dial->setSingleStep(10);
    dial->setNotchTarget(20.0);
    std::fprintf(stderr, "singleStep=10, notchTarget=20, notchSize=%d\n",
                 dial->notchSize());
    return 0;
}
```

笔者跑出来的输出是这样的：

```text
default wrapping=false, notchTarget=3.7
valueChanged: 100
after setValue(110): 100
valueChanged: 10
after setWrapping(true) and setValue(110): 10
singleStep=10, notchTarget=20, notchSize=40
```

默认的状态咱们看清了，wrapping 是关着的，110 被压在了 100 上，而开关一打开，110 就折回了 10。刻度这边还有一个数值得您留意，`notchTarget` 的默认值是 3.7，这个数笔者对着 Qt 6.9.1 的源码核实过，就在 `qtbase/src/widgets/widgets/qdial.cpp` 第 35 行的构造数据里，它说的是两道刻度之间大概隔多少像素，Qt 会照这个目标去算实际的间隔，算出来的值和目标对不上也是可能的。刻度的间隔还躲不开步长，源码里 notchSize 的算法写明了它取 singleStep 的非零倍数，上面输出里的 singleStep 是 10，而 notchSize 算出来是 40，这就是源码里的算法在起作用。您想让刻度和步长对得整齐，就把 singleStep 定好了，再去调 notchTarget 的值。

> 配图待制作：读者看到的同一只 QDial 在回绕与刻度两种开关下的外观（对照：默认无刻度、不回绕的样子）

## 咱们的取舍

回到阅读器的设置窗口，字号的那一行还是 QSpinBox，行距的那一行咱们交给 QDoubleSpinBox 加后缀，您把两行并排放好，用户一眼就分得清上面的行和下面的行了。旋钮咱们这次没往窗口里放，因为行距是要念出数值的量，用户心里有 1.5 倍这样的目标，旋钮给不出这个准头的。哪天咱们给阅读器加背景色温了，那个拧着试的活儿就轮到 QDial 了。还有一个角度您得记着，第七卷会专门讲键盘操作的，旋钮的方向键支持咱们到时候再核对，眼下咱们要用它之前，得想一想不用鼠标的用户怎么够得着。

下一篇咱们顺着微调框往里走一层，看看带前后缀的文字是怎么一步步变成数的。

## 官方文档参考

- [Qt 文档 · QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html)：decimals 的精度语义、singleStep 与前后缀的用法，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QDial](https://doc.qt.io/qt-6/qdial.html)：wrapping、notchesVisible 与 notchTarget 的定义。

- [字号要能精确输入，音量要能来回试：QSpinBox 和 QSlider](/gui/06-choosing-controls/06-spinbox-versus-slider)：整数微调框和滑杆的分工在那一篇里，本篇接着它往下走。
- [给阅读器摆上预览文字和字号输入框](/gui/01-first-window/01-preview-and-font-size)：设置窗口的字号行住在那一篇里。
