---
title: "QImage、QPixmap、QIcon 速查"
description: "加载图片、读写像素、缩放、转 QPixmap 显示、给图标准备多个尺寸，笔者按用法逐个讲。"
classes:
  - QImage
  - QPixmap
  - QIcon
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QImage、QPixmap、QIcon 速查

这一页管的是怎么用，您要加载一张图、改像素、缩放、上屏、配图标的话，笔者按顺序讲。它们的表现为什么会这样、哪个环节会出事，笔者都写在手册页里了，您在本页上只看写法。

## 从文件加载，加载完查 isNull

您把路径直接交给构造函数，失败的时候它不报错，`isNull()` 是您唯一的检查手段：

```cpp
QImage img("images/photo.png");
if (img.isNull())
    qWarning() << "加载失败";
```

加载有输出方向的差别，您要改像素的话就留在 QImage 上，只要显示的就转成 QPixmap。QPixmap 对同一个文件路径是带缓存的，第二次构造的时候它就不再读磁盘了。

## 读写像素：pixel、setPixel、scanLine

单个像素您用前两个函数，一整行或者整图的批量处理走 `scanLine()` 拿行的原始指针：

```cpp
QRgb c = img.pixel(x, y);          // 越界返回 12345 并发警告
img.setPixel(x, y, qRgb(0, 200, 200));
uchar *line = img.scanLine(y);     // 批量处理用行指针
```

灰度化这一类的逐像素加工，您读出来算完写回去就行，颜色分量的提取用 `qRed()`、`qGreen()`、`qBlue()` 和 `qGray()`。

## 缩放：scaled 和三种比例模式

多数的场景里您给 `Qt::KeepAspectRatio` 就够用了，平滑的质量是第四个参数管的：

```cpp
QImage scaled = img.scaled(w, h, Qt::KeepAspectRatio,
                           Qt::SmoothTransformation);
```

返回的是新图，您的原图不动。要盖满背景的话用 `Qt::KeepAspectRatioByExpanding`，超出框的部分在绘制时被裁掉。缩放跟着窗口走的时候，您在 `resizeEvent` 里缩一次存成成员，`paintEvent` 只画缓存好的图。

## 上屏：QPixmap::fromImage

处理完的 QImage 一转就能画了，画的位置您选在 `paintEvent` 里：

```cpp
m_pixmap = QPixmap::fromImage(img);
painter.drawPixmap(x, y, m_pixmap);
```

反向取像素的话您用 `pixmap.toImage()`。QPixmap 的构造和转换都得在主线程做，后台线程里您只碰 QImage。

## 图标多尺寸：addFile 和 addPixmap

一枚图标您登记多个尺寸，控件要多大的图标 QIcon 就自己挑，缺的尺寸它拿最接近的给您缩：

```cpp
QIcon icon;
icon.addFile(":/icons/logo16.png", QSize(16, 16));
icon.addFile(":/icons/logo32.png", QSize(32, 32));
```

`logo@2x.png` 这一类的高分屏文件，您登记同一路径的时候它会被顺手收进去。图是代码画出来的话，您直接用 QPixmap 构造 QIcon 或者调 `addPixmap()` 登记一份就行。

| 要做的事 | 写法 |
| --- | --- |
| 加载后查失败 | `img.isNull()` |
| 读、写单个像素 | `pixel(x, y)`、`setPixel(x, y, color)` |
| 批量处理 | `scanLine(y)` 拿行指针 |
| 等比缩到框内 | `scaled(w, h, Qt::KeepAspectRatio, Qt::SmoothTransformation)` |
| 转成可显示的 | `QPixmap::fromImage(img)` |
| 取回像素继续改 | `pixmap.toImage()` |
| 图标配多尺寸 | `icon.addFile(path, size)` |
| 代码现画图标 | `QIcon(pixmap)` 或 `icon.addPixmap(pixmap)` |

## 另见

- [手册：QImage、QPixmap、QIcon](/beginner/02-qtgui/03-image-pixmap)，QPixmap 的像素存在哪、加载失败为什么无声、QIcon 凭什么自己挑图。
- [文档：QImage（Qt 6）](https://doc.qt.io/qt-6/qimage.html)，[QPixmap](https://doc.qt.io/qt-6/qpixmap.html)，[QIcon](https://doc.qt.io/qt-6/qicon.html)。
