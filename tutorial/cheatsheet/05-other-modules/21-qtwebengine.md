---
title: "QWebEngineView 速查"
description: "QWebEngineView 怎么创建、怎么加载页面、怎么注入 JavaScript、怎么配 Profile 和自定义协议，笔者按用法逐个讲。"
classes:
  - QWebEngineView
  - QWebEnginePage
  - QWebEngineProfile
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWebEngineView 速查

QWebEngineView 是摆在咱们窗口里的浏览器视图，页面的行为归 QWebEnginePage 管，浏览数据是归 QWebEngineProfile 管的。笔者在本页按用法把 API 过一遍，行为和机制的讲解放在手册页里，您用的时候照着写就行。

## 创建和加载页面

创建的时候您把父对象传进去，加载是有三种写法的，远程地址、本地文件和 HTML 字符串各占了一个：

```cpp
#include <QWebEngineView>

auto *view = new QWebEngineView(this);
view->load(QUrl("https://doc.qt.io"));
view->load(QUrl::fromLocalFile("/tmp/page.html"));
view->setHtml("<h1>你好</h1>");
```

加载过程发三个信号给您接，`loadStarted()` 在开工的时候发，`loadProgress(int)` 报告的是进度，`loadFinished(bool)` 负责收尾的活，参数是页面加载成没成了。`setZoomFactor()` 调页面的缩放，`back()`、`forward()`、`reload()` 就是您在浏览器里常见的那几个导航按钮。

## 注入 JavaScript

您用 `runJavaScript()` 让页面替咱们跑一段脚本，结果从回调的 `QVariant` 里拿：

```cpp
view->page()->runJavaScript("document.title",
    [](const QVariant &result) { qDebug() << result.toString(); });
```

这个调用是异步的，您要等页面的加载完成了，脚本才执行的，所以这段要放进 `loadFinished(true)` 的槽里。您多传一个世界编号进去（0 是主世界，1 是应用世界的编号），注入的代码就和页面自己的脚本互不打搅了。

## Profile 配 Cookie 和缓存

咱们给 Profile 配持久化的时候，Cookie 和缓存是由两个开关定的：

```cpp
auto *profile = new QWebEngineProfile("work", this);
profile->setHttpCacheType(QWebEngineProfile::DiskHttpCache);
profile->setPersistentCookiesPolicy(QWebEngineProfile::ForcePersistentCookies);
```

您不带名字构造的 Profile 是隐私模式，数据是只待在内存里的，销毁了就没了。`cookieStore()` 拿到的是 Cookie 存储，要清空的时候您调 `deleteAllCookies()`，每颗 Cookie 落地的时候 `cookieAdded` 都会发一次。

| API | 干什么 |
| --- | --- |
| `QWebEngineProfile(name)` | 带名字的持久化 Profile |
| `QWebEngineProfile(parent)` | 隐私模式，不留记录 |
| `defaultProfile()` | 全局默认的那个 |
| `setHttpCacheType()` | 缓存放内存、磁盘还是不用 |
| `setPersistentCookiesPolicy()` | Cookie 存不存盘 |

## 自定义协议的处理器

您要把注册放在 `QApplication` 构造之前，晚了协议就不被接受了，然后您给 Profile 挂处理器：

```cpp
QWebEngineUrlScheme scheme("myapp");
scheme.setFlags(QWebEngineUrlScheme::SecureScheme
                | QWebEngineUrlScheme::LocalAccessAllowed);
QWebEngineUrlScheme::registerScheme(scheme);
profile->installUrlSchemeHandler("myapp", new MyHandler(profile));
```

处理器里您重写 `requestStarted()`，用 `requestUrl()` 拿的是地址，用 `reply(类型, 设备)` 把您的数据交出去，`fail(UrlNotFound)` 表示的是给不了。传给 `reply` 的设备要在读完之前一直活着。

## 拦截请求

您继承 QWebEngineUrlRequestInterceptor 实现 `interceptRequest()`，挂上您的 Profile 之后，每个发出的请求都从它过一遍：

```cpp
class Auth : public QWebEngineUrlRequestInterceptor {
    void interceptRequest(QWebEngineUrlRequestInfo &info) override {
        info.setHttpHeader("Authorization", "Bearer xxx");
        info.block(true);          // 拦下
        info.redirect(otherUrl);   // 改道
    }
};
profile->setUrlRequestInterceptor(new Auth(&profile));
```

它改的是发出去的请求，响应头是碰不到的。`requestUrl()`、`resourceType()`、`navigationType()` 告诉您这个请求去哪、什么类型，过滤就靠这几个判断了。

## 另见

- [手册：QWebEngineView](/beginner/05-other-modules/21-qtwebengine)，注入为什么挂在 loadFinished 里、Profile 怎么隔离、自定义协议的时机要求。
- [文档：QWebEngineView（Qt 6）](https://doc.qt.io/qt-6/qwebengineview.html)，[QWebEngineProfile](https://doc.qt.io/qt-6/qwebengineprofile.html)。
