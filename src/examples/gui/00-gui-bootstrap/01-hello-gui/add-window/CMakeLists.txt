# 按下按钮才重算的加法窗口，需要 Widgets 模块

cmake_minimum_required(VERSION 3.26)                    # Qt6 要求的最低 CMake 版本
project(add-window LANGUAGES CXX)                       # 项目名与目录名一致

set(CMAKE_CXX_STANDARD 17)                              # 统一 C++17
set(CMAKE_CXX_STANDARD_REQUIRED ON)                     # 强制要求，不回退
set(CMAKE_CXX_EXTENSIONS OFF)                           # 关闭编译器私有扩展

set(CMAKE_AUTOMOC ON)                                   # 自动运行 MOC，处理 Q_OBJECT
set(CMAKE_AUTORCC ON)                                   # 自动处理 .qrc 资源文件
set(CMAKE_AUTOUIC ON)                                   # 自动处理 .ui 文件

find_package(Qt6 REQUIRED COMPONENTS Widgets)          # 只引入本示例用到的模块

qt_add_executable(${PROJECT_NAME}                      # 生成可执行文件
    add_window.h                                        # 窗口类声明（MOC 扫描用）
    add_window.cpp                                      # 窗口类实现
    main.cpp                                            # 程序入口
)

target_link_libraries(${PROJECT_NAME}                   # 链接 Widgets，Gui 和 Core 随之带入
    PRIVATE Qt6::Widgets
)

if(MSVC)                                                # 按编译器选择警告选项
    target_compile_options(${PROJECT_NAME} PRIVATE /W4)
else()                                                  # GCC 和 Clang 打开常用警告
    target_compile_options(${PROJECT_NAME} PRIVATE -Wall -Wextra -Wpedantic)
endif()
