# 本地运行与完整 Skill 包

本仓库通过 `.agents/skills/zaizai-comment-core-search/` 提供完整 Skill（当前版本见主文件）：主文件、UI元数据、4份参考、2个本地辅助，共8文件。初次封装的历史文件清单见[研究记录](research/skill-authoring-20261107/PACKAGE_MANIFEST.json)，后续更新以当前文件为准。原生浏览仍必须使用当前工具的真实文档，不能靠脚本抓取网页。

官方结构依据：[Build skills](https://developers.openai.com/plugins/build/skills)。先前1小时的官方／社交研究及采纳边界见[研究记录](research/skill-authoring-20261107/RESEARCH.md)。文件被发现、完整读取、理解回执和实际遵守分别核验；没有声称实现宿主不可绕过的自动钩子。

## 现有工作区

保留原 `outputs/xhs-new-kol-scan-20261027/search-current.json` 及其指向的session、账本、评论库、协议、结果卡；不要用仓库默认配置覆盖已有数据。当前已暂停，更新仓库不会恢复搜索。

## 新检出目录

需要 Node.js；辅助只使用标准库。先完整读[Skill](../.agents/skills/zaizai-comment-core-search/SKILL.md)。如尚无本地状态，再运行：

```text
node tools/init-comment-search.cjs
```

它只建立空账本、空评论库、连续性说明和**未开工暂停状态**，把协议／结果卡定位到仓库根下的真实文件。已有任一目标文件则停止，避免覆盖；不拉取旧浏览材料、不创建自动化、不恢复8小时或点赞授权。

用户明确授权本轮后，才更新配置与session的有效规则、同一固定起止窗口及 `searching` 阶段；确认当前账号的点赞范围、真实IAB所有权、母本只读位置。若既有窗口已过期，不能凭旧授权自行新开8小时。示例默认值位于 [config/comment-search-defaults.json](../config/comment-search-defaults.json)，不是运行态。

每次开启／恢复／校准，读取当前项目 [Q&A](QA.md)，并在理解JSON增加 `qa_read:true` 和 `browser_qa`（适用结论、未知与下一步）；现有配置将 `paths.qa` 指向当前Q&A，新初始化会自动绑定。Q&A参与预检指纹。旧15秒上限已撤销；工具仍有防挂起超时。

只有用户明确授权无截止时，配置 `window.unbounded:true`、`end_utc:null`，并在 `authorization.duration_mode` 写 `unbounded`、`latest_instruction` 保存实际明确指令且列入 `latest_user_rules`；普通有截止窗口仍按原到期保护。本轮授权不作为新环境默认。

每次开启／恢复／校准：

```text
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs inspect --config <当前配置绝对路径>
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs ack --config <当前配置绝对路径> --understanding <五项本轮理解JSON绝对路径> --receipt <outputs下新receipt文件绝对路径> --invocation <本次唯一标识>
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs verify --config <当前配置绝对路径> --receipt <同一文件> --invocation <同一标识>
```

inspect输出须完整读到末尾；理解JSON按实际指纹及主文件要求填写，不复制空模板。暂停／准备／未到开工／已到截止／窗口不一致时，verify禁止搜寻；这不是自动审批或语义正确性证明。

## 环境绑定与证据

Skill的 `local-context.md` 和 `production.md` 保留源工作区路由及只读母本的历史绝对路径，以保存完整信息。换环境以当前配置指向的真实文件为准；这些路径不表示仓库已包含女主／猫母本，不能拿旧动漫资产擅自替换当前母本。无法访问实际参考时，先解决参考绑定再生图。

当前工具签名决定GIF等能力，旧报告不是未来保证。没有入口就不探隐参或付费回退；静PNG不称GIF。

`outputs/` 默认留在本地：原始截图、音视频、评论定位、回执、账号浏览状态及当前窗口均不随本次同步提交。方法默认值和精选理解可入仓，媒体另需明确授权。初始化不会把本会话点赞许可传播到别的账号。
