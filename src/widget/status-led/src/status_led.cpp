/**
 * @file status_led.cpp
 * @brief StatusLED 控件实现：自绘圆盘、颜色过渡、明灭与呼吸
 * @copyright Copyright (c) 2026
 */

#include "status_led.h"

#include <QEasingCurve>
#include <QPainter>
#include <QPaintEvent>
#include <QPropertyAnimation>
#include <QRadialGradient>
#include <QTimer>
#include <QVariantAnimation>

#include <algorithm>

namespace AwesomeQt {

namespace {

constexpr int kTransitionMs = 300;
constexpr int kBlinkIntervalMs = 500;
constexpr int kBreathePeriodMs = 1400;

QColor statusColor(StatusLED::Status status) {
    switch (status) {
    case StatusLED::Status::Normal:
        return {0, 200, 0};
    case StatusLED::Status::Warning:
        return {255, 180, 0};
    case StatusLED::Status::Error:
        return {255, 40, 40};
    case StatusLED::Status::Offline:
        return {160, 160, 160};
    }
    return {160, 160, 160};
}

QColor mix(const QColor& from, const QColor& to, qreal t) {
    return QColor::fromRgbF(from.redF() + (to.redF() - from.redF()) * t,
                            from.greenF() + (to.greenF() - from.greenF()) * t,
                            from.blueF() + (to.blueF() - from.blueF()) * t);
}

} // namespace

StatusLED::StatusLED(QWidget* parent) : StatusLED(Status::Offline, parent) {}

StatusLED::StatusLED(Status status, QWidget* parent) : QWidget(parent), status_(status) {
    color_ = statusColor(status_);

    transition_ = new QPropertyAnimation(this, "color", this);
    transition_->setDuration(kTransitionMs);
    transition_->setEasingCurve(QEasingCurve::OutCubic);

    breath_ = new QVariantAnimation(this);
    breath_->setDuration(kBreathePeriodMs);
    breath_->setStartValue(0.0);
    breath_->setKeyValueAt(0.5, 1.0);
    breath_->setEndValue(0.0);
    breath_->setEasingCurve(QEasingCurve::InOutSine);
    breath_->setLoopCount(-1);
    connect(breath_, &QVariantAnimation::valueChanged, this, [this](const QVariant& value) {
        brightness_ = value.toReal();
        update();
    });

    blink_timer_ = new QTimer(this);
    blink_timer_->setInterval(kBlinkIntervalMs);
    connect(blink_timer_, &QTimer::timeout, this, [this] {
        lit_ = !lit_;
        update();
    });
}

StatusLED::Status StatusLED::status() const {
    return status_;
}

void StatusLED::setStatus(Status status) {
    if (status == status_) {
        return;
    }
    status_ = status;
    emit statusChanged(status);

    // 从屏幕上现在的颜色起步，过渡跑到一半再切一次也不会跳回去。
    transition_->stop();
    transition_->setStartValue(color_);
    transition_->setEndValue(statusColor(status));
    transition_->start();
}

StatusLED::BlinkMode StatusLED::blinkMode() const {
    return blink_mode_;
}

void StatusLED::setBlinkMode(BlinkMode mode) {
    if (mode == blink_mode_) {
        return;
    }
    blink_mode_ = mode;
    emit blinkModeChanged(mode);
    restartBlink();
}

int StatusLED::diameter() const {
    return diameter_;
}

void StatusLED::setDiameter(int pixels) {
    if (pixels <= 0 || pixels == diameter_) {
        return;
    }
    diameter_ = pixels;
    updateGeometry();
    update();
    emit diameterChanged(pixels);
}

QColor StatusLED::color() const {
    return color_;
}

void StatusLED::setColor(const QColor& color) {
    color_ = color;
    emit colorChanged(color);
    update();
}

QSize StatusLED::sizeHint() const {
    return {diameter_, diameter_};
}

QSize StatusLED::minimumSizeHint() const {
    const int smallest = std::max(8, diameter_ / 2);
    return {smallest, smallest};
}

void StatusLED::restartBlink() {
    blink_timer_->stop();
    breath_->stop();
    lit_ = true;
    brightness_ = 0.0;

    if (blink_mode_ == BlinkMode::Blink) {
        blink_timer_->start();
    } else if (blink_mode_ == BlinkMode::Breathe) {
        breath_->start();
    }
    update();
}

void StatusLED::paintEvent(QPaintEvent*) {
    QColor paint = color_;
    if (blink_mode_ == BlinkMode::Blink && !lit_) {
        paint = paint.darker(400);
    } else if (blink_mode_ == BlinkMode::Breathe) {
        paint = mix(paint.darker(250), paint.lighter(140), brightness_);
    }

    const qreal radius = std::max(1, std::min(width(), height()) / 2 - 1);
    const QPointF center = rect().center();

    QRadialGradient gradient(center, radius);
    gradient.setColorAt(0.0, paint.lighter(160));
    gradient.setColorAt(0.6, paint);
    gradient.setColorAt(1.0, paint.darker(150));

    QPainter painter(this);
    painter.setRenderHint(QPainter::Antialiasing);
    painter.setPen(Qt::NoPen);
    painter.setBrush(gradient);
    painter.drawEllipse(center, radius, radius);
}

} // namespace AwesomeQt
