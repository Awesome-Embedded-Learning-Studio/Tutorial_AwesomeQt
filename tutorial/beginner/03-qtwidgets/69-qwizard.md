---
title: "QWizard：页序、字段和页脚按钮"
description: "mandatory 字段拿什么判定完整性，默认的 nextId 按什么规则找下一页，initializePage 在哪几次被调到，页脚按钮的验证挂在哪个函数里。行为对照 Qt 6.9.1 源码。"
classes:
  - QWizard
  - QWizardPage
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWizard：页序、字段和页脚按钮

QWizard 管的是分步收集信息的对话框，安装程序里的下一步、下一步、完成就是它搭出来的。它把您给的一串 QWizardPage 按页号串了起来，翻页的顺序、页脚的那一排按钮、页面之间共享的数据，它都替您管了，您要做的只有往页里摆控件。单屏问一句话的活归 QDialog，您自己拿 QStackedWidget 搭翻页也行，带必填校验和回退历史的分步流程交给 QWizard 是省事的。

摆一个两页的小向导，您十几行就够了：

```cpp
#include <QWizard>
#include <QWizardPage>
#include <QLineEdit>
#include <QVBoxLayout>

auto *wizard = new QWizard(this);
wizard->setWindowTitle("注册向导");
auto *page = new QWizardPage;
page->setTitle("您的名字");
auto *nameEdit = new QLineEdit(page);
auto *layout = new QVBoxLayout(page);
layout->addWidget(nameEdit);
page->registerField("name*", nameEdit);
wizard->addPage(page);
wizard->show();
```

## 字段名末尾的星号，比的是注册那一刻的值

您给输入框注册了带星号的字段，“下一步”按钮却还是灰的，输入框里明明已经打了字。遇到这个现象的时候，您要看的是注册初值，星号字段的完整性判定拿的是当前值跟注册那一刻的值比（`qwizard.cpp:3604–3608`），两边的值不相等才算填好了。

```cpp
const QWizardField &field = *it;
if (field.page == this && field.mandatory) {
    QVariant value = field.object->property(field.property);
    if (value == field.initialValue)
        return false;
}
```

初值是在注册的时候存下来的，`resolve` 把控件当时的属性值抄进了 `initialValue`（`qwizard.cpp:178–184`）。输入框的初值多半是空串，效果上等于您做了非空检查，下拉框的初值是打开时的那一项，您的用户不动它，页面就不算完整了。星号在 `QWizardField` 的构造函数里被截掉了，`mandatory` 也顺手置了真（`qwizard.cpp:167–176`），所以您用 `field("name")` 读的时候名字不带星号。属性和信号您不传的话，一张默认表替您补，`QComboBox` 认的是 `currentIndex`（`qwizard.cpp:101–112`），您想存 `currentData` 就得把属性显式写全。

值的判定有一个例外，咱们记着。`QLineEdit` 和 `QAbstractSpinBox` 的星号字段另有一道 `hasAcceptableInput` 复核（`qwizard.cpp:3610–3620`），挂了验证器的输入框，格式不对就算值变了也不放行。

字段的注册时机您不用挑。页面还没进向导的时候，您的注册进的是页面的暂存队列，`addPage` 或 `setPage` 把页面插进来的时候，队列统一冲进了向导的字段表（`qwizard.cpp:3888–3898`、`qwizard.cpp:2184–2187`），所以您在页面的构造函数里注册是完全合法的。重名的字段会被 `addField` 拒掉并给一条警告（`qwizard.cpp:727`），没注册过的名字您去读，控制台给您 `No such field` 的警告，返回的才是空的 `QVariant`（`qwizard.cpp:2432–2443`）。

## isComplete 管按钮灰不灰，validatePage 管点了放不放行

咱们把两个函数放在一起看，两个管的都是“能不能往下走”，管的时刻是不一样的，写混了您的用户看到的现象就不一样了。`isComplete` 的结果决定了下一步跟完成按钮的启停，启停的判定写在了 `_q_updateButtonStates` 里（`qwizard.cpp:1623–1631`），它是实时刷新的。`validatePage` 要等到用户点下了“下一步”的时候才跑，`next()` 打头调的就是 `validateCurrentPage`，它转发的是当前页的 `validatePage`（`qwizard.cpp:3286–3296`），返回假就停在原地。

按钮的自动刷新是 Qt 替您接好的线。`addField` 给每个必填字段的信号接了 `_q_maybeEmitCompleteChanged`（`qwizard.cpp:733–735`），这个槽替您重算一次 `isComplete`，三态翻了才发 `completeChanged`（`qwizard.cpp:471–477`），向导收到了之后接着调 `_q_updateButtonStates`（`qwizard.cpp:2189`）。您重写了 `isComplete` 的话，这套自动接线罩不住您的自定义条件，相关控件的信号您得自己连到 `completeChanged`，连了按钮才会跟着您的判定刷新。所以简单的必填您用星号，复杂的校验您写 `validatePage`，两道关各守各的。

您点了“完成”走的验证也要知道在哪。`Finish` 按钮接的是 `accept()`，验证挂在了 `done()` 里，您的用户过不了就直接返回、向导不关（`qwizard.cpp:3214–3225`），两条路最终都汇到了 `validatePage`。

## 默认的 nextId 找的是页号键序里的下一页

您用 `setPage(1)` 和 `setPage(10)` 挂了两页，您在第 1 页点了“下一步”，跳到的是第 10 页。默认的 `nextId` 遍历的是页号构成的键序，它跳过了自己，返回的是排在当前页后面的头一个页号（`qwizard.cpp:3767–3787`），“默认返回页号加一”的说法只在页号连号的时候碰巧对了。

页号怎么发出来的，`addPage` 的实现里有您要的答案，它拿的是当前最大页号加一（`qwizard.cpp:2143–2151`）。纯 `addPage` 的连加确实得到 0、1、2，中间您插一个 `setPage(100)`，下一个 `addPage` 拿到的就是 101。所以带分支的向导，页号您用枚举配 `setPage` 给定，跳转目标您写在 `nextId()` 的重写里，自动发出来的页号是不敢依赖的。

跳转的途中还有一道拦截，咱们也记下了。目标页已经在历史里的话，控制台给您 `already met` 的警告，前进动作就地取消（`qwizard.cpp:3038–3041`），同一页您一次运行是进不去第二回的，页号不在表里的目标同样被拦（`qwizard.cpp:3042–3045`）。

## 返回方向不调 initializePage，退页把字段拨回注册初值

“initializePage 每次显示前都调用”的说法是误传了，您顺着翻页的唯一通道看就清楚了。前进的方向，目标页的 `initialized` 标志没立过才调它，调完把页记进了历史（`qwizard.cpp:780–785`）。返回的方向是不调它的，您从第 3 页退回了第 2 页，第 2 页的状态原样保留着，`back()` 本身也是不设验证的，历史里退一步就到了位（`qwizard.cpp:3012–3019`）。

退页还有一个您要提防的副作用，咱们当场认清了。`switchToPage` 往回走的时候调的是当前页的 `cleanupPage`，再把 `initialized` 清掉了（`qwizard.cpp:763–769`），而 `cleanupPage` 的默认实现把本页的每个字段都拨回了注册初值（`qwizard.cpp:3546–3555`）。所以您的用户点了“上一步”再回来的时候，页面的输入是被清回初值的，您想让输入留下来就得自己改这个行为。再次前进到这页的时候它才会重新初始化，`initialized` 是这么转起来的。翻页的收尾动作排在队尾，`currentIdChanged` 在页面收拾完了之后才发的（`qwizard.cpp:828`），您在槽里拿到的已经是初始化完的新页。

## 跑一跑配套的工程

入门示例是笔者给您备好的一个“用户注册向导”，四页分别是您的欢迎页、用户信息页、偏好设置页和确认页，页脚的按钮文字定制成了“上一步、下一步、完成注册、放弃”的样子，右下角另有一个帮助按钮给您用。

```bash
cmake -S src/examples/beginner/03-qtwidgets/69-qwizard-beginner -B build/qwizard-beginner
cmake --build build/qwizard-beginner
./build/qwizard-beginner/69-qwizard-beginner
```

您打开它，欢迎页的“下一步”是灰的，勾上了协议复选框它就亮了。用户信息页的姓名和邮箱都带了星号，任一栏空着的时候按钮都点不动，这便是星号字段在管的按钮。偏好设置页按邮箱的域名给了您一句推荐，确认页把前面填的四项汇成了一张清单，您点了“完成注册”，终端里打出了注册完成的记录，您点了“放弃”，打出的就是取消的那行。

## 另见

- [速查：QWizard](/cheatsheet/03-qtwidgets/69-qwizard)，创建页面、注册字段和定制按钮文字的速查卡。
- [手册：QDialog：模态、返回值和关闭的语义](/beginner/03-qtwidgets/60-qdialog)，exec 的模态行为，QWizard 继承自它。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，对话框各类的分工。
- [教程：选项卡、侧边导航和逐步引导的取舍](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)，什么任务值得交给向导。
- [教程：在原处改、用 QInputDialog 询问，还是交给 QWizard 分步收集](/gui/08-window-commands-dialogs/10-inline-inputdialog-or-wizard)，三种收集信息的办法各画在哪。
- [文档：QWizard（Qt 6）](https://doc.qt.io/qt-6/qwizard.html)，[QWizardPage（Qt 6）](https://doc.qt.io/qt-6/qwizardpage.html)
