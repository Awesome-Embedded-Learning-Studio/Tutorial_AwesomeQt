---
title: "把图标编入 Qt 资源，决定哪些文件随程序单独分发"
description: "咱们把一个手写的 SVG 图标编进资源系统，验证程序在找不到原文件的地方也能画出它，再立一条编入与分发之间的取舍判据。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 把图标编入 Qt 资源，决定哪些文件随程序单独分发

您跟着前面的篇目把设置窗口一路搭起来，窗口里的按钮到如今还是只有文字，图标迟早是要配上的，而图标一上场，文件放哪儿的问题就跟着来了。文件留在磁盘上的话，程序就得在运行的时候把它找出来，找不着图画出来就是空的。Qt 给了咱们一套资源系统，它能把文件编进可执行文件的内部，咱们不管在哪个目录下启动程序都拿得到。咱们这就亲手编一个图标进去，验证它在找不到原文件的地方照样能画出来，然后把编入与随程序分发之间的取舍判据立起来。您读完之后，手上的窗口有了一个资源里的图标，您也答得出自己项目里的每类文件该编进去还是该放在旁边。

## 把图标编进去

咱们从一个手写的 SVG 图标做起，这样读者拿到本篇的片段就能自己生成同样的文件，素材不用去别处找了。在工程的根目录建 icons/ 文件夹，写一个放大镜加号的 zoom-in.svg：

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
  <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="black" stroke-width="2"/>
  <line x1="10.5" y1="7.5" x2="10.5" y2="13.5" stroke="black" stroke-width="2"/>
  <line x1="7.5" y1="10.5" x2="13.5" y2="10.5" stroke="black" stroke-width="2"/>
  <line x1="15" y1="15" x2="20" y2="20" stroke="black" stroke-width="2"/>
</svg>
```

资源清单是一个叫 resources.qrc 的 XML 文件，它列出要编进去的文件。咱们把它写在工程根目录：

```xml
<RCC>
    <qresource prefix="/icons">
        <file alias="zoom-in.svg">icons/zoom-in.svg</file>
    </qresource>
</RCC>
```

这个清单里有三处值得咱们停下来看。前缀 `/icons` 会拼在运行时路径的前面，文件的真实位置是磁盘上的 icons/zoom-in.svg，咱们在程序里引用它时写 `:/icons/zoom-in.svg`。路径的解析规则文档写明了，是相对 qrc 文件所在的目录算的，笔者头一回写的时候在 `<file>` 里只写了 `zoom-in.svg`，构建器就到工程根目录找它去了，构建当场就失败了，咱们把路径写成 `icons/zoom-in.svg` 才是对的。别名 alias 是咱们给运行时路径取的短名，磁盘的目录结构和程序里写的路径从此互不牵连，咱们在磁盘上挪文件夹，程序里的代码一行都不用改。

构建这边咱们打开 AUTORCC 开关，再把 qrc 文件登记进目标的源文件列表：

```cmake
set(CMAKE_AUTORCC ON)

qt_add_executable(res-demo
    main.cpp
    resources.qrc
)
```

咱们本篇的实验程序要顺带用到 SVG 的解码，Qt 的 SVG 支持是 QtSvg 模块提供的，所以 `find_package` 里咱们把它也请进来：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Widgets Svg)
qt_add_executable(res-demo main.cpp resources.qrc)
target_link_libraries(res-demo PRIVATE Qt6::Widgets Qt6::Svg)
```

## 验证它在哪儿都能画出来

编进去的效果得靠证据说话，咱们写一个实验程序，四件事各查一遍：资源路径存不存在、磁盘上的原文件存不存在、图标能不能画出位图、编进去的内容读回来对不对：

```cpp
QApplication app(argc, argv);
QTextStream out(stdout);

out << "embedded exists: " << QFile(":/icons/zoom-in.svg").exists() << "\n";
out << "disk copy exists: " << QFile("zoom-in.svg").exists() << "\n";

QIcon icon(QStringLiteral(":/icons/zoom-in.svg"));
const QPixmap pixmap = icon.pixmap(24, 24);
out << "pixmap size: " << pixmap.width() << "x" << pixmap.height()
    << " isNull: " << pixmap.isNull() << "\n";

QFile embedded(QStringLiteral(":/icons/zoom-in.svg"));
if (!embedded.open(QIODevice::ReadOnly)) {
    return 1;
}
out << "first bytes: " << embedded.read(23) << "\n";
embedded.close();
```

笔者在 Qt 6.12.0（Linux）上编译运行了它，程序的启动目录里只有源码和 build/，散放的 zoom-in.svg 在根目录下是没有的，咱们把输出接在下面：

```text
embedded exists: 1
disk copy exists: 0
pixmap size: 24x24 isNull: 0
first bytes: <svg xmlns="http://www.
```

四行证据咱们逐行读。资源路径是存在的，磁盘上的散文件不存在，可图标照样画出了 24x24 的位图，`isNull` 报了 0，读回来的头几个字节就是咱们 SVG 的开头。文件的内容是跟着可执行文件走的，程序在哪个目录里启动的、文件系统里有没有原稿，都不影响咱们把图标画出来。资源随可执行文件走还有个附带的好处，咱们把可执行文件单独复制到别的机器上试，只要 Qt 的库在，图标就跟着在了，它不会因为少拷了一个文件而丢。

> 配图待制作：设置窗口按钮配图标后的样子（对照：咱们同一按钮带图标与只有文字的两种状态）

## 哪些编进去，哪些放在旁边

判据笔者是这么立的，您拿它去套自己的项目。程序自己要用的、缺了就跑不好的小文件，比如图标、界面图片、编进程序的帮助数据，咱们编进资源，省掉运行时找文件的全部麻烦。用户要能直接碰的文件咱们放在程序旁边，配置文件、用户打开的文档、用户可以自己替换的素材都是这类，编进资源反而坏了事，用户改了也改不进去。特别大的媒体文件笔者也倾向放在旁边，资源系统默认把内容压进了二进制，程序的体积跟着往上涨，咱们改一个图就得重编整个程序。

许可文本是容易走错的一类，咱们把它放在程序旁边随包分发。这类文件用户的律师和审核者要看的是原件，编进二进制里就没人看得见了。真有必须保留独立文件形态、又要程序读起来方便的资源，文档里给咱们留了一条路，`rcc` 能生成独立的 .rcc 文件，咱们在运行时用 `QResource::registerResource()` 把它挂进来，咱们本篇用不上它，知道有这么一条就行。部署的时候还有一层要留意，SVG 的解码靠的是 QtSvg 的插件支持，目标机器上的插件文件得跟程序一起到位，这件事归部署的篇目管，[《把翻译和平台插件带到没有开发环境的电脑上》](/gui/18-test-compat-deliver/10-deploy-translations-and-plugins)讲的就是它。

## 官方文档参考

资源清单的写法、路径解析规则与 `qt_add_resources` 的用法，笔者按 [Qt 文档 · The Qt Resource System](https://doc.qt.io/qt-6/resources.html) 核对（该页笔者打开看过），行为基线是 Qt 6.9.1 的文档，本篇代码与输出笔者在 Qt 6.12.0（Linux）上完成。

- [Qt 文档 · The Qt Resource System](https://doc.qt.io/qt-6/resources.html)：qrc 清单、前缀与别名、AUTORCC 的接入。
- qrc 路径相对 qrc 文件目录解析的规则，出处是该文档页 Qt Resource Collection File (.qrc) 一节。
