/// @file    main.cpp
/// @brief   终端里只算一次的加法：读两个数，打印和，程序结束。
///
/// 对应教程：GUI 教材第 0 章第 1 篇「一次性的 3 加 5」一节。
/// 输入、计算、输出各做一次就退出，想再算一道题只能重新运行。

#include "adder.h"

#include <iostream>

int main() {
    int a, b;
    std::cin >> a >> b;
    std::cout << add(a, b) << '\n';
}
