---
title: "同一次筛选的三种反馈：立即替换、淡入和位置过渡"
description: "咱们给 motion-demo 的筛选框和结果列表各做一个版本，立即替换、淡入和位置过渡各跑一遍，拿帧值和计时比较三种反馈各自适合的场景。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 同一次筛选的三种反馈：立即替换、淡入和位置过渡

筛选框每吞进了一个字符，结果列表都要回答同一个问题，新的一批结果，用什么方式送到用户眼前。咱们在这一篇里给 `motion-demo` 工程做了三个版本，这个工程是上一篇交代的试验台，咱们的窗口类 `MotionWindow` 里的 `filter_edit_` 与 `list_` 正好当筛选用。三个版本分别用的是立即替换、淡入和位置过渡，每一版的帧值和耗时咱们都打印了出来，您读完能自己判断，手里的那一次筛选该配哪种反馈。人眼对反馈的忍耐是有刻度的，NN/g 的 Jakob Nielsen 把响应时间归成了三档，0.1 秒之内用户就觉得系统是在即时回应的，1 秒之内思路还是连贯的，超过 10 秒注意力就散了（NN/g 的 Response Time Limits 一文），这把尺子咱们会在三版比较里反复用到。

## 立即替换是最短的一条路

立即替换的版本里，咱们拿到关键词就清空列表、填入新结果，中间咱们不加任何过场：

```cpp
void MotionWindow::applyImmediate()
{
    QElapsedTimer clock;
    clock.start();
    const QString needle = filter_edit_->text();
    list_->clear();
    int kept = 0;
    const QStringList entries = default_entries();
    for (const QString& entry : entries) {
        if (entry.contains(needle, Qt::CaseInsensitive)) {
            list_->addItem(entry);
            ++kept;
        }
    }
    QApplication::processEvents();
    std::printf("[immediate] keyword=%s, kept=%d, cost=%lld us, list height=%d\n",
                needle.toLocal8Bit().constData(), kept, clock.elapsed() * 1000,
                list_->height());
}
```

咱们在 Qt 6.12.0（Linux，offscreen）上跑了它，八条数据筛一遍的耗时是这样的：

```text
[immediate] keyword=, kept=8, cost=0 us, list height=30
```

列表的高度是窗口给的环境值，随您窗口的大小变，这一行您只当环境记录来读。重建整份列表的耗时不足一毫秒，远在 0.1 秒的即时档里。结果换得这么快的时候，任何过场动画都是给用户添的等待，眼睛等的是内容，动画却把内容挡在了后面。数据量小、筛选在本地完成的场景，咱们建议的就是这个版本，干脆得一点过场都没有了。

## 淡入把注意力留在列表上

淡入的版本里，咱们给列表挂了一个 `QGraphicsOpacityEffect`，旧的结果淡了出去，新的结果填好了再淡回来：

```cpp
auto* effect = new QGraphicsOpacityEffect(list_);
list_->setGraphicsEffect(effect);
QPropertyAnimation fade(effect, "opacity", this);
fade.setDuration(240);
fade.setStartValue(1.0);
fade.setEndValue(0.0);
```

两段动画的帧值，咱们各挑了几帧贴在下面（同样的 offscreen 环境，帧值随机器而异）：

```text
[fade] frame opacity=0.87
[fade] frame opacity=0.60
[fade] frame opacity=0.33
[fade] frame opacity=0.00
[fade-in] frame opacity=0.20
[fade-in] frame opacity=0.53
[fade-in] frame opacity=0.87
[fade-in] frame opacity=1.00
```

淡入说的是这样一句话，位置没变的话，内容换了，眼睛不用挪地方，原地等的就是新的一批。它适合的场景，是列表的位置和大小都不变、只有内容在换的时候。淡入还有一层咱们得说在前头，WCAG 2.3.3 管不到它的头上。准则里说的运动动画，在 W3C 的定义里明确排除了单纯透明度的变化，淡出的 opacity 插值就不在条款的射程之内了。不过淡入照样是把更新包了一层过场，前庭觉敏感的用户盯着一片渐隐的列表未必舒服，咱们自己的取舍是给这类过场也留一个开关，关动画的旋钮怎么查怎么关，咱们在[大字号与关动画的那一篇](/gui/07-input-and-accessibility/12-large-fonts-no-animation-cues)里核过了，这个取舍是咱们照着它的精神自己立的，不是条款的要求。

## 位置过渡替用户记着方向

位置过渡的版本里，咱们把新的一批结果填好了，整个列表从右侧十八像素的地方滑回了原位：

```cpp
const QPoint home = list_->pos();
list_->move(home.x() + 18, home.y());
QPropertyAnimation slide(list_, "pos", this);
slide.setDuration(240);
slide.setStartValue(QPoint(home.x() + 18, home.y()));
slide.setEndValue(home);
```

咱们量得的滑动帧值是匀速回来的，量它的环境还是 Qt 6.12.0 加 offscreen：

```text
[slide] frame pos=(17,0)
[slide] frame pos=(12,0)
[slide] frame pos=(6,0)
[slide] slide settled at (0,0), kept=8
```

位置过渡说的是另一句话，在咱们眼里，东西动了，它是有来处的。这一类位置上的过渡，才是 WCAG 2.3.3 说的运动动画，条款要求交互触发的这类动画能够被用户关闭（W3C 的 Understanding 页），关动画的旋钮还是上面那一对。结果列表换了内容、还换了排序的时候，位置的变化本身就带着信息，用户顺着滑动的方向能感觉到新的一批是从哪里来的。它是最重的一种反馈，只该用在位置真的变了的时候，位置没变还硬要滑一段的话，用户就会疑心自己漏看了什么。

## 反馈还要配得上筛选的节奏

反馈的方式跟筛选本身的节奏也有关系。咱们在连续输入的场景里做过设想，用户每敲下了一个字符，咱们就放一段淡入的话，屏幕就会闪个不停了，动画的次数比内容更新的次数还多，眼睛反而被晃着了。遇到这样的场景，咱们会把更新本身合并起来，输入停顿了才筛一次，反馈只发生在真正更新的那一刻，次数降了下来之后，每一种反馈在咱们手里才摆得稳。反馈的方式咱们还建议按代价分层，首屏的结果用立即替换顶上，慢了一拍的补充结果再配淡入。这样安排的话，快的信息不等动画，慢的信息也不裸奔，两种节奏在同一个列表里是各安其位的。这些想法咱们都只当设计候选来对待，动效做完了，咱们拿帧值和计时核对一遍，核对不过的想法就退回去。

## 三版怎么选

咱们把三版的帧值并排放完，选择的标准也就现出来了。反馈的成本要跟变化的幅度相称，内容换了选淡入，位置也动了选过渡，什么都快的本地筛选就别加过场。而所有动效都要过同一道关，它得是可以被用户关掉的，拿帧值核对时您顺手把动画关了再跑一遍，剩下的那个版本，才是所有用户都能用的版本。下次筛选做得慢、慢得说不清的时候，怎么把操作响应慢和过渡动画长分开，咱们过一篇，在[用户连续输入的那一篇](/gui/14-design-system-and-motion/12-slow-response-or-long-transition)里接着量。

## 参考与延伸

- [Response Time Limits · Nielsen Norman Group](https://www.nngroup.com/articles/response-times-3-important-limits/)：Jakob Nielsen 的 0.1 秒、1 秒、10 秒三档，本篇比较反馈时用的尺子。
- [WCAG 2.2 · 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)：交互触发的运动动画应当可以被关闭，本篇把它用在了位置过渡上。
