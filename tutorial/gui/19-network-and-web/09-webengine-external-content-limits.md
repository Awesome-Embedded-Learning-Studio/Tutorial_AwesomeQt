---
title: "在 Qt WebEngine 里打开外部内容，限制导航、下载和权限"
description: "咱们把 QWebEngineProfile 和 QWebEnginePage 的三处限制口找齐，导航只在白名单里放行，下载与权限请求当面拒绝，另附一份 offscreen 沙盒起不来的如实记录和桌面验证的步骤。"
current_status:
  title: 教材已成稿
  detail: 第 19 章 · 第 9 节
  variant: published
---

# 在 Qt WebEngine 里打开外部内容，限制导航、下载和权限

咱们要在窗口里嵌一块网页内容的时候，比如您想放一页帮助文本或者一条活动横幅，这块内容的边界就得管住了。它的导航、下载和权限申请分别该怎么管，咱们往下挨个看。嵌网页的窗口您要是还没搭过，照 Qt 文档的第一个 `QWebEngineView` 示例起一个，就够这一篇用的了。请求寿命的底子，咱们在《[从一次 HTTP 请求到结果页](/gui/19-network-and-web/01-http-request-lifetime)》里一起走过。这一篇读完了，您能说出三处限制口各自住在哪个对象上，手里还有一份本机 offscreen 沙盒起不来的如实记录，桌面验证的步骤咱们也给您备好了。

## 限制口的分布：profile 管下载，page 管导航和权限

网页的持久状态归 `QWebEngineProfile` 管，页面本身的行为归 `QWebEnginePage` 管，咱们分头记：profile 管的是持久的东西，比如您的缓存、Cookie 和下载。page 管的是页面本身的行为，比如它的导航和权限申请。限制口按对象分好了类，咱们找的时候就不乱：

- 下载请求走的是 profile 的 `downloadRequested` 信号，参数 `QWebEngineDownloadRequest` 到了咱们手里，您不应答它，下载就成不了。
- 导航的关卡是 `QWebEnginePage` 的虚函数 `acceptNavigationRequest()`，您返回 false，这一次跳转就不发生。
- 权限申请走的是 `QWebEnginePage::permissionRequested` 信号，参数 `QWebEnginePermission` 是个句柄，它身上的 `deny()` 就是咱们拒绝的答复。

这几处 API 的存在和签名，笔者在 6.9.1 源码的 `qtwebengine/src/core/api/` 头文件里逐个核对过，本机 6.12.0 的头文件也是一致的写法。

授权这事咱们当面说清。Qt 文档站的 WebEngine 模块页，笔者抓取的时候被重定向到了文档快照站，这个页面笔者没能打开核对，这个缺口笔者如实记着。这里的依据换成本机 6.9.1 源码里 WebEngine 公开头文件的标注，它写的标注是商业许可与 LGPL-3.0、GPL-2.0、GPL-3.0 并列的组合。内核 Chromium 另带它自己的许可。您发行包里附的许可文件才是准的，您装包的时候按它核对。

## 导航：只放行白名单里的地址

咱们继承 `QWebEnginePage`，把关的虚函数 `acceptNavigationRequest()` 就到了咱们手里，白名单里只放咱们信任的站点：

```cpp
bool TrustedPage::acceptNavigationRequest(const QUrl &url,
                                          NavigationType type, bool isMainFrame)
{
    if (url.host() == QStringLiteral("trusted.example")) {
        return QWebEnginePage::acceptNavigationRequest(url, type, isMainFrame);
    }
    std::fprintf(stderr, "navigation denied: %s\n",
                 url.toString().toUtf8().constData());
    return false;
}
```

白名单之外的地址，咱们一律记一行日志再返回 false。要是网页里的链接点过去没反应，您的状态栏能补一句“已拦下一次跳转”，用户就知道了拒绝发生在哪里。下载和权限咱们也各给一段：

```cpp
connect(profile, &QWebEngineProfile::downloadRequested,
        this, [](QWebEngineDownloadRequest *download) {
    std::fprintf(stderr, "download denied: %s\n",
                 download->downloadDirectory().toUtf8().constData());
    download->cancel();
});
connect(page, &QWebEnginePage::permissionRequested,
        this, [](QWebEnginePermission permissionRequest) {
    std::fprintf(stderr, "permission denied: %d\n",
                 int(permissionRequest.permissionType()));
    permissionRequest.deny();
});
```

咱们把三处限制口写完之后，手里的原则是统一的。页面想往外走的每个动作，咱们都握着决定权，每个拒绝咱们都在日志里留一行。

## 本机实验：offscreen 沙盒起不来，如实记

笔者照上面的写法编了一个最小工程，想在 `QT_QPA_PLATFORM=offscreen` 的环境里跑一遍拿日志，结果是起不来的。本机是笔者用的 Qt 6.12.0（Linux），三次尝试的现象咱们按次序贴在这里：

```text
run 1（建 profile 再建 page）:
creating profile
（进程僵在这里，page 那一行始终没有等到，最后由 shell 外部的 timeout 20 把它收掉）

run 2（只建 profile 打印设置，不建 page）:
before profile creation
（进程僵在这里，profile created 那一行始终没有等到，同样由外部的 timeout 20 收掉）

run 3（加 QTWEBENGINE_CHROMIUM_FLAGS=--no-sandbox --disable-gpu）:
（进程直接以退出码 1 结束，没有输出）
```

这个现象咱们如实解读：WebEngine 的渲染进程需要 GPU 和共享内存这一类桌面资源，offscreen 沙盒给不齐它要的这些资源，profile 的创建就悬在那里。起不来的事就是没做成，笔者不拿想象中的日志充数。您在桌面环境里可以照下面的步骤把实验补完：

1. 您编译同一个工程，正常跑起来，嵌一块 `TrustedPage` 的视图。
2. 您让页面里放一个指向非白名单站点的链接，您去点它，确认界面没有跳转，而控制台打出了 navigation denied 那一行。
3. 您让页面触发一次下载，确认文件没有出现，控制台打出了 download denied 的日志。
4. 您让页面申请通知或者摄像头权限，确认申请被拒，控制台打出了 permission denied 的日志。

profile 与 page 的可打印部分也能当证据，`profile->isOffTheRecord()`、`httpCacheType()`、`persistentCookiesPolicy()` 这些访问函数在桌面环境的控制台里打出来，就是您 profile 的档案记录。哪一项默认值跟您预期的不一样，咱们就用 `settings()->setAttribute()` 调到合用，再把这些访问函数的打印固化在您工程的自检里。

> 配图待制作：咱们三处限制口的分布图，标出 profile 与 page 各管哪些动作（对照：您在导航、下载、权限上收到的三种请求来路）

## 官方文档参考

QWebEngineProfile 与 QWebEnginePage 的类参考页，笔者抓取的时候被重定向到了文档快照站，这个页面笔者没能打开核对，链接咱们就不挂了。您在 doc.qt.io 的 Qt WebEngine 文档里按类名查它们，以站上的实际内容为准。源码侧的核对位置是 6.9.1 的 `qtwebengine/src/core/api/` 头文件，本篇引用过的内容笔者都在那里对过。
