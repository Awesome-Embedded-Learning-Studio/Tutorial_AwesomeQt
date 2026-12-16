---
title: "从设置窗口提取可以独立测试的阅读偏好"
description: "咱们把字号、换行、幻灯片间隔从 SettingsWindow 的控件里提出来，交给 ReadingPreferences 和 PreferencesStore，设置窗口只管显示和编辑，再用 12 应用、改 20、取消的旧实验线核对新结构。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 从设置窗口提取可以独立测试的阅读偏好

设置窗口跟了咱们八卷，字号的主线咱们已经打磨得很顺了：预览态住在输入框里，已应用态住的屋子是 `applied_size_`，[第九卷第 1 篇](/gui/09-documents-and-files/01-persist-applied-font-size)又把已应用的值存进了 `QSettings`，重开窗口的时候咱们能把它读回来。可是您低头看一眼现在的 `SettingsWindow`，会发现它一个人干了三份活，显示控件是它的本职，提交数值也是它管的，读写设置文件它同样包了。这一篇咱们把读写的活搬出去，提出一个纯数据的 `ReadingPreferences` 结构体和一个管读写的 `PreferencesStore` 类，窗口里留下的活儿就只剩显示和编辑了。您跟着做完之后，改偏好不用开窗口也能测了，测法就是本篇末尾咱们跑过的两条实验线。

环境的口径咱们交代一遍：行为笔者按 Qt 6.9.1 的官方文档核对过，本篇的代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过，输出咱们按原样贴出来，随机器而异的只有路径和您自己加的打印。

## 偏好住在结构体里，窗口只是它的客人

咱们来看这一卷要养的新文件 `reading_preferences.h`，里面住着的东西其实就两样。头一样是纯数据的结构体，咱们把它声明成了下面这样：

```cpp
struct ReadingPreferences
{
    int font_size = 12;             // 预览字号，全书基线 12 磅
    bool wrap_lines = true;         // 正文是否自动换行
    int slide_interval_seconds = 5; // 幻灯片间隔，秒
};
```

这个结构体是没有 `Q_OBJECT` 的，控件指针咱们也没有放，咱们连 `QWidget` 都没让它继承，它在一台没有图形界面的机器上照样能用。它的好处咱们在测试的时候就看见了：过去咱们想核对应用过的字号存下来了没有，咱们就得把窗口构造出来，还得把按钮点了才能观察，如今拿一个 `PreferencesStore` 加一份临时文件就够咱们比对的了，咱们测起来就又快又稳。幻灯片间隔这个新字段是本卷目录里点过名的偏好，咱们顺手把它也放进了结构体，它的存取路径跟字号走的是完全一样的路。

第二样是管读写的类，声明咱们摆在下面：

```cpp
class PreferencesStore
{
public:
    explicit PreferencesStore(QString file_path);

    ReadingPreferences load() const;
    bool save(const ReadingPreferences& preferences);

private:
    QString file_path_;
};
```

`load()` 返回一份完整的偏好，`save()` 把一份完整的偏好写回去，还把写入成功与否告诉了咱们。底层的实现咱们选了 `QSettings` 的 `IniFormat`，文件的位置由构造参数给出来，这一点跟第九卷那个按组织名应用名自动定位的写法是不同的。理由咱们摆在明处：第九卷要的是跟着系统走，这一卷要的是可测试，测试得指着一份咱们自己说了算的文件来跑，位置是咱们在临时目录里定死的，咱们跑完就能删掉它，也不污染您机器上的真实配置。两个写法用的都是 `QSettings`，您日后想换成自动定位，改的只是一个构造函数罢了。

键名咱们沿用了第九卷的分层习惯，全都写在 `reading/` 底下的这一组里，读的时候每个键都带着默认值，而默认值就填在 `ReadingPreferences` 的成员初值上。这么改了以后，默认偏好是多少的问题就有了唯一的一处答案，答案就写在结构体的初值上，`load()` 也只是照着它的初值来读：

```cpp
ReadingPreferences PreferencesStore::load() const
{
    ReadingPreferences preferences;
    QSettings settings(file_path_, QSettings::IniFormat);
    preferences.font_size = settings
                                .value(QStringLiteral("reading/fontSize"),
                                       preferences.font_size)
                                .toInt();
    // wrap_lines 与 slide_interval_seconds 同法，略
    return preferences;
}
```

## 窗口瘦了下来，改动的路只剩两条

`SettingsWindow` 这边的改动，咱们看骨架就够了。类里添了两个成员，`preferences_` 持有当前的偏好，`store_` 管它们的读写。构造函数里窗口做的事，从自己拿主意变成了照单办事，咱们把文件里的偏好读进来，随后咱们再把值摆到控件上去：

```cpp
preferences_ = store_.load();
font_size_spin_->setValue(preferences_.font_size);
applied_size_ = preferences_.font_size;
```

应用与取消走的路，位置咱们也重排了。`applyFontSize(int)` 里多出来的提交动作咱们放在了下面：

```cpp
void SettingsWindow::applyFontSize(int size)
{
    applied_size_ = size;
    preferences_.font_size = size;
    const bool saved = store_.save(preferences_);
    std::fprintf(stderr, "applied: %d, saved: %d\n", size, saved ? 1 : 0);
}
```

您把改动前后对一遍，就看清楚了这扇窗瘦在了哪里。咱们看改动之前的样子，键名是窗口自己挑的，组织名也是它自己定的，写 `QSettings` 的细节全在它肚子里，控件的值和文件里的值之间隔着一层没有写出来的约定。改完了以后，写文件的每一处细节都搬进了 `PreferencesStore`，窗口只需要知道把整份偏好交给它存就行了。将来您想给偏好添一个字段，要动的地方拢共三行，加成员的那行在结构体里，读一键的那行在 `load()` 里，写一键的那行在 `save()` 里，窗口里一行都不用咱们碰。[预览和已应用两种状态](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)那篇里分好的两间屋子还在原位，只是屋子通向文件的路上换了一位管家，这正是这一篇要给咱们的东西。

## 两条实验线，从空白文件跑到重开窗口

书里的实验咱们已经替您跑过了。程序是离屏运行的，操作序列咱们备了两条，都从删掉旧的偏好文件起步。取消实验线的日志，笔者按原样贴在了下面：

```text
--- cancel: 12 applied, 20 previewed ---
loaded: 12
applied: 12, saved: 1
preview: 20
preview: 12
cancel: back to 12
loaded: 12
```

咱们逐行对一遍。头一行的 `loaded: 12` 出现的时候文件还不存在，读到的 12 是结构体里的默认值，这里咱们能对上。中间的四行是老朋友了，`preview: 20` 只进了预览，取消把输入框退回到已应用的 12，`preview: 12` 是退回的动作触发的。最后一行的 `loaded: 12` 是新窗口构造时打印的，这时文件已经在磁盘上了，读到的 12 是真存着的值，出处就是 `store_.save()` 写下去的那些值。跑完之后咱们把文件打开看了一眼，里面的内容就这几行：

```ini
[reading]
fontSize=12
slideIntervalSeconds=5
wrapLines=true
```

您留意文件里的 `slideIntervalSeconds` 与 `wrapLines`，咱们在实验里一次都没碰过它们，它们照样出现在了文件里。这说的是整份偏好一起存的意思：`save()` 写的是完整的 `ReadingPreferences`，它把字段全都带上了。应用实验线咱们也跑了一遍，操作换成把 20 应用了而不是取消，末尾的读回就成了 20：

```text
--- apply: 12 applied, 20 applied ---
loaded: 12
applied: 12, saved: 1
preview: 20
applied: 20, saved: 1
loaded: 20
```

咱们把两条线合在一起看，窗口和偏好各归各位这件事您就验完了，取消是不碰文件的，应用是写了文件的，重开的窗口是从文件起步的。您还想再加一层保险的话，可以把 `PreferencesStore` 单独拎进一个不带界面的测试工程里，偏好咱们存一遍，读出来的结果咱们再逐字段地比对，这样的测试工程跑出来的答案，比开着一扇窗口瞪着眼睛看要干净得多了。

## 官方文档参考

`QSettings` 的键分层与 `IniFormat`，笔者按 Qt 6.9.1 文档核对过。下列文档笔者都打开看过：

- [Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html)：构造函数传入文件名与格式时，设置的读写落在指定的 ini 文件上。
