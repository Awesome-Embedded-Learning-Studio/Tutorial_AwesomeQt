---
title: "QSplashScreen 速查"
description: "QSplashScreen 怎么创建、怎么换状态消息、怎么等主窗口就绪再退场、怎么自定义绘制，笔者按用法逐个讲。"
classes:
  - QSplashScreen
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSplashScreen 速查

QSplashScreen 是主窗口出现之前的启动画面，您给它一张图，它就替您在装载的那几秒里占住屏幕。笔者在本页按用法把它的 API 讲一遍，它为什么会这样表现，笔者都放在了手册页里，本页您只看怎么用。

## 创建，一张图就是全部配置

构造时您把 QPixmap 传进去，窗口的大小和屏幕居中的位置都由图定了，咱们只要再 show：

```cpp
#include <QSplashScreen>
#include <QPainter>

QPixmap pix(":/images/splash.png");
QSplashScreen splash(pix);
splash.show();
```

没有现成图的话，您用 QPainter 在指定大小的 QPixmap 上画背景、标题和版本号，画完了传进构造函数，咱们拿到的效果是一样的。窗口会居中显示在所在屏幕的正中，多屏部署的您想让画面出在副屏，就用 5.15 起的构造函数，头一个参数传那块屏的 QScreen。

## 状态消息：showMessage、message 和 clearMessage

装载的每一步开头您写一句 showMessage，文字立刻就画在画面上了，正在干什么用户看得见：

```cpp
splash.showMessage("正在连接数据库...",
                   Qt::AlignBottom | Qt::AlignHCenter, Qt::white);
// ... 连接数据库 ...
splash.showMessage("正在扫描插件目录...",
                   Qt::AlignBottom | Qt::AlignHCenter, Qt::white);
```

对齐和颜色是您的第二、三个参数，它们默认是左对齐加黑字的，深色的画面上您两项都显式传。可用的矩形是画面四边各让了五像素之后的区域，咱们的对齐旗标在其中排布。每次调用替换了上一条消息，`message()` 能把当前的文字读回来，`clearMessage()` 帮您清掉消息，消息一变 `messageChanged` 信号就发出来了。您的消息里写了 HTML 标签就能换颜色换字号，Qt 会按富文本给您排版。

## 退场：finish 等主窗口上屏

主窗口 show 之后您把指针交给 finish，它等主窗口的窗口句柄真的可见才关掉自己，所以启动画面撤走的那一刻您的主窗口已经在那儿了：

```cpp
mainWindow.show();
splash.finish(&mainWindow);
```

您只用 `close()` 的话就没有这层等待，慢的机器上会露出一瞬的空白桌面。finish 在 Qt 6 里只有带 QWidget 参数的版本，咱们这个主窗口的指针是省不掉的。

## 自定义绘制：重写 drawContents

进度条之类的自绘不走 `paintEvent()`，您的入口是虚函数 drawContents，背景图和 showMessage 的文字都从它前面过，咱们在它里面画就压在了最上层：

```cpp
void drawContents(QPainter *painter) override {
    QSplashScreen::drawContents(painter);  // 官方的字照画
    painter->setBrush(QColor(0, 200, 120));
    painter->drawRect(10, height() - 16, int((width() - 20) * m_progress), 6);
}
```

改完进度您记得调 repaint 而不是 update，重写过的 repaint 自带了一轮事件处理，您的画面当场就刷新了。`pixmap()` 返回的图不带消息文字，当底图读是可以的，您的改动回不到画面上，当画布写就不行了。

## 用法速览

| 用法 | 函数 | 效果 |
| --- | --- | --- |
| 显示画面 | 构造加 `show()` | 图的大小，屏幕居中 |
| 换状态消息 | `showMessage(文字, 对齐, 颜色)` | 文字立刻上屏 |
| 读当前消息 | `message()` | 返回正在显示的文字 |
| 清掉消息 | `clearMessage()` | 画面只剩背景图 |
| 退场 | `finish(主窗口)` | 等主窗口可见再关闭 |
| 自绘 | 重写 `drawContents` | 画在背景图和文字之上 |

用户在启动过程中点一下您的画面，它就隐藏了，这是类自带的鼠标处理，咱们不用写代码。

## 另见

- [手册：QSplashScreen](/beginner/03-qtwidgets/70-qsplashscreen)，processEvents 要不要手动写、文字落点的五像素边距、finish 等的是哪一步。
- [文档：QSplashScreen（Qt 6）](https://doc.qt.io/qt-6/qsplashscreen.html)，[QPixmap](https://doc.qt.io/qt-6/qpixmap.html)。
