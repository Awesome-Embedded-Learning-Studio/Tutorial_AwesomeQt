# workflows/ — AI 协作层(组织正本)

本目录是 AI 工作流资产的**唯一修改点**;各仓的 `.claude/`、`AGENTS.md` 等入口只做适配(指针 + 工具差异),不复制规则。正本不绑任何 Agent 工具的目录约定,Claude Code、Codex 等都能挂薄入口。母仓自己的 [.claude/](../.claude/) 是第一份适配壳(dogfood)。

## 目录导览

规则正本是 [AGENT.md](AGENT.md),所有仓所有工具的开班第一课都从它读起;评审门禁与风险梯在 [review/GATES.md](review/GATES.md),改代码前后与多 agent 评审都用它。三个审查代理住 [agents/](agents/):[aels-proof-auditor](agents/aels-proof-auditor.md) 查证明链与时序,[aels-shape-auditor](agents/aels-shape-auditor.md) 查代码形状与依赖,[aels-reuse-auditor](agents/aels-reuse-auditor.md) 查复用与重复件,派单审查时各管各的立案范围,都只审不改。两个命令住 [commands/](commands/):[verify-claim](commands/verify-claim.md) 走断言编译实证流程,[review](commands/review.md) 做四维结构化审查。文字规范与编辑链住 [word-tidy/](word-tidy/):公开文档规范 [doc-standard.md](word-tidy/doc-standard.md)、教程规范 [tutorial-standard.md](word-tidy/tutorial-standard.md),教程与文章的润色走查用它的五道关(源自 content-forge)。[hooks/](hooks/) 收提交门禁与环境陷阱拦截脚本。新仓与存量仓的按需接入判断走 [setup-guide.md](setup-guide.md),接入模板住 [templates/](templates/)(Claude Code 用 [CLAUDE.md](templates/CLAUDE.md),其他 Agent 工具用 [AGENTS.md](templates/AGENTS.md))。
