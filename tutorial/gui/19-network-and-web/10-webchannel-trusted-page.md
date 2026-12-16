---
title: "用 Qt WebChannel 与受信页面交换数据，缩小可调用的接口范围"
description: "咱们为页面专写一个窄桥对象，只把该公开的槽和属性注册进 QWebChannel，再用打印把注册清单和暴露清单当面核一遍。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt WebChannel 与受信页面交换数据，缩小可调用的接口范围

咱们在《[在 Qt WebEngine 里打开外部内容，限制导航、下载和权限](/gui/19-network-and-web/09-webengine-external-content-limits)》这一篇里已经把进窗口的网页框在了您自己的白名单里。页面要是想读咱们这边的字号、想调主题，您就得给它搭一座桥，`QWebChannel` 干的就是这个活。桥搭得宽了要出事，您把整个设置窗口对象一挂，它身上的每个槽页面就都调得动了。咱们这一趟要做的就是把桥修窄，专写一个给页面用的窄对象，只放您该公开的槽和属性。这一篇读完了，您手里就有一个注册清单可打印的最小工程，页面上谁被登记了、谁调不到，您拿打印一行一行对得清。

## 桥要窄：专写一个对象给页面用

咱们用的 `QWebChannel` 住在 Qt WebChannel 模块里，这个模块的授权笔者在 Qt 文档的模块页上核对过，模块页给的选项是商业许可、LGPL-3.0 或 GPL-2.0，您装包时按自己的发行包再核对。它的做法用一句话就能说清，注册进去的对象，页面能调的是它的槽和 `Q_PROPERTY` 声明的属性，别的成员过不了咱们这座桥。

所以给页面的桥咱们专门写，别把现成的业务对象直接挂上去。业务对象身上有读写文件的槽、有删除记录的槽，挂上去就全暴露了。桥对象身上只写您打算给页面的那几个槽：

```cpp
class SettingsBridge : public QObject
{
    Q_OBJECT
    Q_PROPERTY(int fontPoint READ fontPoint NOTIFY fontPointChanged)
public:
    int fontPoint() const { return m_fontPoint; }

    // 这是普通公有成员函数，它过不了桥，页面调不到它
    QString debugDump() const { return QStringLiteral("internal"); }

public slots:
    void applyFontPoint(int point);
    QString currentTheme() const;

signals:
    void fontPointChanged(int point);

private:
    int m_fontPoint = 12;
};
```

`debugDump()` 这样的普通公有成员函数，咱们在 C++ 侧随便调，页面侧没有它的份，它既进不了可调用的清单，也不会变成页面收得到的事件。安全性的来源就是这个差别，`QWebChannel` 放行给页面调用的是槽和 `Q_PROPERTY` 声明的属性，普通公有成员函数进不了它的清单。信号走的则是另一条道，页面收得到咱们的信号，您却调不动它的方法，所以咱们把 `fontPointChanged` 挂在属性上给页面当通知用。

## 注册与打印清单

注册的代码只有两行，打印的清单咱们从两个方向取：`QWebChannel::registeredObjects()` 给的是登记了哪些对象，元对象给的是对象身上暴露了哪些成员：

```cpp
channel_ = new QWebChannel(this);
bridge_ = new SettingsBridge(this);
channel_->registerObject(QStringLiteral("settingsBridge"), bridge_);

const QStringList names = channel_->registeredObjects().keys();
const QMetaObject *mo = bridge_->metaObject();
// 遍历 mo->methodOffset() 到 mo->methodCount()，打印每个 QMetaMethod::Slot 的签名
// 遍历 mo->propertyOffset() 到 mo->propertyCount()，打印每个属性名
```

## 本机实验：清单当面核一遍

上面的遍历笔者真写了，跑给您看。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，`QT_QPA_PLATFORM=offscreen`，输出是程序自己打印的：

```text
registered objects: 1
  name: settingsBridge
invokable methods exposed to the page:
  slot: applyFontPoint(int)
  slot: currentTheme()
properties exposed to the page:
  property: fontPoint
indexOfMethod("debugDump()") = -1
signal reached the window: fontPoint=16
done
```

输出的每一段咱们逐段对。登记的对象只有 settingsBridge 一个，页面能见到的名字就是注册时您给的那个字符串。暴露的槽只有 applyFontPoint(int) 和 currentTheme() 两个，暴露的属性只有 fontPoint 一个，跟咱们写在桥身上的声明是一一对应的。`indexOfMethod("debugDump()")` 返回了 -1，说明这个普通公有成员函数连元对象的方法表都进不去，页面想调它的时候也找不着入口。最后一行是笔者在窗口侧连了 `fontPointChanged` 信号的回执，属性变更的信号跨过事件循环回到了 C++ 侧，桥的双向都是通的。

## 收窄之后还差什么

桥窄了，页面能调的就咱们这几个槽，可页面的身份咱们也得管。`QWebChannel` 自己不做鉴别的活，谁拿到了这个 channel 谁就能调，所以上一篇的导航白名单是它的前提，咱们的桥只对受信页面开。您往桥上加新接口时，动作也是简单的，槽加在您的桥对象上，您再跑一遍打印，清单跟声明对上就可以交差了。哪天有个槽页面不该再调了，您把它从桥上挪回业务对象，您把清单再一跑，它就从打印里消失了，收窄的活有没有收干净，咱们用清单说话。

## 官方文档参考

- [Qt 文档 · Qt WebChannel](https://doc.qt.io/qt-6/qtwebchannel-index.html)：模块说明、CMake 接入方式与授权条款，笔者打开核对过。
