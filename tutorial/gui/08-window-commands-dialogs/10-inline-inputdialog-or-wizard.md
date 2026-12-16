---
title: "在原处改、用 QInputDialog 询问，还是交给 QWizard 分步收集"
description: "咱们给问用户的这三种办法各画一条适用线，试试 QInputDialog 的几种输入形态，再用 QWizard 搭一个两页的小向导，看必填字段怎样管住下一步按钮。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 在原处改、用 QInputDialog 询问，还是交给 QWizard 分步收集

咱们除了设置窗口，手里问用户要信息的路还有两条。一条是 QInputDialog 的问答，弹出来问一句就收了，一条是 QWizard 的分步收集，好几页慢慢地问。加上咱们已经熟悉的输入框摆在原处，问用户的办法一共就有三种了，您选哪种，依据是要问的东西有多少、用户答完还要不要回头改，而不是看哪种更高级。这一篇咱们把三条路各走一小段，您读完之后，手里有一个能编译能运行的向导小工程，并且有一条能套到自己界面上的选择线。行为笔者按 Qt 6.9.1 的源码与文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 三条路各适合什么

在原处改是咱们的默认答案。设置窗口的字号输入框就是样子，问题摆在它发生的现场，用户改完立刻就看得见预览了，答错了也马上知道错在哪了。要问的东西是一两个数字或选项，而且用户需要边改边看效果的时候，咱们就用它，别的窗口都不用弹的。

QInputDialog 适合的就是“问一句就收”的场合。它是现成的对话框，咱们给一句提问、给默认值，它把输入框和确定、取消都替咱们摆好，用户答完窗口就关了。它的代价也在这里，问题跟现场分开了，用户看不到改完的效果，所以适合它的提问都是没有反馈需求的，比如起个名字的事、确认一个数量、从列表里挑一项。

QWizard 适合的是问题多到一屏放不下的场合。它把提问分成了好几页，每页问的是一两件事，用户一路点着下一步就走到了底。它的代价最贵，多页意味着用户要在脑子里维护好几步的上下文，咱们得把页与页的顺序认真排过。三卷前咱们在[选项太多时的那篇容器比较](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)里比较过容纳内容的容器，向导的取舍逻辑跟那次是同一类的，只是它多了一层“步”的次序。

所以选择线咱们落成一句话，一两个值而且要看效果的，摆在原处就行了，一个不着急的值，咱们交给 QInputDialog，一串要按次序答的问题，咱们交给 QWizard。

## QInputDialog 的几种输入

QInputDialog 按回答的类型分了几种静态函数，getText 问的是一行文字，getInt 和 getDouble 问的是数，getItem 给的是一份列表让用户挑，getMultiLineText 问的是一段长文字。静态函数是开箱即用的写法，一调进去就弹窗了，返回的是用户的回答，取消了就返回空值或零值。咱们想把它的窗口做得更合身的话，也可以像别的对话框一样建对象来用，setIntRange、setIntValue 这些成员也都是现成的。这一篇笔者用建对象的方式验了它的开与关，验证的几行代码摆在下面，咱们建好对象，把 finished 也连上了日志，开出来之后又把它关掉了，那行 input dialog finished: 0 就是这么来的：

```cpp
auto* input = new QInputDialog;
input->setWindowTitle(QStringLiteral("字号"));
input->setLabelText(QStringLiteral("请输入正文字号（8 到 48 磅）："));
input->setIntRange(8, 48);
input->setIntValue(16);
QObject::connect(input, &QDialog::finished, input, [](int result) {
    std::fprintf(stderr, "input dialog finished: %d\n", result);
});
input->open();
QTimer::singleShot(0, input, &QDialog::reject);
```

静态函数是真的会弹窗的，您在桌面上跑下面的工程时可以把对象那句换成 QInputDialog::getInt 看看弹出来的样子，参数就是咱们给对象的那几样。

## QWizard 的页面与 finishButton

向导的骨架咱们搭了一个两页的，第一页问的是字号，第二页做的是核对。工程咱们起名叫 input-dialog-wizard，建在您自己的工作目录里就行，关键的代码是页的定义和字段的登记：

```cpp
class SizePage : public QWizardPage
{
public:
    SizePage()
    {
        setTitle(QStringLiteral("第一步：选字号"));
        spin_ = new QSpinBox(this);
        spin_->setRange(8, 48);
        spin_->setValue(16);
        auto* layout = new QVBoxLayout(this);
        layout->addWidget(new QLabel(QStringLiteral("正文字号："), this));
        layout->addWidget(spin_);
        registerField(QStringLiteral("fontSize*"), spin_);
    }

    QSpinBox* spin_;
};
```

有一处跟 Qt 5 时代的老写法不一样的地方您要留意，registerField 在 Qt 6.9.1 的头文件里是 QWizardPage 的保护成员，笔者在 qwizard.h 里核对过，6.12 的文档也把它列在保护函数里。所以字段不能像老代码那样在页外随手登记，咱们得像上面这样写一个页的子类，登记的动作就放在构造函数里，老代码直接搬到 6.9 是编不过的。字段名末尾的星号是必填标记，登记了必填字段的页，下一步按钮就要等字段填好了才肯亮。

两页都 addPage 进去了之后，咱们跑一遍操作：第一步咱们 restart 回到第一页，看下一步按钮的反应是怎么样的，第二步咱们把值改到 20，看它有没有亮起来的，第三步咱们翻到第二页，看看完成按钮上写的是什么字。日志笔者原样贴在下面：

```text
input dialog finished: 0
wizard page: 0
next enabled before valid: no
next enabled after 20: yes
wizard page: 1
finish button text: &Finish
```

日志咱们逐行读。头一行是 QInputDialog 的关闭记录，开与关的线路算是通了。wizard page: 0 之后的两行值得对照，值还停在初值 16 的时候，下一步是灰的，改到 20 它就亮了。这个行为咱们要多交代一句，QWizard 判断一个必填字段填好了没有，用的标准是当前值与页面的初始值不相等，合法性它是不查的。16 本身是合法的值，可它跟初始值还是一样的，这样的值向导就当成用户还没表态，所以按钮是灰的。这个标准出自官方文档对 registerField 的说明，笔者在 6.12 的 QWizardPage 页面核对过。最后两行是翻到第二页的记录，finishButton 的文字打印出来是 &Finish，随语言和平台而异，桌面上的中文环境里它是“完成”。第二页上咱们还连了 currentIdChanged，把第一页登记的 fontSize 读出来拼进小结文字，字段这套机制的价值，咱们在这里就看到了，后页读前页的值不用传指针，拿字段的名字去问就够了。

> 配图待制作：咱们把两页向导各画一张简图，第一页是字号输入与灰色的下一步，第二页是核对文字与亮着的完成按钮（对照：必填字段未填与已填两种状态）

## 官方文档参考

registerField 的可见性，笔者对照的是本机 qt_src 下的 qwizard.h。必填字段的判定标准，笔者在 [Qt 文档 · QWizardPage](https://doc.qt.io/qt-6/qwizardpage.html) 的 registerField 说明里核对过，页面把它列在了保护函数里。下列文档笔者都打开看过：

- [Qt 文档 · QInputDialog](https://doc.qt.io/qt-6/qinputdialog.html)：getText、getInt、getDouble、getItem、getMultiLineText 几种输入形态。
- [Qt 文档 · QWizard](https://doc.qt.io/qt-6/qwizard.html)：addPage、registerField、必填字段与按钮的管理。
