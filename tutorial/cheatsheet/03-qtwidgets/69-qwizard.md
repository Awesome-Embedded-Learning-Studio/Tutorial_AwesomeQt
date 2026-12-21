---
title: "QWizard 速查"
description: "QWizard 怎么摆页面、怎么注册必填字段、怎么让页序跳分支、怎么改按钮文字和加选项，笔者按用法逐个讲。"
classes:
  - QWizard
  - QWizardPage
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWizard 速查

QWizard 把分步收集信息的流程搭成了一个对话框，翻页按钮和页面间的数据传递它都替您管了。笔者在本页按用法把它的 API 过一遍，页面之间的表现为什么会这样，笔者都放在手册页里，本页您只看怎么用。

## 摆一个向导，往里加页面

页面您用 QWizardPage 来装控件，`addPage` 把它接进了向导，页号是自动发的：

```cpp
#include <QWizard>
#include <QWizardPage>

auto *wizard = new QWizard(this);
auto *page = new QWizardPage;
page->setTitle("欢迎");
auto *layout = new QVBoxLayout(page);
layout->addWidget(new QLabel("点下一步继续", page));
page->setLayout(layout);
wizard->addPage(page);   // 返回自动分配的页号
wizard->show();
```

页号要自己定的话，您就用 `setPage(id, page)`，`addPage` 发的自动页号是当前最大页号加一（`qwizard.cpp:2143–2151`）。`startId()` 读的是起始页，`currentId()` 读的是当前页，`restart()` 让您的向导回到了开头。

## 注册字段，星号管必填

您调 `registerField` 把控件的属性注册成了全局字段，名字末尾加的星号表示必填，必填的值没填好，按钮就一直灰着不肯为您亮：

```cpp
auto *nameEdit = new QLineEdit;
auto *agree = new QCheckBox("我已阅读并同意协议");
page->registerField("name*", nameEdit);
page->registerField("agree*", agree);
```

默认属性表替您补了属性和信号（`qwizard.cpp:101–112`），输入框认的是 `text`，复选框认的是 `checked`。判定拿的是当前值跟注册那一刻的值比（`qwizard.cpp:3604–3608`），属性和信号不合适的话您就显式传全：

```cpp
registerField("port*", spinBox, "value", SIGNAL(valueChanged(int)));
```

## 读和写字段：field 与 setField

任何页面里您调 `field("名字")`，别的页注册的值都能读到，返回的是 `QVariant`：

```cpp
void SummaryPage::initializePage() override {
    const QString name = field("name").toString();
    m_label->setText(tr("姓名: %1").arg(name));
}
```

写的时候您用 `setField("名字", 值)`，它是全局的，哪一页您都能改。读了不存在的名字，控制台会给您警告，返回的是空 `QVariant`（`qwizard.cpp:2432–2443`）。读的时机您放在 `initializePage()` 或槽函数里，页面没进向导时读到的只是空值。

## 页序跳分支：重写 nextId

流程不走直线的话，您把页面用枚举页号配 `setPage` 挂进向导，`nextId()` 里按本页的字段值返回目标页号：

```cpp
enum { PageChoice = 0, PageTypeA = 1, PageTypeB = 2 };

int ChoicePage::nextId() const override {
    if (field("mode").toString() == "A")
        return PageTypeA;
    return PageTypeB;
}
```

您见到返回 -1 的页面就是最后一页，“完成”按钮跟着亮了。想跳回历史里见过的页是进不去的，向导把您的动作拦下（`qwizard.cpp:3038–3041`）。

## 改按钮文字与设选项

`setButtonText` 改的是页脚按钮的文字，您在页面上调只对本页生效，您在向导上调是全局生效的：

```cpp
wizard->setButtonText(QWizard::BackButton, "上一步");
wizard->setButtonText(QWizard::NextButton, "下一步");
wizard->setButtonText(QWizard::FinishButton, "完成注册");
wizard->setOption(QWizard::HaveHelpButton, true);
```

`button(QWizard::NextButton)` 能把按钮本尊给您取出来，加图标设提示都随您摆弄。常用的选项还有 `NoDefaultButton`（关掉了回车触发的默认按钮）和 `IndependentPages`（退页时不清您的字段），17 项的全集在 `qwizard.h:63–81`。

## 另见

- [手册：QWizard](/beginner/03-qtwidgets/69-qwizard)，mandatory 字段拿什么判定、默认 nextId 按什么找页、initializePage 在哪几次被调。
- [文档：QWizard（Qt 6）](https://doc.qt.io/qt-6/qwizard.html)，[QWizardPage（Qt 6）](https://doc.qt.io/qt-6/qwizardpage.html)。
