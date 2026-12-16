---
title: "关闭改过的文档：另存失败和取消退出后保留哪些内容"
description: "咱们给阅读器装上 maybeSave 和 closeEvent，改过的文档关窗时问一句，保存失败和点了取消的两种时刻窗口都关不上，没保存的内容谁也丢不了。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 关闭改过的文档：另存失败和取消退出后保留哪些内容

文档改过了还没保存，用户点了一下关闭，这时候窗口该不该关的，得有人拦下来问您一句，这一篇管的就是这道关口。内容怎么写出去、写失败了怎么保住旧文件，前两篇都有了交代，这里要补上的是问询与拦下：咱们问不问、怎么问、问了之后三条路各守住什么。第八卷第 13 篇咱们已经把提示的去处分好了工，需要用户停下来决定的事交给 `QMessageBox`，保存确认正是它该出场的时刻。这一篇咱们把那套分工接到阅读器的关闭流程上，询问的事咱们交给 `maybeSave()`，拦下的事交给 `closeEvent()`，窗口标题上的改动标记用 `setWindowModified` 显示出来。您带着第八卷的主窗口和本卷第 2 篇的 `document_path_` 过来就够了，这个成员咱们继续沿用。您读完之后，三个实验情形的每一条输出都能对上号，改过的文档在另存失败和取消退出之后谁来关窗都关不上。

## 改没改过，让窗口报出来

判断的源头是 `QTextEdit` 背后那个 `QTextDocument` 的 `isModified()`，您每敲一个字，它就把改动的标记翻开，保存成功之后咱们再把它翻回去。光翻内部的标记还不够的，用户看不见它的，咱们把标记同步到窗口标题上。Qt 给了现成的机制，标题字符串里写一个 `[*]` 的占位，`setWindowModified(true)` 咱们一调，占位的位置就换成了星号：

```cpp
explicit ReaderWindow::ReaderWindow(QWidget* parent) : QMainWindow(parent)
{
    central_text_ = new QTextEdit(this);
    central_text_->setObjectName(QStringLiteral("central_text_"));
    setCentralWidget(central_text_);
    setWindowTitle(QStringLiteral("阅读器[*]"));
    connect(central_text_, &QTextEdit::textChanged, this, [this] {
        setWindowModified(central_text_->document()->isModified());
    });
}
```

`textChanged` 响了起来，咱们就把文档的改动状态搬上了标题栏，用户扫一眼标题就知道手里的东西干不干净。这一层显示是给用户看的，而 `maybeSave()` 读的是 `isModified()` 本身，两份数据其实是同一份，显示和判断也就不会各说各话了。

## maybeSave 把三条路分好

询问的函数咱们写在窗口自己身上，没改过的就放行，改过了才问。问出来的结果只有三种，每一种的去向咱们都给它定死：

```cpp
// 改过就问，问出三个结果：保存、放弃、取消。返回 true 才允许关
bool ReaderWindow::maybeSave()
{
    if (!central_text_->document()->isModified()) {
        return true;
    }
    QMessageBox box(this);
    box.setIcon(QMessageBox::Warning);
    box.setWindowTitle(QStringLiteral("改动还没有保存"));
    box.setText(QStringLiteral("文档改过了，要保存吗？"));
    box.setStandardButtons(QMessageBox::Save | QMessageBox::Discard | QMessageBox::Cancel);
    box.setDefaultButton(QMessageBox::Save);
    const QMessageBox::StandardButton choice =
        static_cast<QMessageBox::StandardButton>(box.exec());
    if (choice == QMessageBox::Save) {
        return saveDocument();
    }
    return choice == QMessageBox::Discard;
}

bool ReaderWindow::saveDocument()
{
    if (document_path_.isEmpty()) {
        std::fprintf(stderr, "saveDocument：还没有路径，这一篇不展开另存为\n");
        return false;
    }
    QSaveFile file(document_path_);
    if (!file.open(QIODevice::WriteOnly | QIODevice::Text)) {
        std::fprintf(stderr, "saveDocument：写不进去，%s\n",
                     qPrintable(file.errorString()));
        return false;
    }
    file.write(central_text_->toPlainText().toUtf8());
    if (!file.commit()) {
        std::fprintf(stderr, "saveDocument：提交失败，%s\n",
                     qPrintable(file.errorString()));
        return false;
    }
    central_text_->document()->setModified(false);
    setWindowModified(false);
    std::fprintf(stderr, "saveDocument：保存成功\n");
    return true;
}
```

返回值的含义咱们定得很硬的，只有返回了 true 才允许关。保存路线的答案不是咱们给的，答案是 `saveDocument()` 给的。写和提交咱们用的是第八篇的 `QSaveFile`，新内容攒的是临时文件，`commit()` 不过关就是保存没有完成，而旧文档一个字节都没有动过。这里没有商量的余地，改动标记还亮着的，咱们不能把窗口关掉、让用户以为保存成功了。放弃路线返回的是 true，用户的意愿是明确的，改动的丢弃是他自己点的。取消路线返回的是 false，用户什么都没有决定，那就什么都不发生好了。按钮上的字要写动作本身，这样的写法咱们在第三卷立过，弹窗的分工是第八卷第 13 篇定下来的，`exec()` 在这里是合理的，用户必须停下来做他的决定，这一时刻咱们躲不开。

## closeEvent 是最后一道闸

窗口收到关闭请求的时候，Qt 就把事件交给了 `closeEvent()`，咱们在这最后一道闸上问 `maybeSave()`，放不放行由它说了算：

```cpp
void ReaderWindow::closeEvent(QCloseEvent* event)
{
    if (maybeSave()) {
        event->accept();
    } else {
        event->ignore();
    }
}
```

`accept()` 之后窗口才真的关，`ignore()` 之后窗口就原样留着了，事件本身没有改过任何的状态，决定权全在咱们的返回值手里。实验的工程咱们叫它 close-modified-document，三份情形跑的是同一份代码。驱动的关键三行咱们贴给您看，这里写的是情形三，另外的两个情形您换个按钮就是了：

```cpp
window.loadDocument(locked_doc);
window.editor()->insertPlainText(QStringLiteral("补一句")); // 用打字造出改动
window.close(); // closeEvent 里会问 maybeSave，实验代码用定时器替用户点了保存
```

有一处要给您交底，造改动得用 `insertPlainText` 这样的真实编辑动作，`setPlainText` 是会把改动标记洗掉的，用它造的话 `maybeSave()` 问都不问就放行了。实验代码替用户点好了不同的按钮，咱们机器上的输出是这样：

```text
情形一开跑，窗口标题里的改动标记：亮
情形一，close() 之后窗口还开着：是
情形二，close() 之后窗口还开着：否
saveDocument：写不进去，Permission denied
情形三，close() 之后窗口还开着：是
```

咱们带您逐条对。情形一改过了，实验替用户点了取消，标题上的改动标记是亮的，窗口还是开着的，未保存的内容原封不动。情形二改过了，点的是放弃，窗口关上了，磁盘上的旧文件没有人动过。情形三是最要紧的，实验把文档放进了一个没有写权限的目录里，用户点了保存，`saveDocument()` 打开文件就碰了壁，Permission denied 如实地报了出来，保存的路走不通的话，`maybeSave()` 就返回了 false，窗口也就关不上了。这一行的报错文字跟着失败发生在哪一步走（目录不让建临时文件、文件本身只读，报的话就不一样），路径在您的机器上也是您自己的。咱们认的依据是 commit 或 open 的返回值，您别拿错误文字当判断。您在这段输出里看到的是本卷这几篇的合流：文件写不进去的判断来自 `QSaveFile` 的 open，失败保真的底是第八篇垫的，问询与拦下是这一篇装的，最后守住的答案只有一句话，用户还没保存的内容，咱们谁也不能悄悄替他丢掉。

## 官方文档参考

`[*]` 占位与 `accept()`/`ignore()` 的行为笔者按 Qt 6.9.1 的文档核对过，三个情形的输出来自 Qt 6.12.0（Linux）上编译运行的工程。下列文档笔者都打开看过：

- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：`windowModified` 属性与标题里 `[*]` 占位的说明。
- [Qt 文档 · QCloseEvent](https://doc.qt.io/qt-6/qcloseevent.html)：`accept()` 与 `ignore()` 的语义。
- [少打断一次操作：行内提示、QMessageBox 与重复报错的处理](/gui/08-window-commands-dialogs/13-inline-hint-versus-messagebox)：弹窗该不该出场的分工出自这一篇。
