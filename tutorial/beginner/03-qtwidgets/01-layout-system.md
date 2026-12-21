---
title: "布局系统：stretch、事件循环和布局的归属"
description: "stretch 和 sizePolicy 谁说了算，addWidget 之后控件什么时候摆好，removeWidget 之后控件归谁，一个容器挂两次布局会怎样。行为对照 Qt 6.9.1 源码。"
classes:
  - QLayout
  - QBoxLayout
  - QHBoxLayout
  - QVBoxLayout
  - QGridLayout
  - QFormLayout
  - QStackedLayout
  - QSizePolicy
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 布局系统：stretch、事件循环和布局的归属

布局是没有自己外观的对象，您在窗口里看不到它，它替您的容器安排子控件的位置和大小，窗口拉伸了、字体和缩放比例变了，它就跟着您的窗口重算一遍。QtWidgets 里常用的五个是 QHBoxLayout 和 QVBoxLayout，管的是一行或一列，QGridLayout 管的是网格，QFormLayout 管的是表单，QStackedLayout 管的是一次只显示一页的切换。

创建的时候您把容器传进布局的构造函数，就等于挂好了：

```cpp
auto *page = new QWidget(this);
auto *outer = new QVBoxLayout(page);   // 构造时传容器，等于立刻 setLayout()
outer->addWidget(new QLabel("标题"));

auto *row = new QHBoxLayout;           // 嵌套的布局暂时不挂容器
row->addWidget(new QPushButton("确定"));
row->addStretch();                     // 弹性空白，把后面的控件推到右边
row->addWidget(new QPushButton("取消"));
outer->addLayout(row);
```

## stretch 按比例切的是整段空间

您给两个控件设的 stretch 都是 1，一个是 Fixed 策略的标签，另一个是 Expanding 策略的文本框，窗口拉宽了之后，标签是纹丝不动的，多出来的空间全归了文本框。比例仍然是 1 比 1 的话，您把标签改成 Preferred，两个控件的结果就是一样宽了，并没有各多出一样多的宽度。

管分空间的函数是 `qGeomCalc()`（`kernel/qlayoutengine.cpp:40` 起），它一共分了三步。头一步把最大尺寸不超过建议尺寸的项按建议尺寸定了下来，让它们退出了分配（`kernel/qlayoutengine.cpp:193–204`）。第二步把剩下的空间按 stretch 的比例切给了其余项，分母是这些项的 stretch 之和（`kernel/qlayoutengine.cpp:228–229`）。第三步把切出来比建议尺寸小或者比最大尺寸大的项，再来一轮的多退少补（`kernel/qlayoutengine.cpp:238–257`）。Fixed 策略是没有 GrowFlag 的，它的上限被压到了建议尺寸（`kernel/qlayoutengine.cpp:361–363`），所以它进不了第二步，您给它的 stretch 写多大都没用。

切空间的那个比例，您在源码里看到的是这两行（`kernel/qlayoutengine.cpp:228–229`）：

```cpp
                if (sumStretch > 0) {
                    fp_w += (fp_space * data->stretch) / sumStretch;
```

咱们看 `fp_space`，它是扣掉了间距之后的整段空间，每一项都按自己的 stretch 占一份。stretch 全为 0 的时候，就改成由 expansive 的项均分，或者由所有的项均分（`kernel/qlayoutengine.cpp:230–233`）。Fixed 策略的上限被压到建议尺寸的位置，就在下面的几行里（`kernel/qlayoutengine.cpp:361–363`）：

```cpp
    if (s.width() == QWIDGETSIZE_MAX && !(align & Qt::AlignHorizontal_Mask))
        if (!(sizePolicy.horizontalPolicy() & QSizePolicy::GrowFlag))
            s.setWidth(hint.width());
```

实测的数字笔者抄在下面，前两行对应上面的两种情形，第三行是网格布局里两列的对照：

```text
stretch 都是 1、标签是 Fixed: 窗口宽=800 标签宽=30(建议尺寸 30) 文本框宽=742
标签改成 Preferred: 标签宽=386 文本框宽=386（可用空间 772，对半分）
网格两列的伸缩设成 1 比 2: 两个建议尺寸相同的按钮宽 191 和 381
```

所以切的是整段空间，多出来的部分只是切完剩下的差值，stretch 相同的两个控件，建议尺寸不同的也会被切成一样宽，stretch 为 0 的项保住的是自己的建议尺寸。您想让哪个控件保持建议尺寸，就把它的策略设成 Fixed，或者不给它 stretch 的值。

## 外层布局的 stretch，管不到嵌套布局里面的控件

您在外层 QVBoxLayout 里套了一个 QHBoxLayout，对外层调了 `setStretch(1, 2)` 之后，内层的控件是没有任何的反应的。

`setStretch(index, stretch)` 设的是同层布局里第 index 项的伸缩（`kernel/qboxlayout.h:55`）。嵌套的布局是作为一项整体参与外层分配的，它里面的控件归它自己管。您对外层写了 `setStretch(0, 2)` 之后，内层布局的高度是 380，旁边的文本框高 192，等于它自己的建议尺寸，内层里两个控件的宽度仍然是相同的。

您要调内层的控件，就得拿内层布局的对象来调。下标越界了是不会崩的，之后您用 `stretch(下标)` 读回来的是 -1。

## Ignored 的控件能被压到零

您把一个空文本的 QLabel 设成了 Ignored，让它和别的控件并排，窗口变窄了之后，它就从您的界面上消失了。

Ignored 作用的方向上，咱们读到的最小尺寸是按 0 算的（`kernel/qlayoutengine.cpp:314–321`）。`setMinimumSize()` 设过的下限仍然是生效的（`kernel/qlayoutengine.cpp:330–333`）：

```text
空标签设 Ignored: 标签宽=0
补一句 setMinimumWidth(40) 之后: 标签宽=40
```

用 Ignored 的话，给它的最小尺寸就不能省，您补一句 `setMinimumWidth()` 它就保得住。

## addWidget 之后控件还没摆好，要等一轮事件循环

您往已经显示的窗口里 `addWidget()` 了一个新控件，紧接着读它的 `geometry()`，读到的是旧值或者默认值，中间插了一句 `activate()`，结果也是一样的。

`addWidget()` 的实现把新控件的显示排进了事件循环（`kernel/qlayout.cpp:836–841`）。在那以前它是隐藏着的，布局把隐藏的控件当成了空项跳过（`kernel/qlayoutitem.cpp:690–693`），您调 `activate()` 也是给它摆不了位置的。重算的时机是下一轮事件循环里的 LayoutRequest 事件，出处是抄在下面的（`kernel/qlayout.cpp:945–958`、`kernel/qlayout.cpp:534–536`）：

```text
addWidget 之后立刻读: (0,0 100x30)
调 layout->activate()，返回 true 之后: (0,0 100x30)
跑一轮事件循环之后: (11,123 278x26)
addWidget 之后自己 show() 再 activate(): (11,141 278x26)
```

您拿这个没摆好的位置去摆浮层或者另一个控件，用的就是错的数。要立刻读位置的话，您的三句写成 `addWidget()`、`show()`、`activate()` 就能读到了，不急的话就等事件循环来摆。

事件的来历咱们可以看得更清楚。`update()` 从当前布局往上找到了顶层布局，给顶层布局的父控件投一个 LayoutRequest（`kernel/qlayout.cpp:945–958`）：

```cpp
void QLayout::update()
{
    QLayout *layout = this;
    while (layout && layout->d_func()->activated) {
        layout->d_func()->activated = false;
        if (layout->d_func()->topLevel) {
            Q_ASSERT(layout->parent()->isWidgetType());
            QWidget *mw = static_cast<QWidget*>(layout->parent());
            QCoreApplication::postEvent(mw, new QEvent(QEvent::LayoutRequest));
            break;
        }
        layout = static_cast<QLayout*>(layout->parent());
    }
}
```

咱们把它解读一下，只有已经激活过的布局才会投事件，所以一轮事件循环里的多次增删只合并成了一次重算。事件到了之后，可见父控件的布局就会调 `activate()`（`kernel/qlayout.cpp:534–536`）。`activate()` 的头三道检查决定了它什么时候什么都不做（`kernel/qlayout.cpp:969–977`）：

```cpp
bool QLayout::activate()
{
    Q_D(QLayout);
    if (!d->enabled || !parent())
        return false;
    if (!d->topLevel)
        return static_cast<QLayout*>(parent())->activate();
    if (d->activated)
        return false;
```

咱们读下来，禁用的时候、没有父对象的时候、已经是最新的时候，函数都直接返回了，它走到末尾的 `d->doResize()`，才会把几何写了下去（`kernel/qlayout.cpp:1029`）。

## removeWidget 之后控件还留在原处

您调了 `removeWidget()` 之后，控件是没有消失的，它还停在原来的位置和大小上。

`removeWidget()` 删掉的只是布局里的那一项，再让布局作废了缓存，等下一轮的重算（`kernel/qlayout.cpp:1306–1309`）。控件的归属、显不显示，它是从来不动的，您别指望它替您收尾：

```text
removeWidget(a) 并跑一轮事件循环: a 的父对象没变，仍然可见，位置和尺寸不变，其余项重排
```

您只想让它在界面上消失的话，补一句 `hide()` 就够了。真的不要了，您可以 `delete` 它或者 `deleteLater()`。控件被删的时候布局自己会把那一项摘掉，咱们看它是怎么知道的：控件的析构会给父控件发 ChildRemoved，布局收到了之后就沿着自己的子项递归查找，把包着这个控件的那一项删掉（`kernel/qlayout.cpp:522–531`、`kernel/qlayout.cpp:473–477`）：

```cpp
        if (child->widget() == w) {
            delete lay->takeAt(i);
            lay->invalidate();
            return true;
        }
```

您 `delete` 一下去布局的项数就少了一，`deleteLater()` 的话要等延迟删除的事件处理完。

## 一个控件只能挂一个布局，第二次静默失败

您的控件已经有布局了，您又给它挂了一个，新布局里的控件就一个都不显示了。两种写法出的警告是不一样的：

```text
QLayout: Attempting to add QLayout "" to QWidget "", which already has a layout
QWidget::setLayout: Attempting to set QLayout "" on QWidget "", which already has a layout
```

头一句的出处是 `new QVBoxLayout(已有布局的控件)`，构造函数发现控件已经有了布局，就把新布局的父对象置空了（`kernel/qlayout.cpp:90–95`）。第二句的出处是 `setLayout()`，它打印了警告之后就直接返回了（`kernel/qwidget.cpp:10311–10317`）。两种写法之下的结果是一样的，您看到的控件保留的都是原来的布局。

新布局成了没有父对象的对象，加进它的控件是不会被换父对象的（`kernel/qlayout.cpp:837–838`），没有人替您释放这些对象，您忘了 `delete` 就会漏内存。没有挂容器就 `addWidget()` 的布局是同一个道理，控件的 `parentWidget()` 是空的，布局自己的 `parentWidget()` 也是空的，`setParent` 只在布局有了父控件的时候才会发生，之后您把这个控件加进一个挂了容器的布局，它才挂到了容器上。

所以您留着头一个布局，往里面加减控件就够了。确实要换的话，把旧的 `delete` 掉再挂新的，换完之后控件的布局就已经是新的了。手册的 [QPushButton](/beginner/03-qtwidgets/17-qpushbutton) 一页提到的入门示例，启动时出的两条警告是同一类的来历，示例自己给同一个分组框挂了两次布局，其中的一条出自 `addChildLayout()`（`kernel/qlayout.cpp:698`）。

## 临时禁用布局之后，要补一句 activate()

您在批量增删控件期间写了 `setEnabled(false)`，改完了之后再写 `setEnabled(true)`，新加的控件是没有摆位置的。

禁用期间布局对事件是一律不响应的（`kernel/qlayout.cpp:512–513`），咱们调的 `activate()` 会直接返回 `false`（`kernel/qlayout.cpp:972–973`）。重新启用了以后，您在源码里找不到一个会自动触发重排的事件：

```text
禁用期间 addWidget 并 resize，跑一轮事件循环: 旧控件位置不变，新控件是 (0,0 640x480)
setEnabled(true) 之后只跑一轮事件循环: 新控件仍是 (0,0 640x480)
补一句 activate(): 两个控件都摆好
```

`setEnabled(true)` 写了之后，您要补一句 `activate()`。

## QFormLayout 默认不换行，标签在输入框左边

`rowWrapPolicy()` 读出来的是 `DontWrapRows`，`fieldGrowthPolicy()` 的值是 `AllNonFixedFieldsGrow`，标签和输入框是在同一行的，标签是排在左边的，您平时看到的表单就是这样的。

两处默认值都追到了样式那里，它们的值取自 `SH_FormLayoutWrapPolicy` 和 `SH_FormLayoutFieldGrowthPolicy`（`kernel/qformlayout.cpp:2026`、`kernel/qformlayout.cpp:1992–1993`）。通用样式返回的是 `DontWrapRows` 和 `AllNonFixedFieldsGrow`（`styles/qcommonstyle.cpp:5329–5334`），qtbase 自带的样式里没有覆盖换行这一项的，咱们查不到任何平台会把标签放到输入框上方的实现。您要换行的话自己调 `setRowWrapPolicy()`，`WrapLongRows` 换的是放不下的行，`WrapAllRows` 换的是全部的行。

## 跑一跑配套的工程

入门示例是笔者跑过的“Qt 布局系统演示”，它的左边是导航菜单和三个按钮，右边用 QStackedLayout 切换了三页，分别是用 QFormLayout 排的个人信息表单、用分组框放字体和主题的外观设置页，还有只有一段文字的关于页，窗口的底部放着保存和重置两个按钮。

```bash
cmake -S src/examples/beginner/03-qtwidgets/01-layout-system-beginner -B build/layout-beginner
cmake --build build/layout-beginner
./build/layout-beginner/01-layout-system-beginner
```

您拖动窗口边缘的时候，导航栏的宽度是不变的，右边的页面会跟着伸缩，您点三个导航按钮，右边的页面就会切换。

进阶示例的窗口标题是 `QSizePolicy Advanced Demo`，您打开后看到内容分成了三块：

```bash
cmake -S src/examples/advanced/03-qtwidgets/01-layout-system-advanced -B build/layout-advanced
cmake --build build/layout-advanced
./build/layout-advanced/01-layout-system-advanced
```

- 第一块：六根色条各用了一种策略，标签上写着策略名。您拖宽窗口的时候，Fixed 那根的宽度不变，Expanding 那根把空间吃了。头文件里其实有七种策略，示例没摆的是 MinimumExpanding。
- 第二块：三根色条并排，中间一根的策略由下拉框切换。您把它切到 Fixed 再拖窗口，它就从跟着伸缩变成了定住。
- 第三块：三根都是 Expanding 的色条，旁边三个数值框调各自的 stretch，出厂是 1、2、3。您把它们全调成 0，三根就平分了。按本页头一节讲的，这里的三个数切的是整段的宽度，三根色条的建议尺寸又是相同的，所以看起来像是在分多余的空间。

两个工程笔者各编译通过了一次，逐个控件的拖动笔者没有做，上面的每一条预期都对应正文里的一次实测，哪一条您拖出来对不上，请告诉笔者。

## 另见

- [速查：布局系统](/cheatsheet/03-qtwidgets/01-layout-system)，五种布局的创建、常用成员和 QSizePolicy 七种策略的速查卡。
- [手册：QWidget 基类](/beginner/03-qtwidgets/11-qwidget-base)，`setSizePolicy()`、`setMinimumSize()` 这些尺寸相关的成员。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，入门示例启动时那两条布局警告的出处。
- [教程：窗口拉宽以后，怎样让预览区多分到空间](/gui/05-stretchable-window/01-preview-gets-the-extra-space)，窗口拉宽时的空间分配。
- [教程：从几条对齐线选择水平布局、垂直布局和网格布局](/gui/05-stretchable-window/02-choosing-a-layout-from-alignment-lines)，按对齐线选布局。
- [教程：表单里的长标签：QFormLayout 的换行与对齐](/gui/05-stretchable-window/03-long-labels-in-qformlayout)，QFormLayout 的换行与对齐。
- [教程：建议尺寸、最小尺寸和 QSizePolicy 如何共同约束布局](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)，建议尺寸、最小尺寸和 sizePolicy。
- [教程：从外边距到行间距，找出多嵌套的一层布局](/gui/05-stretchable-window/05-find-the-extra-nested-layout)，外边距和行间距的排查。
- [教程：留白、QFrame 分隔线与 QGroupBox 分组框](/gui/05-stretchable-window/06-whitespace-qframe-and-qgroupbox)，留白、分隔线和分组框。
- [文档：Layout Management（Qt 6）](https://doc.qt.io/qt-6/layout.html)，[QLayout](https://doc.qt.io/qt-6/qlayout.html)，[QBoxLayout](https://doc.qt.io/qt-6/qboxlayout.html)，[QGridLayout](https://doc.qt.io/qt-6/qgridlayout.html)，[QFormLayout](https://doc.qt.io/qt-6/qformlayout.html)，[QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html)，[QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html)。
