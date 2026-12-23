/// @file    main.cpp
/// @brief   程序入口：创建 LiveAddWindow 并进入事件循环。

#include "live_add_window.h"

#include <QApplication>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    LiveAddWindow window;
    window.show();
    return app.exec();
}
