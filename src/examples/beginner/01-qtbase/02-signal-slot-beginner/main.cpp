/*
 * 02-signal-slot-beginner 示例
 *
 * 演示 Qt 信号与槽的基础用法：
 * 1. 新式 connect 语法（函数指针）
 * 2. Lambda 表达式作为槽
 * 3. 信号槽的同步与异步调用
 * 4. 信号的参数传递
 * 5. 连接的管理与断开
 */

#include <QCoreApplication> // 应用程序核心类
#include <QTimer>           // 定时器类
#include <QDebug>           // 调试输出
#include <QThread>          // 线程类
#include <QMetaObject>      // 元对象类

#include "counter.h"
#include "slotreceiver.h"
#include "worker.h"
#include "lambdademo.h"

int main(int argc, char* argv[]) {
    QCoreApplication app(argc, argv); // 核心应用对象（非GUI）

    qDebug() << "========== Qt 信号槽基础示例 ==========";
    qDebug() << "Qt 版本:" << QT_VERSION_STR;
    qDebug() << "当前线程:" << QThread::currentThread();
    qDebug() << "";

    // ========== 示例 1: 基础信号槽连接 ==========
    qDebug() << "--- 示例 1: 基础信号槽连接 ---";

    Counter counter;
    SlotReceiver receiver;

    // 新式 connect 语法：使用函数指针
    // 连接 counter 的 valueChanged 信号到 receiver 的槽
    QObject::connect(&counter, &Counter::valueChanged, &receiver, &SlotReceiver::onValueChanged);

    // 触发信号
    counter.increment(); // 输出: 值改变为: 1
    counter.increment(); // 输出: 值改变为: 2
    counter.reset();     // 输出: 值改变为: 0

    qDebug() << "";

    // ========== 示例 2: Lambda 表达式作为槽 ==========
    qDebug() << "--- 示例 2: Lambda 表达式作为槽 ---";

    Counter counter2;
    int lambdaCallCount = 0; // Lambda 可以捕获局部变量

    // Lambda 直接捕获变量引用
    QObject::connect(&counter2, &Counter::valueChanged, [&](int newValue) {
        lambdaCallCount++;
        qDebug() << "[Lambda] 捕获到值变化:" << newValue << "  (Lambda 调用次数:" << lambdaCallCount
                 << ")";
    });

    counter2.increment();
    counter2.increment();

    qDebug() << "";

    // ========== 示例 3: 一个信号连接多个槽 ==========
    qDebug() << "--- 示例 3: 一个信号连接多个槽 ---";

    Counter counter3;
    SlotReceiver receiver1, receiver2;

    // 同一个信号连接到两个不同的槽
    QObject::connect(&counter3, &Counter::valueChanged, &receiver1, &SlotReceiver::onValueChanged);
    QObject::connect(&counter3, &Counter::valueChanged, &receiver2, &SlotReceiver::onValueChanged);
    QObject::connect(&counter3, &Counter::valueChanged,
                     [](int value) { qDebug() << "[额外 Lambda] 也收到通知:" << value; });

    qDebug() << "触发一次信号，三个槽都会被调用:";
    counter3.increment();

    qDebug() << "";

    // ========== 示例 4: 连接的管理与断开 ==========
    qDebug() << "--- 示例 4: 连接的管理与断开 ---";

    Counter counter4;
    SlotReceiver receiver4;

    // 保存连接对象以便后续断开
    QMetaObject::Connection conn = QObject::connect(&counter4, &Counter::valueChanged, &receiver4,
                                                    &SlotReceiver::onValueChanged);

    counter4.increment(); // 会触发槽
    qDebug() << "断开连接后再触发信号:";

    // 断开连接
    QObject::disconnect(conn);
    counter4.increment(); // 不会触发槽（已断开）

    qDebug() << "";

    // ========== 示例 5: 使用 QTimer 的信号槽 ==========
    qDebug() << "--- 示例 5: QTimer 定时器信号槽 ---";

    QTimer timer;
    timer.setInterval(500); // 500毫秒

    int tickCount = 0;
    bool timerDone = false;

    // 使用 QTimer::singleShot 来演示信号槽
    // 单次定时器：500ms 后触发一次
    QTimer::singleShot(500, [&]() {
        tickCount++;
        qDebug() << "[定时器] 单次触发 Tick" << tickCount;
        timerDone = true;
    });

    // 等待定时器完成
    while (!timerDone) {
        QCoreApplication::processEvents();
    }

    qDebug() << "";

    // ========== 示例 6: 跨线程信号槽（异步） ==========
    qDebug() << "--- 示例 6: 跨线程信号槽 ---";

    QThread workerThread;
    Worker* worker = new Worker;

    // 将 worker 对象移动到新线程
    worker->moveToThread(&workerThread);

    // started 在新线程里发射，worker 也住在新线程里，自动连接在这里就是直接调用
    QObject::connect(&workerThread, &QThread::started, worker, &Worker::doWork);

    // 不带 context 的三参数写法：连接类型固定为 DirectConnection，
    // Lambda 在发射信号的线程里直接执行（这里是工作线程）
    QObject::connect(worker, &Worker::workFinished, [](const QString& result) {
        qDebug() << "[发射线程] 直接执行，收到:" << result;
    });

    // 接收者 app 住在主线程：workFinished 在工作线程发射，这次调用排队送到主线程
    QObject::connect(worker, &Worker::workFinished, &app,
                     [](const QString& result) { qDebug() << "[主线程] 排队收到:" << result; });

    // workerThread 这个对象住在主线程，而主线程马上要卡在下面的 wait() 里收不到排队事件，
    // 所以指定 DirectConnection，让 quit() 在发射信号的工作线程里直接执行
    QObject::connect(worker, &Worker::workFinished, &workerThread, &QThread::quit,
                     Qt::DirectConnection);

    workerThread.start();
    workerThread.wait();

    // wait() 返回后主线程才腾出手来，处理排队到主线程的那条消息
    QCoreApplication::processEvents();

    qDebug() << "";

    // ========== 示例 7: Lambda 捕获类成员 ==========
    qDebug() << "--- 示例 7: Lambda 捕获类成员 ---";

    QTimer timer2;
    timer2.setInterval(300);

    LambdaDemo demo;
    demo.setupConnections(&timer2);

    // 使用 singleShot 来演示
    QTimer::singleShot(300, [&]() { qDebug() << "[Lambda] 定时器触发完成"; });

    QCoreApplication::processEvents();

    qDebug() << "";
    qDebug() << "========== 所有示例执行完毕 ==========";

    return 0; // QCoreApplication 不需要事件循环持续运行
}
