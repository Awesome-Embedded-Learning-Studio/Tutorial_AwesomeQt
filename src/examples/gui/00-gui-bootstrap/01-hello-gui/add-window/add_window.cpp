/// @file    add_window.cpp
/// @brief   实现 AddWindow：摆控件、连按钮、按下才重算。

#include "add_window.h"

#include <QHBoxLayout>
#include <QVBoxLayout>

int add(int left, int right)
{
    return left + right;
}

AddWindow::AddWindow(QWidget* parent) : QWidget(parent)
{
    setWindowTitle(QStringLiteral("加法"));

    left_edit_ = new QLineEdit(this);
    right_edit_ = new QLineEdit(this);
    calculate_button_ = new QPushButton(QStringLiteral("计算"), this);
    result_label_ = new QLabel(this);

    left_edit_->setPlaceholderText(QStringLiteral("第一个整数"));
    right_edit_->setPlaceholderText(QStringLiteral("第二个整数"));

    // 两个输入框横着排，按钮和结果竖着排在下面
    auto* input_row = new QHBoxLayout;
    input_row->addWidget(left_edit_);
    input_row->addWidget(right_edit_);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->addLayout(input_row);
    main_layout->addWidget(calculate_button_, 0, Qt::AlignLeft);
    main_layout->addWidget(result_label_);

    // 只有按钮的点击会触发重算，输入框的 textChanged 故意不连
    connect(calculate_button_, &QPushButton::clicked, this, &AddWindow::recalculate);

    // 刚打开时两个框里是 3 和 5，走一遍同样的重算，标签上就是 8
    left_edit_->setText(QStringLiteral("3"));
    right_edit_->setText(QStringLiteral("5"));
    recalculate();
}

void AddWindow::recalculate()
{
    bool left_ok = false;
    bool right_ok = false;
    const int left = left_edit_->text().toInt(&left_ok);
    const int right = right_edit_->text().toInt(&right_ok);

    // 读不成整数就不算，标签上给提示，不把空框或半个负号当成 0
    if (!left_ok || !right_ok) {
        result_label_->setText(QStringLiteral("请输入两个整数"));
        return;
    }
    result_label_->setText(QString::number(add(left, right)));
}
