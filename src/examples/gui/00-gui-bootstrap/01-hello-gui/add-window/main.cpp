/// @file    main.cpp
/// @brief   程序入口：创建 AddWindow 并进入事件循环。

#include "add_window.h"

#include <QApplication>

int main(int argc, char* argv[]) {
    QApplication app(argc, argv);
    AddWindow window;
    window.show();
    return app.exec();
}
