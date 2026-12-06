#include <QApplication>
#include "mainwindow.h"

int main(int argc, char* argv[]) {
    QApplication app(argc, argv);

    app.setStyleSheet("QGroupBox {"
                      "  font-weight: bold;"
                      "  border: 1px solid #CCC;"
                      "  border-radius: 6px;"
                      "  margin-top: 8px;"
                      "  padding-top: 16px;"
                      "}"
                      "QGroupBox::title {"
                      "  subcontrol-origin: margin;"
                      "  left: 12px;"
                      "  padding: 0 4px;"
                      "}");

    MainWindow window;
    window.show();

    return app.exec();
}
