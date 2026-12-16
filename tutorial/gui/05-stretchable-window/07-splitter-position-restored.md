---
title: "让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置"
description: "给相册窗口装上 QSplitter，把两栏比例的决定权交给用户，再用 saveState 与 restoreState 把分隔位置存下来，下次启动原样恢复。"
current_status:
  title: 示例有试跑记录
  detail: 第 5 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置

您已经会用料盒布局把窗口排整齐了，前面几篇里预览区的宽窄也一直是笔者在代码里替用户定好的。这一篇咱们换一个立场，拿相册的目录栏和预览栏做例子，把左边多宽右边多宽的决定权交给用户。等您学完，手上的窗口多了一根能拖的分隔手柄，用户摆好的分隔位置，关掉程序再打开的时候，它还在原来的位置上。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 布局给的比例，用户改不了

`QVBoxLayout` 排出来的比例是写死在代码里的。前面几篇里预览区的宽窄，都是咱们在构造函数里替用户决定的。多数时候这样挺好的，可相册这样的窗口不太一样，目录栏里放十几个相册名的用户，跟只放三个的用户，想要的左右比例不是同一个数。这样的需求就得交给 `QSplitter`，它是一根带手柄的分隔条，用户抓着手柄能左右拖动两栏的边界。

相册窗口咱们用 `QMainWindow` 来搭，目录栏与预览栏的排布都交给 `QSplitter`，而 `setCentralWidget` 把分隔条交给主窗口：

```cpp
splitter_ = new QSplitter(this);
splitter_->addWidget(folder_list_);
splitter_->addWidget(preview_label_);
splitter_->setChildrenCollapsible(false);
setCentralWidget(splitter_);
```

`QSplitter` 本身是一个现成的控件，`addWidget` 依次把两个控件挂了进去，两个控件的中间就有了一根手柄。手柄的默认宽度没有写死的数，Qt 文档在 `handleWidth` 属性的说明里写明了它跟用户的平台和样式走，您拖的时候能感觉到手柄周围可抓的窄带。到这里窗口已经能拖了，咱们跑一遍看看默认的行为。

> 配图待制作：读者看到的相册窗口两栏与分隔手柄截图（对照：目录栏收窄与预览栏收宽两种拖动结果）

## setStretchFactor：窗口拉宽时谁多得

用户拖出来的比例，在窗口不变的时候是稳定的，可窗口拉宽的时候，多出来的宽度归谁，就得看 `QSplitter` 的伸缩系数了。`setStretchFactor` 就是干这个的，第一个参数是控件在分隔条里的序号，而第二个是系数。笔者按 Qt 6.9.1 源码 qsplitter.cpp 的文档注释核对过，这里的 stretch 不是直接的分配比，有效伸缩系数是控件初始尺寸乘上 stretch 再算的，它跟第四篇讲的[建议尺寸、最小尺寸和 QSizePolicy 如何共同约束布局](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)改的是同一个 `QSizePolicy` 的 stretch 属性，`setStretchFactor` 只是替咱们改它的便捷写法。

咱们给目录栏 0、预览栏 1：

```cpp
splitter_->setStretchFactor(0, 0);
splitter_->setStretchFactor(1, 1);
```

这样窗口拉宽的时候，多出来的宽度全进预览栏，目录栏守着自己的内容宽度不动，正是相册该有的行为。笔者在 600 像素宽的窗口里实测，什么系数都不设的默认状态两栏分到 256 和 340，这一组数字随控件的选择与样式走，您跑出来的未必相同，系数设好之后再拉宽窗口的话，目录栏的宽度不再跟着变，多出来的都归了预览栏。

## 别让一栏被拖没了

`QSplitter` 的默认行为是放任一栏被拖到零，这一点咱们不答应。手柄拖到头的时候，目录栏就不见了，留下的只有预览栏，用户想调回来的时候，还得凭记忆去摸不见了的手柄。这就是 `setChildrenCollapsible` 存在的理由，前面构造代码里咱们已经设了 false，它的意思是不允许任何一栏被拖到零。

您把收拢关掉以后，栏宽的下限不再是零，而是这一栏自己的最小尺寸。笔者做了一个实验，把左栏的宽度在代码里直接压到零，再打印两栏的实际宽度：

```text
sizes: QList(70, 526)
```

左栏的宽度没有归零，停在 70 像素的位置上，这是目录栏的最小宽度。您要是想让某一栏保住更多空间，得回头用第 4 篇《建议尺寸、最小尺寸和 QSizePolicy 如何共同约束布局》里的 `setMinimumSize` 或者 size policy 去抬它的下限，`QSplitter` 尊重控件自己报的最小值。

## saveState 与 restoreState：把位置存下来

分隔位置是运行时的状态，程序一退出就没有了。想让它跨启动保留的话，咱们得做两件事：退出前把状态序列化，启动的时候再灌回去。`QSplitter` 为这两步准备好了现成的一对接口，`saveState` 返回的 `QByteArray` 里装着全部状态，`restoreState` 接收的是这个字节串，能解析的话就恢复并返回 true。

保存的时机咱们选在 closeEvent 里。咱们让 AlbumWindow 覆写这个事件，把分隔的状态写进 `QSettings`：

```cpp
void AlbumWindow::closeEvent(QCloseEvent* event)
{
    QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("AlbumWindow"));
    settings.setValue(QStringLiteral("splitter/state"), splitter_->saveState());
    event->accept();
}
```

恢复的时机放在构造函数里，读到的字节串只要非空，咱们就灌给 `restoreState`：

```cpp
const QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("AlbumWindow"));
const QByteArray state = settings.value(QStringLiteral("splitter/state")).toByteArray();
if (!state.isEmpty()) {
    splitter_->restoreState(state);
}
```

`QSettings` 在这里笔者只做了最少限度的使用，读写的细节第九卷会细讲，篇名是《用 `QSettings` 保存已经应用的字号》。您照这两段写完，就能亲眼看到状态回来了。笔者跑了三遍：第一遍是全新的启动，两栏分到的宽度是 256 和 340。第二遍把手柄拖到左栏 150 像素的位置关闭再打开，构造函数里的 `restoreState` 返回 `true`，两栏的宽度变成 150 和 446，正是拖完的样子。第三遍咱们直接再开，两栏的宽度还是 150 和 446。

```text
sizes: QList(256, 340)          // 第一次启动
sizes saved at close: QList(150, 446)
restoreState returned true
sizes: QList(150, 446)          // 重新打开
```

`restoreState` 吃进去的不止栏宽。笔者查过 Qt 6.9.1 的 qsplitter.cpp，`saveState` 序列化的还有 `childrenCollapsible`、手柄宽度、是否拖动实时重排、甚至方向本身，所以拿一个竖向分隔条存的状态去恢复横向的，连分隔条的方向都会跟着变。返回值您要接住，字节串不是这个分隔条写的、或者版本对不上的时候，它返回的是 false。咱们这里用 if 判了非空，严格的写法还应该检查返回值，避免拿一份损坏的数据当成恢复成功。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 qsplitter.cpp 源码与 [Qt 文档 · QSplitter](https://doc.qt.io/qt-6/qsplitter.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QSplitter](https://doc.qt.io/qt-6/qsplitter.html)：分隔条的分栏、伸缩系数与状态保存接口。
- [Qt 文档 · QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html)：伸缩系数与 stretch 属性的归属。
- [Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html)：本篇用到的键值持久化，细讲在第九卷。

分隔位置解决了“用户想自己定比例”的问题，不过放不下的时候，光拖比例就不够了。下一篇咱们看超出一屏的设置项该怎么办，`QScrollArea` 与 `QScrollBar` 的分工在哪里。
