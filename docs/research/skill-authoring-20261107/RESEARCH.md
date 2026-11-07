# Skill 创作研究与取舍

本轮由用户授权先用一小时深创 Skill，随后另起八小时搜寻。研究开始于 2026-11-07 03:05:41 UTC。研究、写作、验证均不计 Meme 浏览或试作。以下是执行者对来源的理解，不冒称官方对本项目流程背书。

## 官方与规范

| 来源 | 实际读到的要点 | 本 Skill 的取舍 |
|---|---|---|
| [Build skills](https://learn.chatgpt.com/docs/build-skills) | 名称描述承担发现；正文在选用后加载；本地项目 `.agents/skills`；主文件加按需资源；用明确输入输出和触发测试。 | 在本项目安装；描述明确“国内梗标签链／评论爆点／在在三帧”；自动发现与直接完整读取分别验证。 |
| [Rethinking skills and prompts](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra) | 精确而短的描述、条件加载，避免不断加例外形成过度配方。 | 稳定决策流程放正文，时间、当前根、标签门槛和库存放当轮配置；历史失败不一律升格为禁令。 |
| [Build plugin skills](https://developers.openai.com/plugins/build/skills) | 工作流写清输入、输出、缺口和停止条件；脚本用于有确定收益的机械操作；用户指令优先。 | 解释爆点由模型负责；只用本地脚本校验文件指纹、时间和读取回执，不写抓取或隐藏操作脚本。 |
| [Eval skills](https://developers.openai.com/blog/eval-skills) | 先定义成功，再检查执行轨迹与产物；结构通过不等行为正确。 | 用本对话真实偏差构造边界案例，检查“是否该沿边／入库／晋级”，与格式校验分开报告。 |
| [Using skills in Agents SDK maintenance](https://developers.openai.com/blog/skills-agents-sdk) | 窄合同、明确触发和产物；解释比较留给模型；重复确定步骤才脚本化；入口指令确保该用时用。 | 把完整读取要求同时放入续作入口；不因示例用 AGENTS 就修改本项目 AGENTS。 |
| [Agent Skills specification](https://agentskills.io/specification) | 主文件元数据与正文、相对资源、一层清楚引用，支持渐进披露。 | 正文含所有不能漏掉的决策规则；媒体评论／浏览操作／工艺细节分三份参考。 |
| [OpenAI CLI 安装位置表](https://developers.openai.com/api/reference/cli) | 当前 Codex 项目与用户位置均采用 `.agents/skills`。 | 以当前文档解决旧示例 `.codex/skills` 的路径差异；保留已有系统技能路径，不改设置。 |

## 社交媒体与社区一手实践

社区经验是场景证据，不是产品保证。下列原帖与可见讨论已实际阅读；没有运行第三方代码或照搬其配置。

| 来源 | 实际经验及限制 | 采纳与不采纳 |
|---|---|---|
| [Creating and Prompting Codex Skills](https://community.openai.com/t/creating-and-prompting-codex-skills/1376382) | 作者反馈流程遵从有收益，但大 Skill 又变成长提示词并带来成本。 | 采纳主流程与状态分离；不照搬角色分工，也不推成所有模型性能结论。 |
| [Empty Skills Picker](https://community.openai.com/t/codex-desktop-is-the-empty-skills-picker-a-temporary-upgrade-issue/1381921) | 文件可直接读而选择器空；支持回复提及路径，后续用户发现自身权限配置问题。 | 单独验证落盘、发现、完整读取；不修改权限／配置来“修复”本会话并未出现的问题。 |
| [Skills need AGENTS mentions?](https://community.openai.com/t/does-codex-in-vs-code-or-in-general-needs-skills-to-be-mentioned-in-agents-md/1374491) | 有用户说明确入口提示改善了选用，讨论不证明所有 Skill 必须写入 AGENTS。 | 当前续作明确引用 Skill 和先读条件；不新加 AGENTS 扩大本任务。 |
| [Sharing Codex Skills](https://www.reddit.com/r/codex/comments/1pmq4fp/sharing_codex_skills/) | 创作者分享模块化包与条件资源；2025 年实验开关和旧路径属于当时环境。 | 采纳资源分层；不照搬旧实验开关、模型或工具兼容性猜测。 |
| [First ~220 lines observation](https://www.reddit.com/r/codex/comments/1t1rbqt/codex_may_only_read_the_first_220_lines_of_a/) | 作者根据自己会话中部分 `sed` 读取发现正文后段常未续读；回复对行数和长度提出不同看法。 | 这是读取方式失败，不是已证实的系统 220 行上限。检查完整输出／末尾标记／指纹，正文尽量短；不写任意行数硬门。 |
| [Durable project knowledge](https://www.reddit.com/r/codex/comments/1wgkx6l/how_do_you_handle_durable_project_knowledge_in/) | 作者把长期知识分到项目文档、小索引路由，避免反复塞进全局指令。 | Skill 保留可复用方法，当轮事实和历史材料留在外部可追溯库，不每次递归加载历史。 |
| [Deleted instructions](https://community.openai.com/t/what-have-you-deleted-from-agents-md/1408279) | 讨论担忧把一次坏结果的修正永久化，反而妨碍其他任务。 | 区分用户明确规则、执行者解释、案例边界；反对把“不要普通道具猫”升级为禁室内／禁道具／禁平静。 |

## 对本项目最关键的设计结论

1. **核心变化是证据来源变了。** 标签链服务发现；热帖前30根评论和跟随讨论产生候选爆点，跨不相关热帖的共同讨论才是三帧内核延申的主要晋级依据。不能用旧“同视觉＋多账号＋品牌”路线覆盖新指令。
2. **可复用方法与当前参数分离。** 厉娜、女性方向、点赞严格超过1000、无粉丝门槛、原发近10天是当前配置；未来用户校准可更新，旧快照只作历史，不恢复旧门。
3. **完整读取要可核，但不是理解证明。** 回执保存主文件及当前配置的指纹、实际读取时点和本轮理解。它能暴露遗漏与过期，不能替代下一步真实判断。
4. **评论的可见度不是语义因果。** 当前默认前30不叫点赞 TOP30；声音／GIF／图片／视频未实际播放看清就待阅；熟IP、造句、反例、传言分别记。点赞数不证明因果或普适市场。
5. **收敛是可解释的关系判断。** 多条不同原帖不自动不相关；同素材搬运、同模板复述须合并。也不能从同一词语跳到抽象情绪词后宣布共同爆点。
6. **点赞是已授权的回溯操作。** 对合适入库原帖和所选证据评论执行，先看状态，已点赞不反点；未知／失败不冒成功。不自动发评、关注或私信。
7. **三帧检验内核的可见实现。** 先说具体关系、观众期待、有动机的动作和在在贡献；小偏离是集中改变，不是收成平淡。工艺不能救叙事。
8. **验证同时有正例和负例。** 既阻止误晋级，也要保证合适的跨帖证据能进入一次小测试，不能不断添门只筛不做。

## 验证边界

本轮不启动其他代理；行为案例由同一执行者自评，明确不称独立盲测。结构验证、脚本实际运行、当前材料审计、场景自评、随后真实浏览验证分别报告。没有把研究期间阅读官方／社区页面计为 Meme 搜寻成果。
