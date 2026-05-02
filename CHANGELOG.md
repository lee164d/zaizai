# CHANGELOG

## 2026-05-XX｜v3.0

### 触发

Lee 在 v2.0 后识别出原仓库 lee164d/MaoTuten 14 天从 1 份膨胀到 18 份的根本结构性问题:抽象层级混乱(元规则 / 内容原则 / 执行模板 / 状态记录混在一起)、同一底层原则被反复表述、README 强制"先读 5 份并列上游"违反 progressive disclosure 原则。

由 Claude 完成深度研究(覆盖 AI Agent 工程领域 + 自媒体方法论 + AI 自媒体交界处),客观诊断 18 份文档中约 72% 应做处理(44% 合并、22% 降级、6% 重写);Lee 拍板方案 A(激进精简)。

### 结论

按 Anthropic AGENTS.md 标准 + Skills 三层架构(Tier 1 元数据 / Tier 2 主体 / Tier 3 references)重组,在新仓库 lee164d/MaoTuten-v3 上一次性初始化:

- AGENTS.md:纯永久性原则,§1 项目身份 / §2 协作规则 / §3 内容标准 / §4 生产流程,吸收原 00、01、02、03、06、07、11
- STATUS.md:当期状态唯一来源,吸收原 04 + PENDING_EVALUATION
- references/ 子目录:原 05、08、09、10 降级到该子目录,仅在被引用时阅读
- README.md:从"先读 5 份并列上游"改为轻量目录
- 规划卡模板.md:从原 v2.0 模板格式微调
- BENCHMARK_ACCOUNTS.csv:从原 markdown 表格格式重构为 CSV 数据资产
- tools/NB2_避坑指南.md:保留原内容,顶部加层级标注
- AGENTS.md 不承载任何当期信息——每次阅读它的 AI 默认开启新一条内容

### 知识连续性

原仓库 lee164d/MaoTuten 的 v1.0 / v1.1 / v2.0 演化历史保留在原仓库,本仓库为 v3 结构性重构后的全新载体。

### 影响文件

新建:
- AGENTS.md
- STATUS.md
- README.md
- CHANGELOG.md
- 规划卡模板.md
- BENCHMARK_ACCOUNTS.csv
- references/真实参考优先方法.md
- references/市场推演链.md
- references/变量耦合实验设计.md
- references/情绪热点套层(可选).md
- tools/NB2_避坑指南.md

### 版本

v3.0
