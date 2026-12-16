# 新仓接入引导(setup-guide)

写给业务仓的 AI 与维护者:aels-standard 是母本,组件按需接入,装完分家。AI 读本引导盘仓、出拟装清单,维护者在会话里确认后才动文件(与 AGENT.md §4 的 propose-then-execute 同构)。

## 使用方式

维护者对业务仓的 AI 说一句:「从 aels-standard 接入规范,按它的 setup-guide 判断本仓需要什么」。AI 依次执行盘仓、出清单、等确认、安装、验收、汇报,全程在会话里留痕。

## 资产清单

| 组件 | 是什么 | 哪类仓需要 | 落位(业务仓) |
|------|--------|------------|--------------|
| `workflows/AGENT.md` | AI 协作规则(提交纪律、断言实测、评审、记录) | 所有仓 | `workflows/AGENT.md`,入口文件引用 |
| `.clang-format` / `.clang-tidy` | C/C++ 机械基线两件 | 有 C/C++ 源码的仓 | 仓根 |
| `actions/`(format-check、tidy-diff、doxygen-lint) | 共享 GitHub action | 要 CI 检查的 C/C++ 仓 | 不拷,业务仓 workflow 里 `uses: Awesome-Embedded-Learning-Studio/aels-standard/actions/<名>@v1` |
| `workflows/review/GATES.md` | 评审清单与风险梯 | 走代码评审的仓 | `workflows/review/GATES.md` |
| `workflows/agents/` 三个审查代理 | 派单审查(证明链/形状/复用),只审不改 | 同上 | harness 代理路径(Claude Code 是 `.claude/agents/`) |
| `workflows/commands/`(verify-claim、review) | 断言实证与四维审查命令 | 同上 | harness 命令路径(Claude Code 是 `.claude/commands/`) |
| `workflows/hooks/` | 提交检查与环境陷阱拦截 | 按需 | harness hook 路径,`settings.json` 配 PreToolUse,fail-open |
| `workflows/word-tidy/` | 文字规范与教程走查五道关 | 教学仓全装;其他仓可只取 `doc-standard.md` 一篇 | 见下文文字线步骤 |
| `workflows/templates/` | 入口模板(CLAUDE.md / AGENTS.md) | 所有仓 | 业务仓入口文件(`.claude/CLAUDE.md` 或根 `AGENTS.md`),填掉尖括号槽位 |

## 判断分叉

AI 按顺序回答,答案决定装哪些:

1. 仓里有 C/C++ 源码吗?有 → C/C++ 线(基线两件 + actions + GATES + 审查代理 + commands)。没有 → 跳过整条线。
2. 仓的主业是教程吗(读者跟着学的教学仓)?是 → word-tidy 整目录接入,含教程走查全链。不是 → 仓仍要写 README 与发布说明,只取 `doc-standard.md` 一篇放进仓内,README 链接它;教程走查链不装。
3. 仓已有入口文件(CLAUDE.md / AGENTS.md)吗?全新 → 从 templates/ 起步。已有 → 把缺的节合并进既有文件,不覆盖既有内容。
4. 教学仓再问一句:作者语料(个人资产,不随母仓)放在哪?有 → 接入后换入。没有 → 用示例占位,声音走查按场景判据工作。

## 落位规则

母仓的目录组织是母仓自己的,安装时**不整目录平移**:只有 `AGENT.md` 与 `review/GATES.md` 住业务仓的 `workflows/`,其余工具资产按目标 harness 的惯用路径落位。以 Claude Code 为例:审查代理进 `.claude/agents/`,命令进 `.claude/commands/`,hook 脚本进 `.claude/hooks/`(或按其 settings 约定),入口进 `.claude/CLAUDE.md`。其他工具同理,装到该工具自己认的位置,装出来的文件直接可用,不再要一层"正本加薄壳"的双份结构(业务仓的拷贝就是正本,装完分家)。

## 安装步骤

### C/C++ 线

1. 基线两件拷到业务仓根。语义修改即业务改动,走目标仓自己的评审。
2. CI 检查:业务仓加 `.github/workflows/aels-check.yml`,yaml 样板见母仓根 README 的「新仓库接入」节。
3. GATES、审查代理、commands 拷入对应目录,入口文件按模板补引用。

### 文字线(word-tidy,教学仓)

1. 从母仓拷 `workflows/word-tidy/` 整目录到业务仓同位置(`build/` 是生成物,不拷)。
2. 拷 `workflows/word-tidy/.claude/agents/` 五张角色薄壳到业务仓 `.claude/agents/`。
3. 业务仓跑 `workflows/word-tidy/scripts/workchop bake`(纯标准库 python3,无依赖),烘出 `build/` 角色包。
4. 有作者语料的,换入 `workflows/word-tidy/tools/humanizer-zh/corpus/` 同名文件后重跑 bake。
5. 跑 `workflows/word-tidy/scripts/workchop doctor`,0 FAIL 即装好。

## 纪律

- 装完即分家:接入后的组件归业务仓所有,母仓不推更新;想追平上游就再复制一次,冲突以业务仓自己的版本为准。
- 拟装清单先在会话里向维护者确认,未确认不动文件。
- 装后审查一遍入库文件再收工:不出现 aels-standard 与母仓字样,指针全部指向本仓路径;不带过程叙述(搬运由来、决策依据、内部编号);指向未安装文件的链接清掉。审查结果在会话里汇报,查出的残留改完才算装完。
- 装完按组件验收(word-tidy 看 doctor,基线看本仓构建与 lint),验收结果连同槽位填写情况一起在会话里汇报。
- 公开产物不带母仓内部待办与私有信息。
