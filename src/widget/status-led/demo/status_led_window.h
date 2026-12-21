/**
 * @file status_led_window.h
 * @brief StatusLED 演示窗口
 * @copyright Copyright (c) 2026
 */
#pragma once

#include <QMainWindow>

class StatusLEDWindow : public QMainWindow {
  public:
    explicit StatusLEDWindow(QWidget* parent = nullptr);

  private:
    QWidget* makeStatesGroup();
    QWidget* makePlaygroundGroup();
    QWidget* makeSizesGroup();
};
