# 终端里只算一次的加法，不需要 Qt

cmake_minimum_required(VERSION 3.26)                    # 与其他示例保持一致的最低 CMake 版本
project(add-once LANGUAGES CXX)                         # 项目名与目录名一致

set(CMAKE_CXX_STANDARD 17)                              # 统一 C++17
set(CMAKE_CXX_STANDARD_REQUIRED ON)                     # 强制要求，不回退
set(CMAKE_CXX_EXTENSIONS OFF)                           # 关闭编译器私有扩展

add_executable(${PROJECT_NAME}                          # 生成可执行文件
    adder.h                                             # 加法函数的声明
    adder.cpp                                           # 加法函数的实现
    main.cpp                                            # 程序入口
)

if(MSVC)                                                # 按编译器选择警告选项
    target_compile_options(${PROJECT_NAME} PRIVATE /W4)
else()                                                  # GCC 和 Clang 打开常用警告
    target_compile_options(${PROJECT_NAME} PRIVATE -Wall -Wextra -Wpedantic)
endif()
