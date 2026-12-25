/**
 * @file status_led.h
 * @brief 状态指示灯 StatusLED：四种状态各配一种颜色，切换时颜色平滑过渡，可以明灭或呼吸。
 * @copyright Copyright (c) 2026
 */
#pragma once

#include <QColor>
#include <QWidget>

class QPropertyAnimation;
class QTimer;
class QVariantAnimation;

namespace AwesomeQt {

/**
 * @brief 状态指示灯，服务器面板上那种绿、黄、红的小圆点。
 *
 * 状态在 Normal、Warning、Error、Offline 里四选一，每种各配一种颜色。切换的时候颜色
 * 不是突变的，300 毫秒内从当前显示的颜色过渡到新的颜色。blinkMode 让它自己动起来：
 * Blink 按节拍明灭，Breathe 像呼吸一样慢慢变亮再变暗。
 */
class StatusLED : public QWidget {
    Q_OBJECT
    Q_PROPERTY(Status status READ status WRITE setStatus NOTIFY statusChanged)
    Q_PROPERTY(BlinkMode blinkMode READ blinkMode WRITE setBlinkMode NOTIFY blinkModeChanged)
    Q_PROPERTY(int diameter READ diameter WRITE setDiameter NOTIFY diameterChanged)
    Q_PROPERTY(QColor color READ color WRITE setColor NOTIFY colorChanged)

  public:
    enum class Status { Normal, Warning, Error, Offline };
    Q_ENUM(Status)

    enum class BlinkMode { Steady, Blink, Breathe };
    Q_ENUM(BlinkMode)

    explicit StatusLED(QWidget* parent = nullptr);
    StatusLED(Status status, QWidget* parent = nullptr);

    Status status() const;
    void setStatus(Status status);

    BlinkMode blinkMode() const;
    void setBlinkMode(BlinkMode mode);

    /// 直径，单位是像素。布局向它要建议尺寸的时候，拿的就是这个数。
    int diameter() const;
    void setDiameter(int pixels);

    /// 屏幕上正在显示的颜色。过渡动画跑到一半的时候，这里是中间色。
    QColor color() const;

    QSize sizeHint() const override;
    QSize minimumSizeHint() const override;

  signals:
    void statusChanged(Status status);
    void blinkModeChanged(BlinkMode mode);
    void diameterChanged(int pixels);
    void colorChanged(const QColor& color);

  protected:
    void paintEvent(QPaintEvent* event) override;

  private:
    // 写入口是私有的，它只给 QPropertyAnimation 按属性名调用。外面改颜色请走 setStatus。
    void setColor(const QColor& color);
    void restartBlink();

    Status status_;
    BlinkMode blink_mode_ = BlinkMode::Steady;
    int diameter_ = 20;

    QColor color_;           // 当前显示的颜色，过渡的中间值也记在这里
    bool lit_ = true;        // Blink 模式下现在亮还是灭
    qreal brightness_ = 0.0; // Breathe 模式下的亮度因子，在 0 和 1 之间来回

    QPropertyAnimation* transition_ = nullptr;
    QVariantAnimation* breath_ = nullptr;
    QTimer* blink_timer_ = nullptr;
};

} // namespace AwesomeQt
