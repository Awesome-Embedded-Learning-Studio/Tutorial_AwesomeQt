# <仓库名> — Agent 通用入口(模板)

> 拷到各仓根 `AGENTS.md`(或对应工具的入口文件名),尖括号槽位填掉,其余保持薄。
> Codex 等工具不支持 @ 导入语法的,把"规则正本"一行换成工具自己的引用方式,
> 但仍然指向 `workflows/AGENT.md`,不在本文件复制规则。

Project conventions live in `workflows/AGENT.md` — the single source of truth.
This entry point only adapts them to the tool at hand; do not duplicate
conventions here.

## 本仓档案(适配层,按需增删)

- 语言/标准:`<C++23 / C23 / ...>`;方言:`<无异常、无 RTTI / 无>`
- 最小测试集:`<命令>`;全量验证:`<命令>`
- 验证层级:`<单测 / QEMU / Renode / 真板 / none>`
- 高风险目录(必查风险域):`<见 workflows/review/GATES.md 附表槽位>`

## 文字规范与教程走查

- 本仓从 aels-standard 母仓接入文字规范(装法见母仓 `workflows/setup-guide.md`):教程正文照本仓 `workflows/word-tidy/tutorial-standard.md` 写,公开文档照同目录 `doc-standard.md` 写。接入之后是本仓自己的,改层卡改规则随本仓。
- 改一篇教程时对 Agent 说"请按照 content-forge 优化文章",主控读本仓 `workflows/word-tidy/build/aels-tutorial/master.md` 角色包(`workflows/word-tidy/scripts/workchop bake` 生成),按五道关派写手与四道走查。
- 本仓作者语料:`<填路径,语料是个人资产不随母仓走,没有就删这行>`。

## 工具差异

- 开工先读 `workflows/AGENT.md` 全文;它按节号被派单书引用("AGENT.md §5"这类)。
- 审查类任务另读 `workflows/review/GATES.md` 对应节。
- 验证纪律(AGENT.md §3)的最小复现、分次执行约束同样适用于本工具的 shell。
