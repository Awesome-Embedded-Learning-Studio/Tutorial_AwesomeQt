/**
 * @file status_led_window.cpp
 * @brief StatusLED 演示窗口：四种状态并排、一个可以切的灯、三种尺寸
 * @copyright Copyright (c) 2026
 */

#include "status_led_window.h"

#include <QComboBox>
#include <QGridLayout>
#include <QGroupBox>
#include <QHBoxLayout>
#include <QLabel>
#include <QPushButton>
#include <QVBoxLayout>

#include "status_led.h"

using AwesomeQt::StatusLED;
using Status = StatusLED::Status;
using BlinkMode = StatusLED::BlinkMode;

namespace {

QString statusName(Status status) {
    switch (status) {
    case Status::Normal:
        return "正常";
    case Status::Warning:
        return "警告";
    case Status::Error:
        return "错误";
    case Status::Offline:
        return "离线";
    }
    return {};
}

} // namespace

StatusLEDWindow::StatusLEDWindow(QWidget* parent) : QMainWindow(parent) {
    auto* central = new QWidget(this);
    auto* layout = new QVBoxLayout(central);
    layout->addWidget(makeStatesGroup());
    layout->addWidget(makePlaygroundGroup());
    layout->addWidget(makeSizesGroup());
    setCentralWidget(central);
    setWindowTitle("StatusLED");
    resize(420, 320);
}

QWidget* StatusLEDWindow::makeStatesGroup() {
    auto* group = new QGroupBox("四种状态");
    auto* grid = new QGridLayout(group);

    const Status states[] = {Status::Normal, Status::Warning, Status::Error, Status::Offline};
    for (int i = 0; i < 4; ++i) {
        auto* led = new StatusLED(states[i], group);
        led->setDiameter(32);
        auto* label = new QLabel(statusName(states[i]), group);
        label->setAlignment(Qt::AlignCenter);
        grid->addWidget(led, 0, i, Qt::AlignCenter);
        grid->addWidget(label, 1, i);
    }
    return group;
}

QWidget* StatusLEDWindow::makePlaygroundGroup() {
    auto* group = new QGroupBox("切给它看");
    auto* layout = new QGridLayout(group);

    auto* led = new StatusLED(Status::Normal, group);
    led->setDiameter(48);
    auto* stateLabel = new QLabel(statusName(led->status()), group);
    stateLabel->setAlignment(Qt::AlignCenter);

    auto* nextButton = new QPushButton("下一个状态", group);
    connect(nextButton, &QPushButton::clicked, led, [led] {
        const auto next = static_cast<Status>((static_cast<int>(led->status()) + 1) % 4);
        led->setStatus(next);
    });

    auto* modeBox = new QComboBox(group);
    modeBox->addItem("不闪");
    modeBox->addItem("明灭");
    modeBox->addItem("呼吸");
    connect(modeBox, &QComboBox::currentIndexChanged, led,
            [led](int index) { led->setBlinkMode(static_cast<BlinkMode>(index)); });

    connect(led, &StatusLED::statusChanged, stateLabel,
            [stateLabel](Status status) { stateLabel->setText(statusName(status)); });

    layout->addWidget(led, 0, 0, 2, 1, Qt::AlignCenter);
    layout->addWidget(stateLabel, 0, 1);
    layout->addWidget(nextButton, 1, 1);
    layout->addWidget(modeBox, 0, 2, 2, 1, Qt::AlignTop);
    return group;
}

QWidget* StatusLEDWindow::makeSizesGroup() {
    auto* group = new QGroupBox("三种尺寸");
    auto* layout = new QHBoxLayout(group);

    for (const int diameter : {16, 24, 48}) {
        auto* led = new StatusLED(Status::Normal, group);
        led->setDiameter(diameter);
        auto* label = new QLabel(QString("%1 像素").arg(diameter), group);
        label->setAlignment(Qt::AlignCenter);

        auto* column = new QVBoxLayout;
        column->addWidget(led, 0, Qt::AlignCenter);
        column->addWidget(label);
        layout->addLayout(column);
    }
    return group;
}
