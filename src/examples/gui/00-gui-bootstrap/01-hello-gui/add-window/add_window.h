/// @file    add_window.h
/// @brief   一个只做加法的窗口：两个输入框、一个「计算」按钮、一个结果标签。
///
/// 对应教程：GUI 教材第 0 章第 1 篇「窗口里多了几样东西」「结果为什么会过期」两节。
/// 只有按下按钮才重新计算，所以改了输入以后、按按钮之前，标签上是过期的结果。

#pragma once

#include <QLabel>
#include <QLineEdit>
#include <QPushButton>
#include <QWidget>

/// @brief 返回两个整数的和。
/// @param[in] left  第一个加数。
/// @param[in] right 第二个加数。
int add(int left, int right);

/// @brief 两个整数相加的窗口，按下按钮才读取输入并更新结果。
class AddWindow : public QWidget {
    Q_OBJECT

  public:
    /// @brief 构造函数，摆好控件并连接按钮的点击信号。
    /// @param[in] parent 父控件指针，顶层窗口传 nullptr。
    explicit AddWindow(QWidget* parent = nullptr);

  public slots:
    /// @brief 读取两个输入框的文字，算出和写到标签上。
    /// @note 只有按钮被点击时才会调用，输入框改动本身不会触发它。
    void recalculate();

  private:
    QLineEdit* left_edit_ = nullptr;          ///< 第一个数的输入框
    QLineEdit* right_edit_ = nullptr;         ///< 第二个数的输入框
    QPushButton* calculate_button_ = nullptr; ///< 「计算」按钮
    QLabel* result_label_ = nullptr;          ///< 显示结果的标签
};
