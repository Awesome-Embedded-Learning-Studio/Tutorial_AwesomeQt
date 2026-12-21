---
title: "Qt Quick Controls：窗口骨架、点击链路和样式选择"
description: "ApplicationWindow 怎么把窗口拆成几个区域，按钮的一串信号按什么顺序来，TextField 的回车谁发谁不发，滑块拖动时 value 跟不跟手，样式定下来的顺序。行为对照 Qt 6.9.1 源码。"
classes:
  - ApplicationWindow
  - Button
  - CheckBox
  - ComboBox
  - TextField
  - Slider
  - Popup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Qt Quick Controls：窗口骨架、点击链路和样式选择

Qt Quick Controls 是 Qt 官方的成品控件库，Button、TextField、ComboBox、Slider 这些您声明一下就能用，视觉反馈和键盘交互控件自己带了。QtQuick 模块里的 Rectangle、MouseArea 管的是底层的积木，您拿它们拼按钮，按下和松开的处理就得自己写了。它和 QtWidgets 的分工是按界面技术走的：QWidget 的桌面程序用 QtWidgets，QML 的界面咱们用这一套。

创建一个带工具栏的窗口，您只要几行：

```qml
import QtQuick
import QtQuick.Controls

ApplicationWindow {
    width: 400
    height: 300
    visible: true

    header: ToolBar {
        Button {
            text: "保存"
            onClicked: console.log("saved")
        }
    }
}
```

## ApplicationWindow 把窗口拆成菜单栏、页眉、内容和页脚

您在 ApplicationWindow 里声明的 Item，会自动挂到它的 contentItem 下面，所以在窗口里直接放一个 `anchors.fill: parent` 的元素，填的是中间的内容区，您的菜单栏和页眉不在里面（`qquickapplicationwindow.cpp:503–506`）。窗口的内部有一棵固定的层级：菜单栏、页眉和页脚是窗口 contentItem 的兄弟节点，背景和中间的 control 也住在同样的这层里（`qquickapplicationwindow.cpp:751–763`）。

布局是 relayout() 一个函数摆平的：菜单栏放在 y=0 的位置，页眉挨在菜单栏的下面，页脚贴在了底部，中间的 control 整块吃到窗口的尺寸（`qquickapplicationwindow.cpp:146–155`）。背景没被您显式设过宽高的话，就铺满了整个窗口（`qquickapplicationwindow.cpp:157–162`）。页眉的高度一变，relayout 就跟着跑了，中间的区域是靠边距让出来的，您的页眉和页脚叠不上去。

所以您要改中间区域离页眉的距离，改 control 的 padding 就够了，不要拿 anchors 去挪您的页眉。背景想只铺内容区的话，给它显式的宽高，就保留了您设的值。

## 点一下按钮，信号按 pressed、released、clicked 的顺序来

您连了 Button 的三个信号做日志，点一下就会看到 pressed 的信号在前，released 的输出在中间跟上来，clicked 收了尾。按下的一瞬 handlePress 发出 pressed（`qquickabstractbutton.cpp:143`），松开的时候 handleRelease 的顺序是，pressed 的状态清掉了，released 的信号才发，条件满足了才触发 clicked（`qquickabstractbutton.cpp:167–194`）。

条件里藏着一件值得您留意的事：松开的位置得落回按钮的身上，`keepPressed` 打开的时候除外，`checked` 的状态才翻转，clicked 的信号才发（`qquickabstractbutton.cpp:183–189`）。您按住之后把指针拖出了按钮再松开，`wasPressed` 就不成立了，走到的是 canceled 的分支，released 和 clicked 都发不出来了（`qquickabstractbutton.cpp:190–192`）。

“拖出去就不算数”的语义是默认就有的，您不用自己写判断。日志系统里您连上 canceled，用户没按成的操作您也能看见了。

## 长按出了 pressAndHold，clicked 就不来了

您按住按钮不放，过了鼠标长按的间隔，`pressAndHold` 就发出来了，这时您再松开，clicked 是不来的。长按的定时器是在 handlePress 里启动的（`qquickabstractbutton.cpp:145–149`），间隔取自系统的 mousePressAndHoldInterval（`qquickabstractbutton.cpp:261–268`）。定时器到了之后，`wasHeld` 被置成了 true，`pressAndHold` 就发出了（`qquickabstractbutton.cpp:1242–1245`），后面 handleRelease 里 `!wasHeld` 的两个条件就都过不去了（`qquickabstractbutton.cpp:186–189`）。

所以长按菜单和单击动作别压在同一个 clicked 上，长按的逻辑您接 `pressAndHold`，单击的接 clicked，两个就互不干扰了。想让长按不影响 clicked 的话，`autoRepeat` 的文档里另有开关，这个咱们不展开。

## TextField 的回车：两个信号谁发谁不发

您在 TextField 里按了回车，期望的是 `accepted` 帮您触发提交，它有时候偏偏没了动静。回车的处理在 processKeyEvent 里，咱们看它对 Enter 和 Return 的分叉（`qquicktextinput.cpp:4573–4591`），输入要过了 validator 或者 fixup 能把它修正，所以两个信号才出来。顺序是 editingFinished 的信号在前面，accepted 的跟着在后面。输入不合规的时候，两个信号一个都发不出来了，事件标成了 ignore 往上送。

editingFinished 还有另一条路：焦点走掉的时候，输入是合规的它也会发（`qquicktextinput.cpp:2810–2820`）。所以提交逻辑只接 editingFinished 的话，用户点了别处也会触发一次，这多半不是您想要的行为。

写法上您把提交接在 accepted 上，validator 配好了，不合规的输入按回车自然就提交不出去。editingFinished 留给的是“离开输入框就保存草稿”的场景，这样就稳了。

## CheckBox 的三态是轮换出来的

您给了 CheckBox `tristate: true`，您每点一下，状态就会在未选中、部分选中、选中三个里轮了一圈。轮换的就是 `(checkState + 1) % 3` 这一句（`qquickcheckbox.cpp:203–212`）。不开 tristate 的话，走的是基类的翻转发，checked 的值在真假之间换。

全选框是三态的常客：子项全勾了它是选中，全不勾了它是未选中，勾了一半它是部分选中。部分选中态您不想让用户点出来的话，`nextCheckState` 回调就能把它接住了，您在回调里返回想要的那个状态，默认的轮换就不跑了（`qquickcheckbox.cpp:206–208`）。

## 拖滑块时 value 跟不跟手，live 和 snapMode 说了算

您给 Slider 的 onValueChanged 连了个重活，界面拖一下它响了几十次，起作用的其实是 live。live 的默认值是 true，拖动的每一步，handleMove 都会把位置换算成了 value 设回去（`qquickslider.cpp:162–176`）。snapMode 设了 SnapAlways 的时候，位置在设值以前就吸附到了步进上。

您把 live 设成了 false，拖动的全程就只动 position 和手柄了，value 要等您松开才结算，松开时 handleRelease 统一算的这一回（`qquickslider.cpp:178–202`）。重回调您挂在 value 上，再把 live 关掉了，拖动的过程中界面照样跟手，计算只跑了最后一次。

还有一点您要留意，`moved` 信号只报位置的变化，不管 value 的，做纯视觉反馈您连它，重计算走的是 value。

## Popup 点外面关不关，closePolicy 组合着配

您写了 Popup 在窗口里，点了旁边它自己就关了，或者您想让它关它偏不关，管的都是 closePolicy。默认的值是 `Popup.CloseOnEscape | Popup.CloseOnPressOutside`（`qquickpopup.cpp:490`），Esc 和外部的点击都能收掉它。点外部按的是 press 还是 release，策略里有对应的四个值，您按需组合（`qquickpopup.cpp:2561–2572`）。

策略的组合是按位判断的，弹层收到外面的按压事件时，tryClose 拿着 press 类的两个标志去比对（`qquickpopup.cpp:596`）。您在做确认框之类不许误触关掉的弹层，closePolicy 就只留 `CloseOnEscape` 了，或者您干脆设成 `Popup.NoAutoClose`，就稳了。

在 ApplicationWindow 里声明的 Popup 会自动挂到窗口上，归的是 Overlay 管（`qquickapplicationwindow.cpp:261–266`），您不用自己去调 `popup.parent`。

## 样式定下来的顺序和默认的 Basic

您想给界面换个风格，改哪个地方才生效，取决于样式解析的次序。排最前的是 `QQuickStyle::setStyle()`，命令行的 `-style` 参数跟在它的后面，`QT_QUICK_CONTROLS_STYLE` 环境变量的位置再往后（`qquickstyle.cpp:128–132`），配置文件兜了底。都空着的话，落到的就是 Basic（`qquickstyle.cpp:256–257`）。`setStyle()` 您要写在 QML 加载以前，类型注册完了样式就换不动了。

还有一个容易让您愣住的地方：Windows 和 macOS 的原生样式里，部分控件是不许您改模板的。控件带了不可定制的标志，您给它换了 background，运行时会收到一条警告的，提示您换到非原生样式再改（`qquickcontrol.cpp:626–632`），Windows 样式的控件文件里这类标志随处可见。您的界面要深度定制的话，`QQuickStyle::setStyle("Fusion")` 或者您显式设 Basic，就绕开了这个限制。

## 另见

- [速查：Qt Quick Controls](/cheatsheet/06-qml/03-qtquick-controls)，常用控件的声明写法速查卡。
- [教程：用 Qt Quick Controls 摆放表单，比较两种界面的布局方式](/gui/23-qml-from-widgets/03-quick-controls-form-layout)，GridLayout 加控件摆表单的完整走法。
- [教程：单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项](/gui/06-choosing-controls/04-radiobutton-versus-combobox)，选项的多寡和空间怎么权衡。
- [教程：为字体选择提供可读的样张：QFontComboBox 和 QLabel](/gui/06-choosing-controls/11-fontcombobox-samples)，ComboBox 的变体怎么用在真实的需求上。
- [教程：用 QML 重新描述字号预览窗，辨认对象、属性和作用域](/gui/23-qml-from-widgets/01-qml-redescribe-font-preview)，从 QWidget 迁到 QML 的思路。
- [文档：Qt Quick Controls（Qt 6）](https://doc.qt.io/qt-6/qtquickcontrols-index.html)，[ApplicationWindow](https://doc.qt.io/qt-6/qml-qtquick-controls-applicationwindow.html)，[Button](https://doc.qt.io/qt-6/qml-qtquick-controls-button.html)，[TextField](https://doc.qt.io/qt-6/qml-qtquick-controls-textfield.html)，[CheckBox](https://doc.qt.io/qt-6/qml-qtquick-controls-checkbox.html)，[Slider](https://doc.qt.io/qt-6/qml-qtquick-controls-slider.html)，[Popup](https://doc.qt.io/qt-6/qml-qtquick-controls-popup.html)，[QQuickStyle](https://doc.qt.io/qt-6/qquickstyle.html)。
