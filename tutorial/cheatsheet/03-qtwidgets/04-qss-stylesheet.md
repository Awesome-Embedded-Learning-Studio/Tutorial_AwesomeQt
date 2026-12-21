---
title: "QSS 样式表 速查"
description: "样式表怎么写给单个控件和整个程序、选择器和伪状态怎么写、子控件怎么挑、外部文件加载和主题切换，笔者按用法逐个讲。"
classes:
  - QWidget
  - QApplication
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSS 样式表 速查

样式表 QSS 是一段类似 CSS 的文本，Qt 就按它画您的控件颜色、边框和圆角。笔者在本页按用法把入口、选择器、伪状态和主题切换讲一遍，规则命中和覆盖的原理在手册页里，本页您只看怎么写。

## 单个控件和全局两个入口

改一个控件的时候，您把 `setStyleSheet()` 写在它自己身上，改全程序的话，您就写在 `qApp` 上。您建一个按钮，顺手给它换了底色和圆角：

```cpp
#include <QApplication>
#include <QPushButton>

auto *ok = new QPushButton("确定", this);
ok->setStyleSheet("background: #3498DB; color: white;"
                  "border-radius: 4px; padding: 8px 16px;");

qApp->setStyleSheet("QPushButton { background: #3498DB; color: white; }");
```

控件身上的表管它和它的子控件，全局的表管整个程序。控件身上的权重永远高过全局的，主题切换切不动某个控件的时候，您去查它身上有没有内联的。

## 选择器：类型、ID、后代

类型选择器按类名匹配出您要的一批，ID 选择器按 `objectName` 匹配出单个的，后代选择器限定某个容器里面的。您给删除按钮起了名字，样式就只落在它的头上：

```cpp
btnDelete->setObjectName("deleteButton");
qApp->setStyleSheet(R"(
    QPushButton { padding: 8px 16px; }          /* 所有按钮 */
    QPushButton#deleteButton { background: #E74C3C; }
    QGroupBox QLabel { font-weight: bold; }
)");
```

`#deleteButton` 改的只是您起名的按钮，别的按钮不受影响。`QGroupBox QLabel` 管分组框里的所有标签，您的样式层层往下都落在射程里。讲过的写法列在下面当速览：

| 写法 | 匹配对象 |
| --- | --- |
| `QPushButton` | 该类和它的子类 |
| `.QPushButton` | 只该类，不含子类 |
| `QPushButton#name` | `objectName` 为 name 的实例 |
| `QDialog QPushButton` | 对话框里的按钮，不限层数 |
| `QDialog > QPushButton` | 对话框的直接子按钮 |

## 伪状态：hover、pressed、checked、disabled

交互反馈您用伪状态写，控件处在哪个状态的时候，您写的哪条规则就生效：

```cpp
qApp->setStyleSheet(R"(
    QPushButton { background: #3498DB; }
    QPushButton:hover { background: #2980B9; }
    QPushButton:pressed { background: #1F6DA0; }
    QPushButton:disabled { background: #BDC3C7; }
    QCheckBox:checked { color: #3498DB; }
)");
```

鼠标悬停了，您看到按钮变亮，走的是 `:hover`，按下变深走的是 `:pressed`，`setEnabled(false)` 之后变灰走的是 `:disabled`，可勾选控件的选中态是 `:checked`。几个状态您串着写也可以，`QCheckBox:checked:hover` 就是选中的又悬停的。

## 子控件：QCheckBox::indicator 这类写法

复选框的勾选框、下拉框的箭头这些部件，您用 `::子控件名` 单独挑出来改：

```cpp
qApp->setStyleSheet(R"(
    QCheckBox::indicator {
        width: 18px; height: 18px;
        border: 2px solid #BDC3C7;
        border-radius: 3px;
    }
    QCheckBox::indicator:checked { background: #3498DB; }
)");
```

勾选框成了 18 像素的圆角方框，选中时填上了蓝底。子控件也有自己的伪状态，`QComboBox::drop-down:hover` 就是您悬停在下拉箭头上的时候。

## 从文件加载和主题切换

样式多了写在代码字符串里不好改，您把它们放进 `.qss` 文件，运行时您把内容读进来：

```cpp
QString loadQss(const QString &path) {
    QFile file(path);
    if (!file.open(QFile::ReadOnly | QFile::Text))
        return {};
    return QTextStream(&file).readAll();
}

qApp->setStyleSheet(loadQss(":/themes/light.qss"));
```

换主题的时候，您再读一份再设一次，`setStyleSheet()` 做的是替换，全局的表整个换新了，旧的规则不残留。所以两套主题各自要写成自足的完整表，深色的主题别只写差异行。

## 另见

- [手册：QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet)，样式表管到谁、权重怎么算、伪状态在哪一步匹配。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，样式表接管绘制之后的按钮外观。
- [文档：Qt Style Sheets（Qt 6）](https://doc.qt.io/qt-6/stylesheet.html)，[Style Sheets Reference](https://doc.qt.io/qt-6/stylesheet-reference.html)。
