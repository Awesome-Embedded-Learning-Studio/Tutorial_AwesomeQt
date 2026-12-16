# word-tidy — AELS 文字资产正本

AELS 全部文字规范的唯一修改点:公开文档怎么写、教程怎么写、写完怎么走查。编辑链源自 content-forge,层卡写判据,清单选组合,烘焙器出角色包,复审验收把关。

## 两份规范

- 公开文档(README、docs、发布说明)照 [doc-standard.md](doc-standard.md) 写,它的三条最高裁决规范对一切入库文字生效。
- 教学仓的教程照 [tutorial-standard.md](tutorial-standard.md) 写,验收走本目录的五道关。

## 上手

```bash
./scripts/workchop bake aels-tutorial   # 烘教程赛道角色包(build/ 不入库,改层卡后重跑)
./scripts/workchop doctor               # 环境体检(纯标准库,不 sudo)
./scripts/workchop review ...           # 稿件复审留痕与 READY 验收
```

改一篇教程,对 Agent 说「请按照 content-forge 优化文章」并给出教程路径,主控读 `build/aels-tutorial/master.md`(由 recipes/ 层卡与 combos/ 清单烘焙而来),按包派写手与声音、保真、连续性、指代可解性四道走查。入口语说 word-tidy 或 content-forge 都路由到本目录,方法同名。

## 这里有什么

- `recipes/` 层卡正本:宪法(forge-base)、流程(five-gates 五道关、mechanical)、审稿判据(tutorial-style 教程卡、project-docs 项目文档卡、writing-style 通用示例卡)、声音(author-tech 示例卡)、六张角色卡。改口味改这里。
- `combos/` 选层清单,一条流水线一份:aels-tutorial(教程)、project-docs(项目文档)、single-editorial(通用单篇)。
- `tools/bake.py` 烘焙器,烘出自包含的 `build/<lane>/` 角色包,可拷贝分发。语料与机械检查住 `tools/humanizer-zh/`,教程体裁规则在 `rules/04-tutorial.toml`。
- `scripts/` 统一入口 workchop、体检 doctor、复审 review_gate。
- `.claude/agents/` 五张通用角色薄壳,指向 build/ 角色包。

作者声音语料(VOICE.md、COMPARE.md、approved.toml)是个人资产,不进本公开仓。各教学仓自备语料后换入 `tools/humanizer-zh/corpus/` 同名文件并重跑 bake,机器检查 lint 正文只依赖 rules/,不依赖语料。业务仓按需接入本目录的步骤见母仓 [workflows/setup-guide.md](../setup-guide.md) 的文字线。

架构、意图路由与工具边界见 [AGENTS.md](AGENTS.md)。
