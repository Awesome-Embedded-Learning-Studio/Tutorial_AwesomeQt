---
title: "QLCDNumber：液晶数字显示"
description: "如果你用过老式的电子钟、计算器或者汽车仪表盘，一定对那种液晶风格的数字显示不陌生——七段数码管，每个数字由七条线段拼出来，有点工业仪表的味道。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QLCDNumber：液晶数字显示


## 1. 前言 / 那个复古的数字显示器

如果你用过老式的电子钟、计算器或者汽车仪表盘，一定对那种液晶风格的数字显示不陌生——七段数码管，每个数字由七条线段拼出来，有点工业仪表的味道。Qt 里的 QLCDNumber 就是这么一个控件：它把数字渲染成液晶数码管的样式，用来显示计数器、计时器、传感器读数这类"仪表盘数值"再合适不过了。

说实话，QLCDNumber 在 Qt 控件家族里算是个冷门角色，做常规业务界面基本用不到它。但如果你在做工业监控面板、仪器模拟器、游戏计分板或者任何需要"数字仪表"感觉的界面，QLCDNumber 就派上用场了——它自带七段数码管的渲染效果，省去了你自己用 QPainter 画线段的麻烦。而且它的 API 设计得比较精简，display() 一个方法就能搞定整数、浮点数和字符串的显示，配合 setDigitCount 控制位数、setMode 切换进制，一个小小的控件就能满足大部分仪表盘数字显示的需求。

今天我们要把 QLCDNumber 拆解成四个部分来讲：display() 系列方法的整数/浮点/字符串三种调用方式，setDigitCount 位数控制与 setSmallDecimalPoint 小数点显示策略，setMode 在十进制/十六进制/八进制/二进制之间切换的用法，以及一个仪表盘数字显示的典型实战场景——用 QLCDNumber + QTimer 做一个运行时间计数器。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QLCDNumber 属于 QtWidgets 模块，链接 Qt6::Widgets 即可，不需要额外的模块依赖。示例代码中还用到了 QLabel、QPushButton、QSlider、QComboBox、QTimer、QVBoxLayout、QHBoxLayout、QGroupBox 和 QLCDNumber 来搭建演示界面。

## 3. 核心概念讲解

### 3.1 display() 的三种调用方式

QLCDNumber 提供了三个重载的 display() 方法，分别接受 double、int 和 const QString& 类型的参数。这三个方法的行为在大部分情况下是一致的——把传入的值转换成字符串然后渲染到液晶数码管上——但在边界情况下有细微差异，值得逐个说清楚。

display(int) 是最直接的调用方式，传入一个整数值，QLCDNumber 直接把它渲染出来。display(double) 稍微复杂一点：浮点数会被转换成字符串，然后按照当前设置的 digitCount（位数）来决定显示多少位。如果浮点数的小数部分位数太多，超出 digitCount 能容纳的范围，QLCDNumber 会自动截断或者四舍五入。display(const QString&) 最灵活，它直接把字符串内容当作显示文本——你可以传入 "3.14159"、"HELLO"（QLCDNumber 能渲染少量字母）、"--"（负号）之类的特殊内容。

```cpp
auto *lcd = new QLCDNumber;
lcd->setDigitCount(6);

lcd->display(42);         // 显示 "42"
lcd->display(3.14);       // 显示 "3.14"
lcd->display(QString("HELLO"));  // 显示字母 HELLO
```

这里面有一个容易忽略的点：display(int) 和 display(double) 在显示负数时的行为不同。display(-42) 会把负号算在显示位数的占位里，如果 digitCount 不够大，负数会被截断或者触发 overflow 信号。display(double) 同理，负号和小数点都会占用显示空间。而 display(QString) 则是原样渲染字符串中的每个字符，QLCDNumber 内部有一个字符映射表，能渲染数字 0-9、负号、小数点、以及少量字母（A, B, C, D, E, F, H, L, O, P, S, U 和一些小写字母）。传入无法识别的字符时，该位置会显示为空。

另外一个细节是 overflow 信号。当 display() 传入的值转换成字符串后长度超过了 setDigitCount 设置的位数，QLCDNumber 不会截断显示——它会触发 overflow() 信号，并且在视觉上显示 "——"（全横线）来表示溢出。这一点跟很多初学者的预期不一样：你以为它会自动多显示几位，实际上它直接告诉你"放不下了"。

```cpp
auto *lcd = new QLCDNumber;
lcd->setDigitCount(3);
lcd->display(999);   // 正常显示 "999"
lcd->display(1000);  // 溢出！显示 "——"，触发 overflow 信号

connect(lcd, &QLCDNumber::overflow, this, []() {
    qDebug() << "LCD overflow!";
});
```

所以实际使用时一定要根据你的数值范围预留足够的 digitCount。比如显示 0-9999 的计数器，至少要设 setDigitCount(4)；显示带两位小数的浮点数，比如 -99.99 到 999.99，需要 setDigitCount(6)——6 个位置分别给：3 位整数 + 小数点 + 2 位小数，如果可能有负号还得再加一位变成 7 位。

### 3.2 setDigitCount 位数与 setSmallDecimalPoint 小数点

setDigitCount(int) 控制 QLCDNumber 的显示位数，也就是液晶数码管有多少个"数字槽位"。默认值是 5，也就是说默认情况下能显示 5 个字符。这个值包含数字、小数点和负号在内——也就是说 setDigitCount(4) 并不代表能显示 4 位整数，而是能显示 4 个"字符位"，如果你要显示一个带小数点的数字比如 12.3，小数点占一位，实际整数部分只有 2 位。

```cpp
auto *lcd = new QLCDNumber;

lcd->setDigitCount(3);
lcd->display(1.2);    // 显示 "1.2"（3 个位置：1 + . + 2）
lcd->display(12.3);   // 溢出，需要 4 个位置但只有 3 个

lcd->setDigitCount(6);
lcd->display(123.45); // 正常显示 "123.45"
```

setSmallDecimalPoint(bool) 是一个和 digitCount 配合使用的属性。默认情况下，小数点和负号都会独立占一个字符位。但如果 setSmallDecimalPoint(true)，小数点会被渲染在相邻两个数字之间的缝隙里，不再单独占用一个位置。这样一来，同样 4 个数字槽位，关闭 setSmallDecimalPoint 时最多显示 "12.3"（小数点占一位），开启 setSmallDecimalPoint 时最多显示 "123.4"（小数点挤在 3 和 4 之间）。

```cpp
auto *lcd = new QLCDNumber;
lcd->setDigitCount(4);

// setSmallDecimalPoint 默认 false
lcd->display(12.34);  // 溢出！小数点占位，需要 5 个位置

lcd->setSmallDecimalPoint(true);
lcd->display(12.34);  // 正常显示 "12.34"，小数点不占位
```

setSmallDecimalPoint 的视觉差异在不同平台上可能略有不同——有些渲染引擎把小数点画得很小，有些画得相对明显。如果你对显示精度有严格要求，建议实际编译运行一下看看效果。另外 setSmallDecimalPoint 只影响小数点的占位行为，不影响负号的占位——负号始终占用一个字符位，没有"小负号"的说法。

digitCount() 方法可以读取当前设置的位数。这个属性只影响显示，不影响内部存储——QLCDNumber 内部存储的是最后一次 display() 传入的值，你可以随时通过 value()（返回 double）或 intValue()（返回 int）来获取当前存储的值。

```cpp
auto *lcd = new QLCDNumber;
lcd->display(42);
lcd->value();    // 42.0
lcd->intValue(); // 42
```

这里有一个容易混淆的地方：value() 和 intValue() 返回的是最后一次 display() 调用时传入的数值（经过类型转换后的结果）。如果你用 display(QString("HELLO")) 显示了一个字符串，value() 和 intValue() 会返回 0——因为 "HELLO" 不是一个合法的数字，QLCDNumber 内部没有存储对应的数值。

### 3.3 setMode 十进制/十六进制/八进制/二进制

QLCDNumber 支持 four 种数字显示模式：十进制（Dec）、十六进制（Hex）、八进制（Oct）和二进制（Bin），通过 setMode(QLCDNumber::Mode) 来切换。默认模式是十进制。

```cpp
auto *lcd = new QLCDNumber;
lcd->setDigitCount(8);

lcd->setMode(QLCDNumber::Dec);
lcd->display(255);   // 显示 "255"

lcd->setMode(QLCDNumber::Hex);
lcd->display(255);   // 显示 "FF"

lcd->setMode(QLCDNumber::Oct);
lcd->display(255);   // 显示 "377"

lcd->setMode(QLCDNumber::Bin);
lcd->display(255);   // 显示 "11111111"
```

二进制模式需要特别大的 digitCount。255 的二进制是 8 位，1023 的二进制是 10 位，65535 的二进制是 16 位。如果你要显示一个 16 位二进制数，需要 setDigitCount(16) 甚至更多（考虑前导零或空格）。十六进制模式相对紧凑，0-65535 只需要最多 4 位。八进制介于两者之间。

setMode 只影响 display(int) 和 display(double) 的渲染方式，不影响 display(QString)。当你调用 display(QString) 时，字符串内容直接原样渲染，setMode 的设置被忽略。所以如果你想要在十六进制模式下显示 "0xFF"（带 0x 前缀），不能用 display(255)——它只会显示 "FF" 不带前缀。你需要自己把数值转换成带前缀的字符串然后 display(QString("0xFF"))。

```cpp
auto *lcd = new QLCDNumber;
lcd->setMode(QLCDNumber::Hex);
lcd->display(255);                   // 显示 "FF"（没有 0x 前缀）

// 手动构造带前缀的字符串
lcd->display(QString("0x%1").arg(255, 0, 16).toUpper());  // 显示 "0xFF"
```

mode() 方法返回当前的显示模式，枚举值是 QLCDNumber::Dec / Hex / Oct / Bin。实际工程中十六进制模式用得最多——在调试工具、寄存器查看器、内存地址显示这些场景下，十六进制是标配。二进制模式偶尔用在位操作的可视化上，但 digitCount 需求太大，不太实用。八进制模式基本没人用，但它确实存在。

还需要注意一点：setMode 对 display(double) 的影响。在非十进制模式下，display(double) 会先把浮点数截断为整数（取整），然后按指定的进制显示。也就是说 display(3.14) 在十六进制模式下会显示 "3"（因为 3.14 取整为 3，十六进制还是 3），而不是 "3.14" 的小数部分——因为十六进制浮点数表示不是 QLCDNumber 支持的功能。

### 3.4 仪表盘数字显示的典型场景

QLCDNumber 最典型的应用场景是各种仪表盘、监控面板和实时数据显示。我们来做一个具体的场景：用 QLCDNumber + QTimer 实现一个运行时间计数器，类似工业设备上的"累计运行时间"显示。

这种场景的核心逻辑很简单：一个 QTimer 以固定间隔（比如 1 秒）触发 timeout 信号，槽函数里递增一个计数器变量，然后调用 lcd->display() 更新显示。计数器的值可以格式化为 "时:分:秒" 的形式，用 display(QString) 直接传入格式化后的字符串。

```cpp
// 核心逻辑：每秒更新一次
m_elapsedSeconds = 0;
m_timer = new QTimer(this);
m_timer->setInterval(1000);
connect(m_timer, &QTimer::timeout, this, [this]() {
    ++m_elapsedSeconds;
    int hours = m_elapsedSeconds / 3600;
    int minutes = (m_elapsedSeconds % 3600) / 60;
    int seconds = m_elapsedSeconds % 60;
    m_lcd->display(QString("%1:%2:%3")
        .arg(hours, 2, 10, QChar('0'))
        .arg(minutes, 2, 10, QChar('0'))
        .arg(seconds, 2, 10, QChar('0')));
});
m_timer->start();
```

这里有一个容易踩的坑：QLCDNumber 渲染冒号时，冒号是作为七段数码管的一部分来绘制的。不同平台上冒号的渲染效果差异比较大——有些平台把冒号画成两个圆点（标准数码管风格），有些画成一条竖线或者干脆不显示。如果你发现冒号显示异常，可以考虑换成 display(QString("%1h%2m%3s")) 之类的格式，或者干脆不用 QLCDNumber 而改用 QLabel + 自定义字体。

QLCDNumber 的视觉风格可以通过 QSS 做一定程度的自定义，但定制空间有限。QSS 可以控制 QLCDNumber 的 background-color 和 color 属性——background-color 是整个控件的背景色（模拟 LCD 屏幕的底色），color 是数字线段的颜色。默认的配色是浅灰色背景加深灰色线段，很有老式计算器的感觉。

```css
QLCDNumber {
    background-color: #1a1a2e;
    color: #00ff88;
    border: 2px solid #333;
    border-radius: 4px;
}
```

上面这段 QSS 会把 QLCDNumber 变成深色背景配绿色数字——典型的仪表盘/工业显示器配色。QLCDNumber 的 QSS 支持相当有限，你不能通过 QSS 改变线段的粗细、圆角、发光效果等。如果需要高度自定义的数码管效果，还是得自己用 QPainter 画，或者用自定义字体（比如搜索 "seven segment font"）。

另外一个常见的仪表盘用法是显示传感器的实时读数。比如一个温度传感器每 500ms 上报一次温度值，你可以直接 lcd->display(temperature)，温度值就会实时更新在数码管上。这种方式比 QLabel 更有"仪表"的感觉，特别是在深色主题的界面里。

## 4. 踩坑预防

第一个坑是 digitCount 不够导致 overflow。QLCDNumber 不会自动扩展显示位数，超出范围就直接显示溢出。解决方案是根据最大可能的数值仔细计算需要的位数，整数位数加上小数点（如果不开启 setSmallDecimalPoint）加上小数位数再加上可能的负号位，总和就是最小 digitCount。

第二个坑是 setSmallDecimalPoint 的视觉差异。开启后小数点确实不占位了，但在某些平台上小数点可能渲染得非常小，几乎看不见。如果你的界面要在多个平台上运行，建议测试一下各平台的实际效果。

第三个坑是二进制模式的位数需求。一个 quint16 的二进制表示需要 16 位，一个 quint32 需要 32 位——QLCDNumber 设 setDigitCount(32) 在界面上会占非常宽的空间，而且 32 个数码管排成一排可读性很差。如果确实需要显示二进制，考虑把它分成几段（比如每 8 位一段）分别显示。

第四个坑是 display(QString) 传入不支持的字符。QLCDNumber 只能渲染数字、少量字母、负号、小数点和冒号。其他字符（比如中文、特殊符号）会被显示为空白。如果你发现某个位置"空了"，检查一下传入的字符串里有没有不支持的字符。

第五个坑是 QSS 对 QLCDNumber 的支持有限。你只能改背景色和前景色，不能改线段粗细、不能加发光效果、不能改变数码管的基本形态。如果需要高度自定义的外观，QLCDNumber 可能不是最佳选择。

## 5. 练习项目

我们来做一个综合练习：创建一个"数字仪表盘演示"窗口。窗口顶部是一个大的 QLCDNumber（digitCount 设为 8），用来显示当前数值。中间区域分为三行：第一行是一个 QSlider（0-9999）和一个 QComboBox（选择显示模式：十进制/十六进制/八进制/二进制），滑块拖动时实时更新 LCD 显示；第二行是一个 QPushButton 启动/停止计时器，点击后 QTimer 以 1 秒间隔递增计数器，LCD 显示 "HH:MM:SS" 格式的运行时间；第三行是一个 QDoubleSpinBox（范围 -999.99 到 999.99），用来演示 display(double) 和 setSmallDecimalPoint 的效果。窗口底部有一个状态栏 QLabel，当 LCD 发生 overflow 时显示红色警告文字。

提示：切换显示模式时需要同时调整 digitCount，因为二进制模式比十进制需要更多位数；计时器显示需要用 display(QString) 因为冒号不在 display(int) 的渲染范围内。

## 6. 官方文档参考链接

[Qt 文档 -- QLCDNumber](https://doc.qt.io/qt-6/qlcdnumber.html) -- 液晶数字显示控件

[Qt 文档 -- QTimer](https://doc.qt.io/qt-6/qtimer.html) -- 定时器类（配合 QLCDNumber 实现计时器）

---

到这里，QLCDNumber 的核心用法就全部讲完了。display() 的三种重载覆盖了整数、浮点数和字符串的显示需求，其中 display(QString) 最灵活但要注意字符集限制。setDigitCount 控制显示位数，计算位数时一定要把小数点和负号考虑进去，或者开启 setSmallDecimalPoint 让小数点不占位。setMode 支持四种进制切换，十六进制在调试工具中最常用，二进制位数需求大要谨慎使用。仪表盘场景是 QLCDNumber 最适合的用武之地，配合 QTimer 和信号槽可以轻松实现计时器、计数器和实时数值显示。虽然它不能通过 QSS 做太多视觉定制，但在需要"工业仪表"风格的界面里，QLCDNumber 依然是 Qt 自带的最快上手方案。

## 进阶：QLCDNumber 进阶


[3.35 QProgressBar 进阶](35-qprogressbar) 把显示家族送进第三站。QProgressBar 难在把画笔全交给 QStyle，自己只把值与范围记准，QLCDNumber 正相反，paintEvent 里 QStyle 一次都没出现，格子坐标、七段多边形、明暗描边全由自己画。官方文档说它是 Qt 里最老的部分，来源能追到 Sinclair Spectrum 上的一段 BASIC 程序，出处 qlcdnumber.cpp 第 69-70 行。咱们对着源码把行为边界重新量一遍，源稿在溢出表现和 smallDecimalPoint 的占位上偏得最远，正文按源码改准。

默认值照 35 篇的样子记下。不带参数构造直接委托 QLCDNumber(5, parent)，出处第 295-298 行，init() 里落定的状态是 val 为 0、base 十进制、smallPoint 假、段样式 Filled、边框 Box 加 Raised，出处第 320-331 行，digitCount 默认 5，属性文档在第 351 行。正文引用以 qlcdnumber.cpp 为主，源稿的断言笔者逐条对着源码核过，三处推翻、几处补边界，都在下面各节里。

### 溢出时画面停在旧内容上，value() 已经换了新值

display(double) 的实现咱们原样摆出来看：

```cpp
// qlcdnumber.cpp 第 502-512 行
void QLCDNumber::display(double num)
{
    Q_D(QLCDNumber);
    d->val = num;
    bool of;
    QString s = double2string(d->val, d->base, d->ndigits, &of);
    if (of)
        emit overflow();
    else
        d->internalSetString(s);
}
```

d->val = num 排在溢出判断前面。您要是拿 value() 做联动，溢出那一刻读到的已经是塞不进去的新值，屏幕上却还挂着旧字符串。溢出分支只发 overflow() 信号，internalSetString 没被调用，digitStr 原样保留，画面停在最近一次成功显示的内容上。源稿说超出范围会 “显示全横线”，6.9.1 里找不到依据，推翻。display(int) 同款结构，出处第 539-549 行。溢出信号的文档另有说明，它从不因 setDigitCount() 而发出，出处第 108 行，调位数这个动作本身不会误报。

display(QString) 不做溢出检查，超长的字符串在 internalSetString 里被静默截断，smallPoint 关着取右端 ndigits 位，开着装满即停，出处第 685-689 与 705-706 行，overflow 信号在字符串路径上一次都不会响。您用字符串重载显示动态内容时，长度得自己把关。

### digitCount 反过来决定精度，smallDecimalPoint 的省位只认字符串

display(double) 的字符串来自 double2string，降精度的循环值得咱们盯着看：

```cpp
// qlcdnumber.cpp 第 181-189 行（double2string 内）
        int nd = ndigits;
        do {
            s = QString::asprintf("%*.*g", ndigits, nd, num);
            qsizetype i = s.indexOf(u'e');
            if (i > 0 && s[i+1]==u'+') {
                s[i] = u' ';
                s[i+1] = u'e';
            }
        } while (nd-- && (int)s.size() > ndigits);
```

咱们看 %g 的精度参数，它从 ndigits 起步，字符串超长就减一位重试，所以 digitCount 不只管放得下几个字符，还反过来决定浮点数留几位有效数字，源稿讲的双向关系是真的。降法有两条路，定点压位数，压不动就落科学计数法，“e+” 被换成空格加 e，出处第 184-188 行。

咱们拿三个值推一遍。display(12.34) 配 digitCount(4)，“12.34” 五个字符压不进四格，精度降到三位有效数字得 “12.3”，四个字符放下，不溢出，屏幕显示 12.3。display(-99.9) 配 digitCount(4) 进的是另一条支线：“-99.9” 五字符超，降到两位有效数字，四舍五入得 -100，可指数不小于精度，%g 就改走科学计数法，-100 是 1.0 乘 10 的平方，指数 2 等于精度 2，出来的是 “-1e+02”，经 e+ 替换成 “-1 e02” 六字符，出处第 184-188 行，还是放不下，判溢，画面停在旧内容上，digitCount 给 5 才放得下原样的 “-99.9”。源稿按负号加三个数字共四格的算术说它刚好放下，算式看着对上，%g 的科学计数法支线根本没让它走到那一步。display(-999.9) 配 digitCount(4) 同样溢出，%4.3g 直接给 “-1e+03”，替换成 “-1 e03” 六字符，判溢发信号。

smallDecimalPoint 的省位只对字符串路径生效。display(QString) 直进 internalSetString，smallPoint 为真时点号从字符流里剥出来记进 points 位图，槽位只数数字，出处第 690-724 行，您拿 “12.34” 走字符串重载、digitCount 给 4，就靠它省下一位。display(double) 的溢出判定发生在 double2string，那里不知道 smallPoint 的存在，判的是含小数点的字符串总长，您开了 smallDecimalPoint，digitCount 的需求一位都没省下来。源稿说开了它 display(12.34) 只需 digitCount(4)，照源码跑出来是显示 12.3，同样推翻。

int 路径的负号另有一套嵌位法。int2string 把 num 取过绝对值再格式化，负号嵌进右对齐的前导空格里，出处第 151-161 行。您按 int 重载喂 -999、digitCount 给 4，“ 999” 嵌成 “-999”，四个字符。digitCount(3) 时前导空格没了，insert 把总长顶到五，判溢。负号要多要一位，这一点成立，机制是借前导空格，跟格子算术不相干。

digitCount 自身带着钳位，大于 99 警告并压到 99，小于 0 压到 0，出处第 360-372 行。警告文案里还留着 setNumDigits 这个改名前的老 API 名，您在控制台看到它，别去找一个当前版本里不存在的函数。

### setMode 两行完成换制，intValue 与屏幕各算各的

咱们把 setMode 的实现看全，一共两行，d->base = m，接着 display(d->val)，出处第 470-475 行。base 换掉，拿存的 val 重显一遍，val 没动，您切完 Hex 再读 value()，报的还是 255.0。格式化交给 int2string，十六、十、八进制分别走 %*x、%*i、%*o，二进制分支自己拿缓冲区从低位往高位拼，出处第 122-150 行。

非十进制下的 double 要过一道 int 域检查，num 超出 int 范围直接判溢返回空串，出处第 172-179 行，检查过了用 (int) 强转截断，出处第 179 行。intValue() 的取整方式跟这里不一致，它返回 qRound(d->val)，四舍五入，出处第 527-531 行。255.99 在 Hex 模式下屏幕显示 FF，截断成 255，intValue() 却报 256。两处各算各的，您在联动代码里别混用。

display(QString) 喂进来的值走另一套语义，s.toDouble(&ok) 转得动就存，转不动存 0，出处第 565-574 行。您拿 “0xFF” 走 display(QString)，digitStr 里存的是原文，接着调 setMode，重显的是 val 里的 0，字符串画面被数值化显示顶掉。文档对这个重载写着 `disregards mode() and smallDecimalPoint()`，出处第 555-556 行，前半句与实现一致，后半句要打折扣，布局照样受 smallPoint 影响，点号照旧剥进位图。查溢出有现成的 checkOverflow 两重载，内部把 int2string 或 double2string 预演一遍看长度，出处第 427-449 行，您显示大数之前可以拿它探路。

### SegmentStyle 落成两个标志位，默认值以代码为准

setSegmentStyle 的实现只有两行赋值，咱们直接看，d->fill 在 Flat 或 Filled 时为真，d->shadow 在 Outline 或 Filled 时为真，出处第 1142-1148 行。三档样式落成两个位的组合，Outline 只描边，Filled 填充加描边，Flat 只填充。绘制侧 drawSegment 里，fill 位管拿 fgColor 填多边形，出处第 863-987 行，shadow 位管拿 palette 的 light 与 dark 画明暗边线，出处第 999 行起，取色集中在第 846-856 行。

Outline 因此是只描边不填充的空心段，段内露出控件背景。QSS 的 color 改的是 foregroundRole，只影响填充，对 Outline 的可见度帮不上忙，深背景上想看清轮廓得动 palette 的 light 与 dark。您配深色工业风的仪表盘，Filled 或 Flat 配亮色 color 才走得通，示例第一区三只并排的 LCD 就是这么配的，出处 segment_style_demo.cpp 第 73-75 行。

默认值有个文档与实现不一致的地方。无参构造的文档说段样式设成 Outline，出处第 288 行，可无参构造实际委托 QLCDNumber(5, parent)，出处第 295-298 行，init() 里设的是 Filled，出处第 329 行。您不带参数 new 出来的 LCD 是 Filled 的，文档那句当不了 6.9.1 的依据。

### paintEvent 里没有 QStyle，段是从多边形画起的

咱们从 paintEvent 顺着往下走。起手画边框、开抗锯齿，shadow 位为真时把画笔平移半个像素，一像素宽的描边线才落在像素中心，出处第 661-674 行。往下 drawString 算格子，格距公式里装着 smallDecimalPoint 的全部布局影响，digitSpace 在 smallPoint 时取 2 否则取 1，每格步进是 segLen*(5+digitSpace)/5，出处第 745-750 行。开了 smallDecimalPoint，整排格距加宽，每格步进从 segLen*6/5 放宽到 segLen*7/5，段长上限跟着变小，单个数字并不挪位。属性文档也只说数字之间的空隙变宽，出处第 636-637 行。

小数点自己是段号 7，smallPoint 时画在两格之间的下方，否则画在本格底部中央，出处第 947-950 行。冒号是段 8 与 9 的上下两点。全部字形排在 getSegments 的表里，三十项，数字之外还有 A 到 F、h、H、L、o、P、r、u、U、Y、度数符号和空格，非法字符落到空表，画出来是空格，出处第 197-281 行。您想让 LCD 显示 “HELLO” 没问题，H、E、L、O 都在表里，想显示 “W” 就只剩一排空格。

drawDigit 收新旧两个字符，旧字符的段标成擦除、新字符的段标成绘制、重合的标成不动，只处理有变化的段，出处第 782-824 行。这套增量更新是省重绘年代的思路。可 paintEvent 调 drawString 时把 newString 显式传了 false，出处第 670-673 行，旧字符一律按空格算，差分逻辑空转，每次全量重画。笔者把 qlcdnumber.cpp 里 drawString 的调用者数了一遍，newString 为真的路径当前没有任何人走，差分表留在源码里没有调用者。

sizeHint 宽按每格 9 像素乘位数再加 10，smallDecimalPoint 关着时位数还要加一给点号，高固定 23，出处第 1164-1167 行。每格 9 像素是粗估，您要精确排版别指望它，自己 setMinimumSize。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QLCDNumber 在 QtWidgets，自绘话题涉及的 QPainter 在 QtGui，链接 Qt6::Widgets 即可。

[Qt 文档 · QLCDNumber](https://doc.qt.io/qt-6/qlcdnumber.html) -- 液晶数字显示控件，digitCount、mode、segmentStyle、smallDecimalPoint 属性说明

[Qt 文档 · QFrame](https://doc.qt.io/qt-6/qframe.html) -- QLCDNumber 的父类，frameShape 与 frameShadow 影响边框外观

[Qt 文档 · QPalette](https://doc.qt.io/qt-6/qpalette.html) -- 调色板，light 与 dark 角色决定 Outline 样式的描边色

[Qt 文档 · QPainter](https://doc.qt.io/qt-6/qpainter.html) -- 绘图引擎，drawPolygon 画段与 translate 半像素平移

[Qt 文档 · QBitArray](https://doc.qt.io/qt-6/qbitarray.html) -- 位图容器，smallDecimalPoint 模式下点号的存储

---

数码管到这就收住，显示家族的下一程换日期方向，等咱们跟 QCalendarWidget 把整月日历翻起来，入口在 [3.37 QCalendarWidget 进阶](37-qcalendarwidget)。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/36-qlcdnumber-advanced/，可执行文件 36-qlcdnumber-advanced）。第一区三种风格并排，同一数值喂三只 LCD。三只依次设成 Outline、Filled、Flat，出处 segment_style_demo.cpp 第 63、73-75、85-87 行。第二区管溢出，digitCount 与显示值都做成旋钮，默认 4 位配 12.34，出处第 127、137 行，checkOverflow 里设好位数再 display，出处第 251-252 行。第三区切进制，按进制换 digitCount，十进制 5 位、十六进制 4 位、八进制 6 位、二进制 16 位，出处第 287-308 行，设好 digitCount 再 setMode 再 display 的次序在第 311-313 行，下方标签实时报 value()，出处第 316-320 行。

实验补两步，都在第二区。您第一步把值敲成 12.00、digitCount 留 4：提示标签说需要五个槽位，屏幕却显示 12。标签用 QString::number(value, 'f', 2) 按两位小数算长度，出处 segment_style_demo.cpp 第 255-256 行，真实路径是 %g 把 12.00 压成 “12”，标签在 .00 结尾的值上会误报。接着敲 -99.9、digitCount 仍留 4，这一回真溢出，屏幕停在旧内容 12 上，提示标签报文本 -99.90 需要 6 个槽位，数字比真实需求多算一位，但溢出与画面停旧内容这次报对了，巧在 %g 的科学计数法支线，四舍五入出的 -100 被支线送进科学计数法，落不到屏幕上。第二步把值敲成 99999、digitCount 留 2，触发真溢出，画面停在旧内容上，overflow 信号发了、屏幕没换，出处 qlcdnumber.cpp 第 508-511 行。

完成标准照旧。溢出时画面停在什么上、value() 报什么，您说得出来。display(12.34) 配 digitCount(4)，屏幕出什么、-99.9 出什么，您不跑程序就能推。setMode 之后 value() 变不变，intValue() 与屏幕在 255.99 上差在哪，您指得出两处行号。三种 SegmentStyle 各对应 fill 与 shadow 的哪种组合，您答得上来。
