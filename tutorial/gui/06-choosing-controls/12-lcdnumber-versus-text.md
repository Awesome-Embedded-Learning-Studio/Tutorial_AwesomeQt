---
title: "读数失效时，QLCDNumber 和普通文本怎样提醒用户"
description: "把一个电压读数分别交给 QLCDNumber 和 QLabel，看位数不够时的降精度、overflow 信号和失效提醒的三种做法。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 读数失效时，QLCDNumber 和普通文本怎样提醒用户

监视面板上的读数咱们在第四卷排过版了，数值怎么对齐、单位放哪里，那一卷咱们都量过了。这一篇咱们往上走一层，排版咱们放一放，看的是显示的控件本身，读数是交给 QLCDNumber 还是交给 QLabel 的选择，失效的时候它俩的表现差得远了。咱们把同一个电压读数分别交给他俩，您读完就知道数码管式的显示擅长什么、藏着什么隐患，也知道了读数断掉时的三种提醒办法。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过，涉及源码行为的说法笔者对着 Qt 6.9.1 的源码核对了，出处也是随文标注的。

## 七段数码管能画什么

QLCDNumber 画的是七段数码管的样子，就像电器面板上一段一段拼出来的数字。能画的符号是有限的，能数得过来的只有数字、加减号、小数点，再带上 A 到 F 的几个字母，别的字符它一律换成了空格。所以它天生是给读数用的，文字说明不在它的能力范围里。显示的位数由 `setDigitCount()` 定，咱们不设的话默认是 5 位，这个默认值笔者对着 Qt 6.9.1 的源码核实过，位置在 `qtbase/src/widgets/widgets/qlcdnumber.cpp` 的第 296 行，构造函数把它委托给了带 5 的重载。

咱们在临时目录里建一个 lcd-demo 工程来试它的脾气，`main.cpp` 贴在下面了：

```cpp
// 演示 QLCDNumber 的位数截断与 overflow 信号，对照 QLabel。
#include <cstdio>

#include <QApplication>
#include <QLabel>
#include <QLCDNumber>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* lcd = new QLCDNumber(&window);
    lcd->setDigitCount(5);  // 五位数字的显示能力
    std::fprintf(stderr, "default digitCount of QLCDNumber(): %u\n",
                 QLCDNumber().digitCount());

    QObject::connect(lcd, &QLCDNumber::overflow, &window, []() {
        std::fprintf(stderr, "overflow emitted, old digits stay on screen\n");
    });

    lcd->display(202.75);   // 小数点占一位，四位数字加一点
    std::fprintf(stderr, "display(202.75) done\n");
    lcd->display(1234.5);   // 调低精度塞进五位
    std::fprintf(stderr, "display(1234.5) done\n");
    lcd->display(123456);   // 超出五位数
    lcd->display(QStringLiteral("--"));  // 失效占位
    std::fprintf(stderr, "display(QString(\"--\")) done, intValue=%d\n",
                 lcd->intValue());

    auto* text = new QLabel(&window);
    text->setAlignment(Qt::AlignRight | Qt::AlignVCenter);
    text->setText(QStringLiteral("--"));
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，输出是这样的：

```text
default digitCount of QLCDNumber(): 5
display(202.75) done
display(1234.5) done
overflow emitted, old digits stay on screen
display(QString("--")) done, intValue=0
```

## 位数不够时它悄悄做了什么

咱们把这段输出对着源码读。咱们看 display(202.75) 和 display(1234.5) 这两次，它们都没有触发 overflow 的信号。因为 QLCDNumber 见了位数不够，就自动把小数精度往下调了，调到塞得下了才收手。降精度的循环写在 `qlcdnumber.cpp` 的 double2string 里，笔者核对的起点是第 169 行。调到头还塞不下的也有，display(123456) 就是那样的一次，六位数进了五位框，overflow() 信号就发了出来。

而隐患就藏在发完信号之后。源码里 display 的写法是检测到溢出就只发信号，显示的内容并不更新，出处是 `qlcdnumber.cpp` 第 502 行起的 QLCDNumber::display。也就是说旧读数是原样留在屏幕上的，面板看着跟正常工作是一模一样的。咱们要是没接 overflow，用户还盯着一屏旧电压的读数，还当设备好好的呢，这样静悄悄的失效比数字跳一跳可怕。所以接了 QLCDNumber 的话，overflow 这个信号就得有人接着了，哪怕只是把读数标红了。

## 失效时谁来提醒

读数断掉的场合，咱们手里其实有三种提醒的办法，上面演示里都露了一手。第一种路子是摆占位符号的，源断了就把框里显示成 “--”。QLCDNumber 的 display 有一个收字符串的重载，正好拿它来画占位的，数码管能画的两个短横就是天然的虚线。第二种路子是换一种画法的，比如把小数点的格子点亮成 “-.-” 这样的约定形状，用户认得熟了，扫一眼就知道了。第三种路子是换成普通文本的，咱们让 QLabel 把 “信号丢失，最后读数 202.7 V” 说清楚了，文字提醒是三种里最不含糊的，代价是占的地方大，也没有面板的味道。

QLabel 还有一个好处咱们要记着，数值排列的那些讲究它全守得住。第四卷《数值、单位和小数点在监视面板上的排列》里咱们量过等宽和右对齐，QLabel 配上了对齐和等宽字体，读数列就稳稳当当的，还捎带把单位和小数位管住了。QLCDNumber 的强项是远看一眼就知道读数，弱项是位数和精度都卡得死死的。所以咱们的取舍是这样的，远处的面板读数用 QLCDNumber，旁边配一条 overflow 的处理，而要给用户解释失效原因的地方，交给 QLabel 的文字。

> 配图待制作：读者看到的同一块读数在三种失效提醒下的样子（对照：占位横线、约定的形状、文字说明）

读数讲到了这里，本卷的控件咱们就认完了。往后第七卷操练的是键盘和指针，到时候咱们回头把这一卷的控件挨个过一遍，看不用鼠标的用户是不是都够得着。

## 官方文档参考

- [Qt 文档 · QLCDNumber](https://doc.qt.io/qt-6/qlcdnumber.html)：digitCount、overflow 与 display 各重载的说明，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QLabel](https://doc.qt.io/qt-6/qlabel.html)：对齐方式与文字显示。

- [数值、单位和小数点在监视面板上的排列](/gui/04-type-color-order/08-numbers-units-decimals)：读数列的对齐和单位的排法在那一篇里量过。
- [客厅里的相册和车间里的监视屏](/gui/03-task-and-structure/01-album-and-monitor)：监视面板的任务是从那一篇定下来的。

