---
title: "标题、正文和次要信息要相差多大"
description: "用 QLabel 摆出一组层级样例，看 22、16、13、11 磅在屏幕上的真实像素，再对照平台规范想清楚层级靠档位还是靠孤立的数字。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 标题、正文和次要信息要相差多大

您在第一卷给预览文字设过字号，那是一个孤立的数。这一篇咱们把眼光抬高一格，看看一屏文字里的标题、正文和次要信息各占了多大，它们之间的差又怎样帮读者扫出重点。咱们学完之后，您手里会有一组编译过的 QLabel 层级样例，也有一套挑选档位的思路。样例代码笔者在 Qt 6.12.0（Linux）上编译运行过，打印的像素数是笔者机器上的真实输出。

## 层级的差比绝对值要紧

读者的扫读顺序在一屏文字里是被字号牵着走的：最大的那一行头一个进到读者眼里，正文跟在了后面，最小的注解垫在了底下。这个顺序要立得住的话，各级之间就得有看得出来的差。笔者见过不少界面把标题定成 15 磅、正文定成 14 磅，两档几乎是一样高的，读者的眼睛分不出主次，设字号的工夫就白花了。

两家平台也替咱们想过这件事。苹果在人机界面指南的排版一节里提供了一整套内置的文字样式，从大标题一路排到了脚注，界面直接取用现成的档位就行了。谷歌的 Material 3 同样给了成套的样式档，样式档的说明文档按展示、标题、正文、标签几类的角色来组织。两家的做法给咱们的启发是一致的：字号层级靠的是成套的档位，靠的不是拍脑袋想出来的孤立数字。

## 摆一组层级样例

笔者用四个 QLabel 摆了一组样例，四个 label 用的是同一句话，咱们给它们四档字号：

```cpp
QWidget window;
auto* layout = new QVBoxLayout(&window);

const int sizes[] = {22, 16, 13, 11};
const char* roles[] = {"页面标题", "正文", "次要说明", "脚注"};
for (int i = 0; i < 4; ++i) {
    auto* label = new QLabel(QStringLiteral("%1：窗外下着雨，图书馆里很安静。").arg(roles[i]), &window);
    QFont font = label->font();
    font.setPointSize(sizes[i]);
    label->setFont(font);
    layout->addWidget(label);
    printf("%s %d pt -> pixelSize = %d, metrics height = %d px\n",
           roles[i], sizes[i], label->fontInfo().pixelSize(),
           QFontMetrics(label->font()).height());
}
```

笔者跑出来的输出是这样的：

```text
页面标题 22 pt -> pixelSize = 29, metrics height = 39 px
正文 16 pt -> pixelSize = 21, metrics height = 28 px
次要说明 13 pt -> pixelSize = 17, metrics height = 23 px
脚注 11 pt -> pixelSize = 15, metrics height = 20 px
```

打印里有两个值得咱们看的数，咱们头一个看 pixelSize，它把 22 磅换算成了笔者屏幕上的 29 像素。磅是印刷的点数，屏幕替咱们换算成了像素，换算的比例跟显示器的分辨率走，换了机器数字就变了，这正说明磅比像素更适合作档位的单位，它跟设备脱开了。咱们接着看 metrics height，它是每一行文字实际占下的行高，标题那一档占了 39 像素，脚注那一档只占了 20 像素，差出来的一截就是读者扫一眼就能感到的主次。基线、行高这些度量本身的定义，咱们下一篇用 QFontMetrics 讲清楚。

> 配图待制作：读者看到的四档字号的实际窗口截图（对照：22/16/13/11 磅的同一句话）

## 怎样挑自己的档位

平台样式表能直接用的场合，咱们就用平台的，自家的程序跟系统长得协调了，读者也不用重新学一套档位。要自己定的话，笔者的做法是把用途列了出来：页面标题、区块标题、正文、次要说明这几类，脚注也占了一档，加在一起是五档了。每一档咱们定好一个磅数，全程序就只用这几个数了，新写的界面从表里挑，第六个字号咱们不再发明。

档与档之间的差要够大，读者扫一眼才分得清。咱们要问的其实是档距要多大才够，各家规范有自己的取值，数字咱们不必背，验的法子是现成的：把样例摆出来了，您离屏幕两步远看一眼，分不出主次了就把档距拉开。一屏塞几档咱们也得留神，档位多了层级反而会糊，第 16 篇会专门清点一屏的信息量。

> 配图待制作：读者看到的档距拉大前后的对照（对照：15 与 14 磅的近距档位与 22 与 16 磅的拉开档位）

## 官方文档参考

平台档位笔者引的是 [Apple · Human Interface Guidelines: Typography](https://developer.apple.com/design/human-interface-guidelines/typography) 与 [Material Design 3 · Type scale tokens](https://m3.material.io/styles/typography/type-scale-tokens)，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QFont](https://doc.qt.io/qt-6/qfont.html)：setPointSize 与 setPixelSize 的分工。
- [Qt 文档 · QLabel](https://doc.qt.io/qt-6/qlabel.html)：显示文字的控件接口。

档位定好了，每一行文字占了多高，每个字占了多宽，下一篇咱们用 QFontMetrics 量出来。
