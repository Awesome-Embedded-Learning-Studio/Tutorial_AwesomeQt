/// @file    live_add_window.cpp
/// @brief   实现 LiveAddWindow：输入一改就重算，没输入完就给提示。

#include "live_add_window.h"

#include <QHBoxLayout>
#include <QVBoxLayout>

int add(int left, int right) {
    return left + right;
}

LiveAddWindow::LiveAddWindow(QWidget* parent) : QWidget(parent) {
    setWindowTitle(QStringLiteral("加法（边输入边算）"));

    left_edit_ = new QLineEdit(this);
    right_edit_ = new QLineEdit(this);
    result_label_ = new QLabel(this);

    left_edit_->setPlaceholderText(QStringLiteral("第一个整数"));
    right_edit_->setPlaceholderText(QStringLiteral("第二个整数"));

    // 两个输入框横着排，结果竖着排在下面
    auto* input_row = new QHBoxLayout;
    input_row->addWidget(left_edit_);
    input_row->addWidget(right_edit_);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->addLayout(input_row);
    main_layout->addWidget(result_label_);

    // 任一个输入框的文字一变就重算，所以这里不需要按钮
    connect(left_edit_, &QLineEdit::textChanged, this, &LiveAddWindow::recalculate);
    connect(right_edit_, &QLineEdit::textChanged, this, &LiveAddWindow::recalculate);

    // setText 本身就会触发 textChanged，标签不用再手动重算一次就是 8
    left_edit_->setText(QStringLiteral("3"));
    right_edit_->setText(QStringLiteral("5"));
}

void LiveAddWindow::recalculate() {
    bool left_ok = false;
    bool right_ok = false;
    const int left = left_edit_->text().toInt(&left_ok);
    const int right = right_edit_->text().toInt(&right_ok);

    // 空框、单独一个负号、字母都读不成整数，这是还没输入完，不是算错
    if (!left_ok || !right_ok) {
        result_label_->setText(QStringLiteral("还没输入完"));
        return;
    }
    result_label_->setText(QString::number(add(left, right)));
}
