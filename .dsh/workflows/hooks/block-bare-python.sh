#!/usr/bin/env bash
# PreToolUse hook (matcher: Bash)
# 目的:拦截裸 python / python3 调用,强制使用本仓声明的解释器(默认 .venv/bin/python)。
# 原因:系统 python 常缺项目依赖(如 PyYAML),会让校验脚本把全仓文件误报成 error——
#       环境陷阱类拦截,防止"看起来是代码问题其实是环境问题"的误报流。
# 适配:解释器路径用环境变量 AELS_PYTHON 覆盖(默认 .venv/bin/python);各仓在
#       settings.json 的 hooks 命令里前缀注入,如:
#       AELS_PYTHON=./tools/venv/bin/python bash workflows/hooks/block-bare-python.sh
# 策略:任何错误一律 fail-open (exit 0),避免有 bug 的 hook 卡住正常工作。

input=$(cat)

# 从 stdin JSON 中取 .tool_input.command。优先 jq;机器没装 jq 时退到 sed 粗解
# (hook 输入形状固定,够用;解析不出就当空命令放行)。两种都失败才 fail-open。
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null)
if [ -z "$cmd" ] && ! command -v jq >/dev/null 2>&1; then
  cmd=$(printf '%s' "$input" | sed -n 's/.*"command"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
fi
[ -z "$cmd" ] && exit 0

pybin="${AELS_PYTHON:-.venv/bin/python}"

# 显式放行:命令里已经用了声明的解释器。
if printf '%s' "$cmd" | grep -qF "$pybin"; then
  exit 0
fi

# 拦截:python/python3 作为"命令"被调用(段首,或紧跟在 shell 操作符 ;|&( 或
# 包装器 sudo/exec/env/nohup/command/xargs/nice/time 之后)。
# 不匹配 `grep python`、`echo python` 这类把 python 当参数的情况。
if printf '%s' "$cmd" | grep -qE '(^|[;|&(])[[:space:]]*((sudo|exec|env|nohup|command|xargs|nice|time)[[:space:]]+)?python[0-9.]*([[:space:]]|$)'; then
  cat >&2 <<EOF
[block-bare-python] 检测到裸 python/python3 调用,已拦截。
本仓必须使用 ${pybin} —— 系统 python 可能缺少项目依赖,导致校验脚本误报。
请改写为: ${pybin} <你的参数>
EOF
  exit 2
fi

exit 0
