/// @file    live_add_window.h
/// @brief   边输入边算的加法窗口：输入一改就重算，没输入完的时候给提示。
///
/// 对应教程：GUI 教材第 0 章第 1 篇「什么时候重新算」一节。
/// 没有按钮，两个输入框的 textChanged 都连到重算。
/// 单独一个负号、空框这类没写完的内容读不成整数，标签上显示提示而不是把它们当成 0。

#pragma once

#include <QLabel>
#include <QLineEdit>
#include <QWidget>

/// @brief 返回两个整数的和。
/// @param[in] left  第一个加数。
/// @param[in] right 第二个加数。
int add(int left, int right);

/// @brief 输入一改就重算的加法窗口。
class LiveAddWindow : public QWidget {
    Q_OBJECT

  public:
    /// @brief 构造函数，摆好控件并把两个输入框的改动都连到重算。
    /// @param[in] parent 父控件指针，顶层窗口传 nullptr。
    explicit LiveAddWindow(QWidget* parent = nullptr);

  public slots:
    /// @brief 两个输入框里任何一个文字变了都会调用。
    void recalculate();

  private:
    QLineEdit* left_edit_ = nullptr;  ///< 第一个数的输入框
    QLineEdit* right_edit_ = nullptr; ///< 第二个数的输入框
    QLabel* result_label_ = nullptr;  ///< 显示结果或提示的标签
};
