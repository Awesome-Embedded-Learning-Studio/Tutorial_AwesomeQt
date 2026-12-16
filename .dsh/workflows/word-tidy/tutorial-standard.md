# AELS 教程写作规范

本规范写给 AELS 教学仓(以教程为主业、读者跟着学的仓)的维护者与贡献者,管教程正文的写作与验收。公开文档(README、docs、发布说明)归 [doc-standard.md](doc-standard.md) 管,那篇的三条最高裁决规范(不叙决策变更、不列文档书、不画文档树)对教程同样生效。教学仓的代码注释用中文,commit message 规则见 [workflows/AGENT.md](../AGENT.md) §8。

裁决顺序:doc-standard 三条最高裁决规范 > 本篇 > 编辑层卡判据(tutorial-style)。fork 出去的仓可自行改写本文件,改写后即是 fork 仓自己的规范。

## 教程是什么

教程带新手走通一段体验,保证成功:读者从篇首的受众声明出发,照着做,在篇尾拿到可运行的成果。讲解顺序跟着读者会遇到的问题走。按 API 字母序或源码结构组织的查事实内容是参考(reference),不是教程,混在一篇里的拆成两篇互相链接。

## 写作判据

编辑判断的正本是 [recipes/review/tutorial-style.md](recipes/review/tutorial-style.md),烘焙后随角色包生效。要点:

- **受众声明**:每篇开头声明读者已经懂什么、用什么工具链、学完能做成什么,全篇一致。
- **保证成功**:命令可复制执行,示例代码入库前编译过,输出原样贴。跑不了的明标"模板,未在真板验证"。嵌入式教程的 verified 口径按目标仓 AGENT.md 的硬件证据条款,没有真板证据的能力不写成已验证。
- **教学链条**:新概念首现配白话解释,一个概念一个词,前置依赖给内链。
- **事实纪律**:不叙决策变更,不写会过期的计数,文中路径真实存在于本仓。
- **中文表达**:对读者说"你",作者人称在场且参与动作。套话删掉,直接写现象、动作或后果。

机械词形判罚(标题不编号、卷名不进标题、进度自述、教程腔套话、ASCII 引号)住 [tools/humanizer-zh/rules/04-tutorial.toml](tools/humanizer-zh/rules/04-tutorial.toml),由 `humanizer_lint.py` 执行,不重复维护第二份。

## 验收流程:五道关

一篇教程从写完到可交付,走 [recipes/process/five-gates.md](recipes/process/five-gates.md) 的五道关,选层清单是 [combos/aels-tutorial.json](combos/aels-tutorial.json):

```bash
./scripts/workchop bake aels-tutorial   # 烘角色包(build/ 不入库,改层卡后重跑)
./scripts/workchop review init <教程.md> --lane aels-tutorial --mode editorial
```

主控按角色包派写手与四道走查(声音、保真、连续性、指代可解性),全部独立上下文,问题进问题单、写手修订、接缝复查,机器检查 READY 后交作者验声。READY 是内部检查,不代替作者判断。无子 Agent 时同一模型分轮冷读,不许生成者自证通过,细则见五道关层卡。

## 与母仓其他资产的关系

- 编辑链源自 content-forge,本目录是 AELS 正本。
- 作者声音语料(VOICE.md、COMPARE.md、approved.toml)是个人资产,不进本公开仓;各教学仓自备语料后换入 `tools/humanizer-zh/corpus/` 同名文件并重跑 bake。
- 各教学仓接入按母仓 `workflows/setup-guide.md` 的文字线步骤:整目录 vendor、挂五张角色薄壳、本仓跑 bake,装完分家。
