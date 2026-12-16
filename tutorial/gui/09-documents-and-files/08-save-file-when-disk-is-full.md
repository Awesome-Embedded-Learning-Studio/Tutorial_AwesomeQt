---
title: "保存中途磁盘满了：用 QSaveFile 保护原来的文档"
description: "咱们把直接覆写丢原文的过程演示一遍，再用 QSaveFile 的提交与取消走一次失败保真实验，旧文档完完整整留在原地。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 保存中途磁盘满了：用 QSaveFile 保护原来的文档

您想想保存那一刻的时序：`QFile` 用 WriteOnly 打开旧文档的瞬间，文件的内容就被清空了，新内容一块一块往里写的，写到一半磁盘满了、程序崩了、电断了的话，用户手里剩下的就是半个新文件，原来的文档一个字都不剩了。进度文件丢了咱们还能按没有进度处理，上一篇 `saveProgress` 那样的直写没有大碍，可这个写法挪到正文文档上就行不通了。这一篇咱们把 `QSaveFile` 搬出来，它换了一条保存的路：新内容写到旁边的临时文件里，全部的内容写完也确认无误之后，它一步就把文件改名换好了位，失败的话就丢弃临时的文件，旧文档从头到尾都没有被咱们碰过。您带着上一篇的 `saveProgress` 和 `QFile` 经验过来就够了。您读完之后，能自己复现一次保存中途的失败，亲眼看到 `commit()` 返回 false 而旧文档完完整整留在原地。

## 覆写与换位，两条保存的路

`QSaveFile` 的用法跟 `QFile` 长得很像，`open` 和 `write` 咱们都照用，差别全在收尾的那一步上。您写完之后不能调 `close()`，源码里 `close()` 被声明成外部调不得的私有入口，调它就直接 `qFatal` 把咱们的进程结束掉，所以收尾的路只有两条。想真的保存的话，您就调 `commit()`，它把临时文件改名成了正式的文件名，一次就换到位了。想放弃的话，您就调 `cancelWriting()`，临时的文件被删掉了，旧文档倒是安然无恙。笔者核对的是 Qt 6.9.1 源码 qsavefile.cpp 里 `commit()` 的函数文档，它写明了提交时的两条分支：写的过程中出了错的话，临时的文件删掉了，返回 false 给您。一路顺利的话，文件改名换好了位，返回 true 给您。

写失败这件事还有一个容易看漏的地方。`write()` 返回 true 并不代表数据到了磁盘上，`QSaveFile` 默认把内容攒在咱们的内存缓冲里，写失败常常要到 `commit()` 那一步才暴露出来给您看。咱们拿实验把这一幕演出来，您就看得清返回值该信的是谁了。

## 复现一次保存中途的失败

模拟写失败的办法咱们选目录权限的路子，它不需要 root 的权限，也不需要专门的磁盘。实验工程咱们叫它 save-file-disk-full，建在您自己的工作目录里，main 的骨架是这样：

```cpp
QSaveFile save(doc);
save.setDirectWriteFallback(false);
if (!save.open(QIODevice::WriteOnly)) {
    std::fprintf(stderr, "open 失败：%s\n", qPrintable(save.errorString()));
    return 1;
}
save.write("衣带渐宽终不悔，为伊消得人憔悴。\n");
std::fprintf(stderr, "write 返回 true，新内容还在缓冲里\n");

// 保存进行到一半，目录忽然不让写了：只留读和进入的权限
QFile(dir_path).setPermissions(QFileDevice::ReadOwner | QFileDevice::ExeOwner);
const bool committed = save.commit();
std::fprintf(stderr, "commit 返回 %s，错误信息：%s\n", committed ? "true" : "false",
             qPrintable(save.errorString()));
std::fprintf(stderr, "旧文档还在吗：%s\n",
             readAll(doc).contains(QStringLiteral("昨夜西风")) ? "在" : "没了");
```

旧文档 `novel.txt` 在实验的开头就写好了，它的内容是一句词，您一开头就能看到它。咱们的保存打开以后，咱们把目录的写权限收走，只留读和进入的份，这一手扮演的就是磁盘满或者目录被锁的时刻。机器上的输出是这样：

```text
write 返回 true，新内容还在缓冲里
commit 返回 false，错误信息：Unknown error
旧文档还在吗：在
```

三行各有各的教训。头一行告诉您 `write()` 的返回值不作数的，它收下了内容就报 true，数据其实还在缓冲里。第二行是 `commit()` 的裁决，改名换位需要的是目录的写权限，权限没有了，它就返回了 false，错误文本只有一句含糊的 Unknown error，所以咱们判断的依据是返回值，别指望错误文本替您区分失败的原因。第三行是这一篇真正的成果，旧文档打开读了一遍，开头的那句“昨夜西风”还好好地待在原地，而一个字都没有少。`setDirectWriteFallback(false)` 是咱们明写的默认行为，写不进临时文件的话它就认失败，旧文件它是不会覆写的，注释里也把这一点写明了。

您在自己机器上复现的时候，把代码里的 `setPermissions` 换成手动操作也是一样的：图形界面里把目录设成只读也行，您在终端里跑 `chmod 500 目录名` 也行，跑完程序再把权限改回来就是了，不然临时的目录清不掉。另一条复现的路是挂一个容量很小的 tmpfs 当保存目录，把它写满了来触发失败。这样的路子笔者没有在自己机器上试过，留给您自己走。真程序里拿到 `commit()` 的 false 该做什么呢，`QSaveFile` 已经把现场收拾好了（临时的文件删掉了，咱们的旧文档原样没动），您该做的是按上一篇的路子把失败如实报给用户，再让用户自己决定重试还是放弃好了。

## 官方文档参考

行为笔者按 Qt 6.9.1 的文档与源码核对过，`commit()` 的两条分支、`close()` 的私有化都在 qsavefile.cpp 里核对过了。代码笔者在 Qt 6.12.0（Linux）上编译并运行过。下列文档笔者都打开看过：

- [Qt 文档 · QSaveFile](https://doc.qt.io/qt-6/qsavefile.html)：提交、取消与 `directWriteFallback` 属性的说明。
- [Qt 文档 · QFile](https://doc.qt.io/qt-6/qfile.html)：直接覆写的打开方式，跟本篇对照着看。
