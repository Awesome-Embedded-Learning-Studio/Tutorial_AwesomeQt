---
title: "QWebEngineView：加载网页、注入 JavaScript 和 Profile 隔离"
description: "在 Qt 窗口里内嵌一个 Chromium 浏览器，网页怎么加载、C++ 怎么执行页面里的 JavaScript、Cookie 和缓存怎么隔离，行为对照 Qt 6.9.1 源码。"
classes:
  - QWebEngineView
  - QWebEnginePage
  - QWebEngineProfile
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWebEngineView：加载网页、注入 JavaScript 和 Profile 隔离

QWebEngineView 是摆在咱们窗口里的一个浏览器视图，咱们调 `load()` 它就去取网页，把渲染出来的页面画进自己的客户区里。页面的行为归 QWebEnginePage 管，Cookie 和缓存这些浏览数据是归 QWebEngineProfile 管的，视图、页面、配置这三层就是这么分工的。

创建它您把父对象传进去就成，它自己会塞一个撑满的布局进去（`qwebengineview.cpp:989–1000`），加载一句 `load()` 就走了：

```cpp
#include <QWebEngineView>

auto *view = new QWebEngineView(this);
view->load(QUrl("https://doc.qt.io"));                    // 远程页面
view->load(QUrl::fromLocalFile("/tmp/page.html"));        // 本地文件
view->setHtml("<h1>你好</h1>");                           // 直接喂 HTML 字符串
connect(view, &QWebEngineView::loadFinished,
        this, [this](bool ok) { if (ok) runQuery(); });
```

`loadFinished(bool)` 的参数是主框架加载成没成，您拿 `loadStarted()` 和 `loadProgress(int)` 配着它用，进度条就做起来了（`qwebengineview.h:105–107`）。

## 页面还没加载完，runJavaScript 是白跑的

您想让 C++ 去读页面里的标题或者表格数据，写的代码是这样的：

```cpp
view->page()->runJavaScript("document.title",
    [](const QVariant &result) { qDebug() << result.toString(); });
```

这个调用是异步的，它马上就返回了，结果要等 Chromium 那边把 JavaScript 跑完，才通过回调送回咱们手里。要是页面的加载还没完成，或者内容已经被回收了，Qt 会发一条 `runJavaScript: disabled in Discarded state` 的警告，您的回调拿到的是个空的 `QVariant`（`qwebenginepage.cpp:514–523`）。所以注入要挂在 `loadFinished(true)` 的槽里，加载成之前写下去的脚本是没有执行的。

回调还有个可选的世界编号参数，您不传的话默认带的是 0（`qwebenginepage.h:288–289`）。Qt 用编号把脚本分进隔离的执行环境里，0 是页面自己的主世界，1 是给程序用的应用世界，2 起是留给用户脚本用的（`qwebenginescript.h:39–42`）。您把注入的代码放进应用世界，它就和页面里第三方脚本的变量互不打搅了，两边各自往 `window` 上挂了东西，也是看不见对方的。

## page() 第一次被调用才把页面对象建出来

您看 QWebEngineView 的头文件会发现它不保存页面的指针，懒创建做在 `page()` 里：没有页面的时候，它现场就把一个新的 QWebEnginePage 建出来，并且认下这个页面的所有权（`qwebengineview.cpp:1056–1064`）。没带 profile 的页面构造走的是默认路径，配置空着就落到全局的默认 Profile 上了（`qwebenginepage.cpp:94–98`）。

上面的机制弄明白了，配 Profile 的事就好办了。咱们想让页面用自己配的 Profile，是有两条路可以走的，一条路是您自己建页面再交给 `setPage()`，另一条是让视图替您建好（`qwebengineview.h:36–38`）。还有就是 `page()` 您别到处随手调，您头一次调用就把一个页面和默认 Profile 绑上了，您后来想换 Profile，是要整个 `setPage()` 换页面的。

## Cookie、缓存和隐私模式都归 Profile 管

咱们给 Profile 配持久化的时候，Cookie 存储、HTTP 缓存和持久化目录都是一套齐的，页面的登录状态是跟着它走的。持久不持久是由两个开关定的，缓存放哪是由 `HttpCacheType` 选的，可取的值是内存、磁盘和不用缓存（`qwebengineprofile.h:39–44`），Cookie 存不存盘是由 `PersistentCookiesPolicy` 选的（`qwebengineprofile.h:46–52`）：

```cpp
auto *profile = new QWebEngineProfile("work", this);
profile->setHttpCacheType(QWebEngineProfile::DiskHttpCache);
profile->setPersistentCookiesPolicy(QWebEngineProfile::ForcePersistentCookies);
connect(profile->cookieStore(), &QWebEngineCookieStore::cookieAdded,
        this, [this](const QNetworkCookie &c) { qDebug() << c.name(); });
```

`cookieStore()` 返回给您的就是这个 Profile 自己的 Cookie 存储，每颗 Cookie 落进来的时候它都发一次 `cookieAdded`，要清理的时候您调 `deleteAllCookies()`（`qwebenginecookiestore.h:44–49`）。

您不带名字构造出来的 Profile 是隐私模式，文档写明了它不在本机留记录、也没有持久化的数据和缓存（`qwebengineprofile.cpp:55–62`）。实现里判定的依据是名字空不空，存储名为空它就把自己标成了 off-the-record（`profile_adapter.cpp:66`），数据是全待在内存里的，Profile 销毁了就没了。所以您做多套身份的隔离，就给每套身份起不同的名字各建一个，做隐私窗口就用不带名字的那个，页面归进了哪个 Profile，它的浏览数据就归哪一套。

## 自定义协议要赶在 QApplication 之前注册，晚了就不认

您想把打包进 qrc 资源里的 HTML 当页面加载，又不想起一个本地的 HTTP 服务，走的路是自定义协议：给 `myapp://` 挂一个处理器，页面里所有 `myapp://` 开头的请求都由咱们的代码来应答。Qt 有一条硬性的时机要求，文档的原话是晚来的调用会被忽略（`qwebengineurlscheme.cpp:330–335`），协议的配置是进程级全局的，Chromium 起来之后就不接受新的了：

```cpp
int main(int argc, char *argv[])
{
    QWebEngineUrlScheme scheme("myapp");
    scheme.setFlags(QWebEngineUrlScheme::SecureScheme
                    | QWebEngineUrlScheme::LocalScheme
                    | QWebEngineUrlScheme::LocalAccessAllowed);
    QWebEngineUrlScheme::registerScheme(scheme);   // 必须在 QApplication 之前

    QApplication app(argc, argv);
    ...
    profile->installUrlSchemeHandler("myapp", new MyHandler(profile));
}
```

三个标志各有各的用处，SecureScheme 让这个协议享受 HTTPS 同级的安全待遇，LocalScheme 把它算成本地协议，LocalAccessAllowed 允许本地的页面访问它（`qwebengineurlscheme.h:37–39`）。注册到应答的路径是 `installUrlSchemeHandler()` 把处理器挂上您的 Profile（`qwebengineprofile.h:99`），每个请求都到您的 `requestStarted()` 里走一遍，您从 `requestUrl()` 拿地址，您读完数据就交给 `reply(类型, 设备)`，给不了就调 `fail(UrlNotFound)`（`qwebengineurlrequestjob.h:41–48`）。`reply` 吃的是个 QIODevice，它是异步读的，您把它挂在请求对象底下让它活到读完为止，您在回调返回之前把它销毁了，Chromium 读到的就是无效的数据。

## 请求拦截器能改头、能拦、能重定向，够不着响应头

页面发出的每个请求到达网络栈之前，Qt 把它交给您的拦截器过一遍，Profile 的说明里写的就是拦截、阻止和修改这几个词（`qwebengineprofile.cpp:63–66`）。您继承 QWebEngineUrlRequestInterceptor 实现 `interceptRequest()`，能做的三件事都在 QWebEngineUrlRequestInfo 上，您可以 `block(true)` 拦下请求，可以拿 `redirect()` 改道的，也可以用 `setHttpHeader()` 给您的请求头添一项（`qwebengineurlrequestinfo.h:75–79`）：

```cpp
class AuthInterceptor : public QWebEngineUrlRequestInterceptor {
    void interceptRequest(QWebEngineUrlRequestInfo &info) override {
        if (info.requestUrl().host() == "api.example.com")
            info.setHttpHeader("Authorization", "Bearer " + token_.toUtf8());
        if (info.requestUrl().host().endsWith("tracker.example"))
            info.block(true);
    }
};
profile->setUrlRequestInterceptor(new AuthInterceptor(&profile));
```

有个容易想岔的地方要给您圈出来，CSP 这类的响应头不在拦截器的射程里。拦截器动的是发出去的请求，服务器回什么、自定义协议应答什么，它一个字节都改不了的，您的自定义协议想给页面加 CSP，得在协议处理器的应答内容里带上响应头，走 `setHttpHeader` 是到不了页面的。

一个请求最多是过两道拦截器的，Profile 上的一道、页面上的一道。咱们从源码看它们的次序，WebSocket 的路径里 Profile 拦截器排在前面跑，它跑完之后要是请求没有被改动的，才轮到您的页面拦截器（`content_browser_client_qt.cpp:1320–1324`）。所以全局的鉴权头您放 Profile 拦截器，某个页面特有的过滤放页面拦截器，两者就不会互相覆盖了。

## 另见

- [速查：QWebEngineView](/cheatsheet/05-other-modules/21-qtwebengine)，加载、注入和 Profile 用法的速查卡。
- [手册：QWebChannel](/beginner/05-other-modules/20-qtwebchannel)，C++ 和页面双向通信的另一条路。
- [教程：在 Qt WebEngine 里打开外部内容，限制导航、下载和权限](/gui/19-network-and-web/09-webengine-external-content-limits)，外部页面放进自家窗口要加的限制。
- [教程：用 Qt WebChannel 与受信页面交换数据，缩小可调用的接口范围](/gui/19-network-and-web/10-webchannel-trusted-page)，怎么收窄暴露给页面的接口。
- [文档：QWebEngineView（Qt 6）](https://doc.qt.io/qt-6/qwebengineview.html)，[QWebEnginePage](https://doc.qt.io/qt-6/qwebenginepage.html)，[QWebEngineProfile](https://doc.qt.io/qt-6/qwebengineprofile.html)，[QWebEngineUrlScheme](https://doc.qt.io/qt-6/qwebengineurlscheme.html)，[QWebEngineUrlRequestInterceptor](https://doc.qt.io/qt-6/qwebengineurlrequestinterceptor.html)。
