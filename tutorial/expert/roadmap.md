# 《Qt 源码分析》阅读路线

咱们接着做[全站学习路线][roadmap]里调字号的例子。您照着[《Qt 使用手册》][api]，用 `connect` 把按钮的 `clicked` 信号连到修改字号的槽函数上。点一下按钮，字就大了一点。可您在自己的代码里找一找，究竟是谁调用了这个函数呢？

## 从按钮的点击信号读到修改字号的槽

笔者建议您先读 [QObject 元对象系统][meta]，看看从一个类的元对象里能查到哪些信号。再读[信号与槽的调用过程][signal]，这回咱们看的是窗口里那个具体的按钮。它发出 `clicked` 信号时，Qt 到哪儿去找咱们用 `connect` 建立的连接？找到以后，又是怎么调用槽的？

咱们在头文件里能找到信号的声明，信号的函数体又是从哪儿来的？您要是感兴趣，可以翻到[元对象编译器 moc][moc]，看看它怎样根据类的声明生成代码。

## 在自己的槽函数里打个断点

请您在修改字号的第一行代码上打个断点，启动调试，再点一下按钮。程序停下来后，打开调试器的“调用栈”，从咱们写的槽函数往回看，找找有没有文章里提到的 `QMetaObject::activate`。

如果没装 Qt 的调试符号，或者编译时开了优化，您看到的调用栈可能不完整。咱们也可以直接按文中的文件名和行号，打开 Qt 6.9.1 的源码对照着读。您用的是别的版本，就在相应的文件里搜函数名。头一回读，咱们弄明白 Qt 怎么从按钮发出的信号找到要调用的槽就够了。

## 还有哪些问题值得翻源码？

- 如果槽要排队等候执行，信号带的参数怎么办？您可以接着读[排队连接中的参数拷贝][queued]，看看 Qt 在什么时候复制参数。
- 想知道投递的事件什么时候才轮到处理，咱们先读[事件循环][loop]，再看[事件队列与平台实现][platform]，对照 Linux 下两种等待事件的办法。
- 窗口销毁时，谁来释放按钮？您可以翻开[对象树与所有权][tree]，跟着父对象的析构函数找一找。
- 如果您正打算让程序在另一个线程里读文件，可以从 [QThread 的启动过程][thread]看起，比较一下 Windows 和 Unix 上创建线程的代码。
- 咱们复制一个 `QString`，再改动副本，哪一步才会复制字符？您可以先看 [QString 的内存布局][string]，再读[隐式共享][sharing]。

您还可以从[《Qt 源码分析》全册目录][contents]挑感兴趣的题目。要是想把调字号的功能用到阅读器里，咱们就接着读[《Qt 6 图形界面编程》][gui]，给读者做一个能预览字号的设置窗口。

[roadmap]: /meta/roadmap
[api]: /beginner/roadmap
[meta]: /expert/01-qtbase/01-qobject-meta-system-expert
[signal]: /expert/01-qtbase/02-signal-slot-internals-expert
[moc]: /expert/01-qtbase/17-moc-compiler-expert
[queued]: /expert/01-qtbase/18-signal-slot-deep-dive-expert
[loop]: /expert/01-qtbase/07-event-loop-internals-expert
[platform]: /expert/01-qtbase/20-event-loop-deep-dive-expert
[tree]: /expert/01-qtbase/21-object-tree-ownership-expert
[thread]: /expert/01-qtbase/09-qthread-internals-expert
[string]: /expert/01-qtbase/03-qstring-memory-expert
[sharing]: /expert/01-qtbase/19-cow-implicit-sharing-expert
[contents]: /expert/
[gui]: /gui/roadmap
