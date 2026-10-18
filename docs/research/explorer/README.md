# X 市场观察工作台

无运行依赖的静态研究页面。所有资源均为相对路径，不依赖 CDN、不自动请求平台数据。本目录及数据可保存于 GitHub 私有仓库的 `docs/research/explorer/`；保存代码不等于已部署网站。

## 正向微处境回访名单 · 2026-10-18

[名单与15条作品依据](../positive-micro-watchlist/README.md) · [交互HTML（下载后离线打开）](../positive-micro-watchlist/index.html) · [可迭代JSON](../positive-micro-watchlist/watchlist.json)。4个主要入口、4个专项补充，以1W～10W为主，包含国内及日韩对照；逐号保留评论支持、反证、身份边界和下次核查。此为已看材料后的目的性试用名单，不并入旧固定面板或分层分母；原始评论与主页留本地，仅发布已审概括。

## KOC／KOL分层观察（2026-10-06）

本轮与旧研究共用工作台，但证据和分母分开。打开完整目录的 `index.html#micro`，进入“07 KOC／KOL分层”；可筛两层、类目、主体审阅与读取状态，比较供应商入口与当前原站规模，查看单独的账号—目标用户一句话、覆盖矩阵和待核同事件队列。

- **本轮轻量离线包：** 下载 [layered-standalone.zip](layered-standalone.zip)，解压双击 `layered-standalone.html`。包含本轮分层数据与交互，不自动联网取数。
- **结果与边界：** [方法及复用规则](../data/xhs-layered-2026-10-06/METHOD_REPORT.md)、[两项有限事件核验](../data/xhs-layered-2026-10-06/FINITE_EVENT_CHECK.md)。
- **证据结构：** 483个唯一供应商身份键（480分类＋3入口对照）；62设计槽实际冻结48，14缺KOL。原站204卡与1,480默认顶级位置；22个人呈现有限支持、25个人主体资格未知、1机构失配。这些数字不是女性受众比例或平台排行榜。
- **时间比较：** 当前0组可核两层同事件速度比较。17个共同类目仅为框架配对，不能给“KOC比KOL更快”的结论。
- **历史：** 下文所称“本轮账号感知”是2026-10-05的177卡/1,389位置批次，`presence-standalone.zip`只含该历史批次；旧`standalone.zip`更早，均不含本次分层。

发布白名单仅含供应商公开指标、来源哈希、读取计数、必要的证据元数据及逐字段审阅的局部概括。原始评论正文、评论者身份、主页完整内容及截图不随本轮新包上传。公开ID不当作联系方式；个别昵称作最小化显示别名，不改原始身份键或来源哈希。发布审批是主模型语义审阅及同团队复核，不是独立人工双盲。

本轮可迭代管道在 `../pipeline/layered/`。完整原始档案保存在本地；仓库白名单快照可重建发布界面，不声称仅凭最小化材料即可复演原平台取证。未发布候选解释显示待审，不自动生成热度、初升或情绪排行。

本轮所得见 [七类配对的局部观察](../data/xhs-layered-2026-10-06/BASELINE_FINDINGS.md)，后续执行见 [固定面板复访协议](../data/xhs-layered-2026-10-06/NEXT_ROUND_PROTOCOL.md)。前者记录已审摘要中的共同点和反例，后者尚未启动；两者都不是“哪一层跟热点更快”的已证结论。

## 历史批次立即打开

- **直接看本轮账号感知：** 打开 [presence-standalone.zip](presence-standalone.zip)，点击“下载原始文件 / Download raw file”，解压后双击 `presence-standalone.html`。此小包只含本轮固定48槽的首屏、评论窗口与单句总结，不包含旧研究模块。页面显示实际读取进度，固定48槽不等于48槽均已完成。
- **完整工作台（两轮独立保留）：** 下载仓库 ZIP 并解压，在 `docs/research/explorer/` 双击 `index.html`，进入“账号感知”或打开 `index.html#presence`。保留整个目录，包括 `presence-chunks.json` 列出的全部 `presence-data*.js` 数据块；单独下载 `index.html` 不完整。不需要 Node/Python 或服务器。
- **历史单文件：** 既有 [standalone.zip](standalone.zip) 是上轮研究的历史快照，**不含本轮账号感知增量**。完整合并的 `standalone.html` / ZIP 可在本地重建，但本次没有重新上传该大文件。请勿把旧包当作本轮结果。
- **可选本机服务器：** 若浏览器限制 `file://` 的本机备注持久化，可在本目录运行 `python -m http.server 8765 --bind 127.0.0.1`，然后打开 `http://127.0.0.1:8765/`。服务器不是阅读必需项，只绑定本机；这也不是互联网部署。

首次从私有仓库取得文件需要有仓库读取权限。GitHub 源码/Raw 文件预览不是此研究工作台的运行环境；先下载再打开。建议交付时给出本目录与 `presence-standalone.zip` 的链接。页面本地阅读无需联网；打开外部原帖可能需要联网、平台登录及原链接仍有效。

本次增量沿用远端原有 `data.js` 和历史 `standalone.zip`，不重新上传。`snapshot.json`、本轮重复的 `presence-snapshot.json` 和同期中间构建快照也不上传；没有因此删除本地文件或原始证据。旧研究由 `build-snapshot.cjs` 重建，本轮由 `build-presence.cjs` 重建。模块页面从本地脚本加载，省略重复 JSON 不影响交互。

## 私有仓库交付与在线部署边界

当前可直接交付的是“私库保存可迭代源码和真实快照 → 获授权者下载单文件或整目录 → 本地交互”。这条路线不要求公开站点，也不需要把研究数据上传第三方服务。

如果以后需要一个可直接访问的在线网址，应单独核对实际托管权限和访问控制。**私有 GitHub 仓库不自动意味着 Pages 网址也私有。** 是否具备适用的私密站点能力，应以该仓库的实际设置和账号权限核验，不能从仓库可见性推定。本项目没有配置部署工作流或调用部署服务；`meta.publicationTarget: private_repo` 是用途标签，不能作为访问控制。未经确认不要打开公开 Pages，也不要将完整研究包当作已审查的公开数据。

更新维护：在采集工作区更新原始 JSON，再运行 `../pipeline/build-snapshot.cjs`，它会同时重建 `data.js`、`snapshot.json`、`build-report.json`、`standalone.html`。仅修改界面时可运行 `../pipeline/make-standalone.cjs` 更新单文件。制作代码/快照变更后由根任务统一进行 CUA 界面验收；不要只更新多文件版而留下旧单文件。

## 数据接口

### 独立账号感知批次

`#presence` 是本轮新增的48账号固定顺序视图，按 `presence-chunks.json` 顺序加载 `presence-data*.js`，无损恢复 `window.RESEARCH_PRESENCE_DATA`；旧 `data.js` 与其353账号池、282卡和176评论保持独立。新批次不复用旧卡片充当本轮读取。拆块只是离线传输方式，不改变数据或统计口径。

在采集工作区运行 `node work/zaizai-x-model/pipeline/build-presence.cjs`，再运行同目录 `make-standalone.cjs`（完整两轮本地单文件）和 `make-presence-package.cjs`（仅本轮小包）。仓库布局使用 `node docs/research/pipeline/build-presence.cjs` 及同目录另外两条脚本；输入目录为 `docs/research/data/account-presence-2026-10-05/`。`--presence-dir` / `--output-dir` 按当前工作目录解析。固定 `manifest.json` 与 `raw/presence-*.json` 生成独立快照、分块清单及构建报告；index中的有序脚本标签由构建器同步。旧块即使留在目录也不自动加载，生效列表仅以当前index/清单为准。

每个账号保留当前主页一屏（包括置顶与局部卡）、采集者封面描述、DOM标题和每帖默认前10顶层位置。没有持久图像引用时明确标示，不能把描述当作已归档截图。作者评论、空文本、图片与emoji均占原序位置，图片/emoji标记不表示其含义已读。缺评论数组是未知，明确记录无评论才是零；未完成记录保留缺口，不换成功样本。

账号已访问与评论窗口范围分别统计：记录到10条只是达到本轮位置上限；初始窗口只读到1—9条时，即使有“不足10条”的采集说明，也不证明已到顶层评论终点。页面总评论数可能含回复，不用于倒推顶层耗尽。此类账号仍保留已访问/已记录状态，并显示窗口范围待核。

“账号与目标用户特征”为每账号独立一句话及依据字段，是局部解释；不证明受众人口画像、因果吸引力或初升机会。同账号多次读取保留历史，默认展示最近记录，统计不重复累加。页面固定48个主页入口全部在DOM内，使用 `data-presence-ordinal` 与 `data-presence-slot` 定位。

可选 `audited-summary-overrides.json` 是原始采集之上的独立审计修订层：仅在固定序号、槽位、公开ID、原始来源文件及SHA256全部匹配时应用到对应一次观测，不能套用未来重访。派生 `accountAudienceSummary` 显示审计后单句；`accountAudienceSummaryOriginal` 保留采集原句，`accountAudienceSummaryAudit` 保留理由、范围、审计时间和来源。原始raw及其读取时间不改，审计时间不计为新的原平台观察。哈希或身份不匹配时整个修订层拒绝应用，避免部分错配。

本轮有独立导入/导出按钮，导入受8MB限制并校验固定身份。只替换本页内存里的本轮快照，不修改旧研究；刷新恢复发布记录。顶部工作记录按钮仍只处理旧研究数据，不能用来代替本轮导出。

### 旧研究快照（独立保留）

由 `data.js` 设置 `window.RESEARCH_DATA`，并先于 `core.js`、`app.js` 加载。当前文件由真实采集与冻结面板生成；不包含测试夹具或虚构账号。

必需顶层字段：`meta` 对象，以及 `accounts`、`events`、`evidence`、`coverage`、`methods`、`sources`、`log` 数组。根任务约定的原有字段均保留，不需要新增原始数据字段。

- `accounts.uid` 在快照内唯一，须为稳定字符串；同一平台身份应始终复用同一 UID。`platform`、`name` 为必需文字。
- `followers`、`notes7` 为非负数值或 `null`。未知不写 0，不自动把 `1万`、`10w` 等字符串换算；原始显示与单位保留在 `followersRaw`、`metricsRaw`。`followers` 是用于筛选的规范化展示值，不保证个位精度；`followersRaw` 优先显示。含万 / w / k / 约 / + 等显示的数值及可选 `followersApproximate: true` 会标注约数，区间边界仍须原平台复核。
- `publicId`、`verificationStatus`、`originalUrl`、`sourceUrl`、`observedAt` 为文字或 `null`。`providerCategory` 可转为文字显示；`providerTags` 为数组或文字。`checks`、`notes`、`metricsRaw` 可以是文字、列表或普通对象，页面只作安全文本展示。
- `events`、`evidence`、`methods`、`sources` 各自的 `id` 须唯一。事件的 `accountIds` 和 `evidenceIds` 为字符串数组。缺失关联以警示显示，不凭空补建记录。
- `methods.sources` 接受来源 ID、完整网址或 `{title,url}` 对象的数组。
- `meta.progress` 为 1–10 的人工阶段判断或 `null`，不会计算成置信度。
- 保留原平台完整 URL 查询参数，尤其小红书公开内容链接的 `xsec_token` / `xsec_source` 等访问参数；它们不因名称有 token 就等于登录会话凭据。只有不含 URL 用户名/密码的 `http:` / `https:` URL 可点击；页面不会加载远程图像或执行来源 HTML。

所有展示数据均用 `textContent` 等 DOM API 写入，不将来源文字当作 HTML。排名与情绪强度不由页面生成。平台统计各自计算，导航显示的总数只是账号记录条数，不代表跨平台去重人数、受众总量或市场份额。

### 审计 02 的兼容性字段与显示规则

所有下列字段均为可选扩展，原有快照无需补齐才能读取；缺失时显式显示未记录，不以账号总数或页面排序推算。

- `accounts[].provenance[]`：每次来源保留 `batchId`、`rowOrdinal`、`sourceCategory`、`filters`、`sort`、`observedAt`、`evidenceRef`。同账号多次采集应保留多条；原始序号不随网站排序变化。兼容顶层旧字段 `sourceBatchId` / `sourceRowOrdinal`，但不会把它们改写回来源对象。
- `accounts[].panelMembership`：对象或对象数组，记录 `panelId`、`slotId`、`selectionStratum`、`attemptStatus`。未提供时不自动判为核心面板或开放池。
- `meta.panelSummary`：推荐按平台的一组对象：`[{platform,panelId,frozenAt,configVersion,frozenSlots,attempted,qualified,unresolved,inaccessible,readingInsufficient,openPool,qualificationScope}]`；也兼容 `{平台名: 面板对象或对象数组}`。所有计数为非负整数或 `null`；未记录不填 0。固定分母只读 `frozenSlots`，不会从账户池、筛选结果、计划预算或状态总和推算。`qualified` 必须由 `qualificationScope` 或 `definition` 说明哪层资格；缺失时不得解释为受众或趋势成立。
- `checks.providerGender`、`checks.originalCreator`（或 `creatorEligibility`）、`checks.audienceRelevance`（或 `targetAudience`）分别展示数据商标注、原平台创作者准入、目标受众关联；原 `checks` 仍完整显示。未提供的层级显示未知。
- 原始 `verificationStatus` 保留原值。显示层把 `provider_only` 映射为“仅数据平台记录，未核原平台”；`qualified` 显示为“资格已标记（层级未说明）”。未定义的英文代码附“状态口径未说明”，不自动升级为通过。
- 事件 `accountIds` / `evidenceIds` 展示与计数均按 ID 去重，导出保留原始数组并给重复提示。跨平台账号/证据冲突、悬空账号、证据平台未知分别警告，不能按正常账号关联计数。
- 证据回访要素为：原文或实际观察、有效 `url` 或可解析到来源 URL 的 `sourceRef`、`observedAt`、`scope`。缺项可保存，但明确提示；不把空壳关联当作可追溯原文。`sourceRef` 接受 `sources[].id`、完整 URL、`{url,title}`。
- 证据平台内分为五个互斥计数：关联异常、仅数据商、回访要素待补、局部读取、其余原平台记录要素齐全。仅数据商可用 `status: "provider_only"` 或 `type: "provider_snapshot"` 标明；即使字段齐全也不会升级成原平台证据。`scopeLimited: true` 或 `type: profile_cards / post_card / access_attempt` 保持局部读取，不能把卡片数量解释为完整观看次数。“要素齐全”只是结构可回访，不证明事实正确、样本独立、受众匹配或趋势。
- 引文可用 `verbatimQuote` 或 `kind: "verbatim_quote"`；实际观察用 `observation` 或 `kind: "observation"`；研究解释用 `interpretation` 或 `kind: "interpretation"`。旧 `text` 未标类型时显示“记录内容（未标明引文 / 观察）”，不默认包装成原话。只有研究解释不满足“原文或实际观察”要素。

固定面板及轻读预算应在首次原平台轻读前冻结；深读子样本与评论预算在读取相关评论前冻结。前端只展示显式记录，不替研究者补造冻结时间或配置。

### 原平台轻读输入

`../pipeline/native-adapter.cjs` 支持明确的 `{schemaVersion:1, observations:[...]}` 输入，完整原始文件保存在 `nativeSource`；主页观察和每条卡片分别留证据、完整来源链接、行序、读取范围和原值。`checks.identity` 记录公开 ID 匹配，`checks.creatorQualification` 记录入组判断，`checks.nativeReading` 记录实际读取范围；研究解释与页面观察分别显示。原生粉丝显示另存 `nativeFollowersRaw`，不改写供应商数字及其观察时间。

本轮 `creator_qualified` / `qualified` 只表示“公开自填女性＋个人创作者”的操作性入组，不是实名身份或受众已核。`uncertain` 不升级；失败保留槽位。面板新增 `excluded` 与 `unattempted`；后者是当前输入文件尚无记录，并非断言实际没有尝试。同槽多次读取保留历史，状态按最后一条观察；冻结分母不变。仅卡片/局部读取与入组资格正交，不能相互补分。

运行导入与回归：`node ../pipeline/build-snapshot.cjs`，`node ../pipeline/build-snapshot.test.cjs`，`node ../pipeline/native-adapter.test.cjs`。这些工具不发起网站请求，不使用浏览器。

### 工作包与发布可见性

可选 `meta.publicationTarget` 支持 `local`、`private_repo`、`public_site` 显示用途；此标签不是隐私校验，也不会自动筛字段。导出仍是完整本地工作包，保留 schema 额外字段与本机备注；**不能直接视为已审查的公开发布数据**。站点公开发布需另行构造并审核白名单快照；登录 cookie、Authorization、API key、账号认证信息与无关联系方式不应加入任何研究发布包。私有仓库不自动证明 Pages 部署私有。公开内容访问参数按可复访需要保留，不能一刀切删除。

## 本机工作记录

账号抽屉支持本机状态与备注，自动存入 `localStorage`（键名 `zaizai-x-research-local-review-v1`）。它们不会覆写快照的 `verificationStatus`，不会提交到 GitHub，也不构成新证据。“已复核”仅为工作状态。

站点、浏览器、隐私模式不同，存储互不共享；`file://` 的存储可用性由浏览器决定。存储失败会提示导出。首次在新设备打开时没有旧备注。

“导出工作记录”生成独立 JSON 包：

```json
{
  "schemaVersion": 1,
  "exportedAt": "ISO 时间",
  "researchData": {},
  "localReview": {
    "某个已有账号UID": {"status": "需补证", "note": "下一项核验", "updatedAt": "保存时间"}
  }
}
```

导入接受原始研究数据对象，或上述 `schemaVersion: 1` 导出包。限制为 8 MB、最多 6 万条顶层记录、单列表最多 5 万条、单文字最多 10 万字符、嵌套最多 16 层、本机备注每条最多 1 万字符。拒绝无效类型、重复主键、保留字段和危险对象结构；无效导入不替换当前快照。

导入数据仅在当前页面会话有效，刷新重新读取 `data.js`。同 UID 已有本机备注优先保留；不属于该快照的导入备注会被忽略。候选发生同 ID 不同内容冲突时另存副本。发布到 GitHub 前应人工核对并移除不适合公开的工作备注，页面不会自动上传。

## 交互与可访问性

- 总览、账号池、内容地图、事件证据、方法迭代五个工作区。
- 内容地图支持逐账号、跨账号对象交集、逐卡三种阅读方式，可按初始/扩展批次、宽概念族、触发文字分类、操作性资格与槽位交叉筛选。
- 全文搜索；账号按平台、来源类目、快照状态、本机状态、粉丝范围组合筛选；表头排序和每页 40 条分页。
- 未知数值排序始终在后，设定数值区间时排除未知。
- 点击账号查看原始字段、链接和证据；事件与证据双向回到账号档案。
- 账号详情直接展示每次原平台轻读：最近记录默认展开，历史记录折叠；卡片按来源行序显示标题、原始点赞、发布日期原文或缺失、原帖链接及读取范围。没有固定“6张”的界面截断；新增数据按实际记录数显示。
- 使用原生按钮、链接、表格与对话框；有跳至主内容、可见键盘焦点、`Escape` 关闭抽屉、读屏状态提示、减少动画偏好支持。
- 事件和证据分别可通过 `#evidence/event/事件ID`、`#evidence/证据ID` 定位；ID 使用 URL 编码。

## 检查

无需安装依赖，运行：

```sh
node --check app.js
node --check core.js
node tests/core.test.cjs
node tests/audit-02.test.cjs
```

测试用例使用明确的合成夹具，只用于检查数据边界、平台分开统计、未知值、导入导出、链接限制与安全文本处理，不进入页面数据。

`tests/browser-smoke.cjs` 与 `tests/artifacts/` 仅为初版历史测试资料，不用于本轮验收，不应随研究交付包发布。当前回归只运行纯 Node 检查；界面由根任务统一使用已授权 CUA 验收。历史截图含合成夹具，不能证明本轮真实数据界面已验收。测试不验证外部来源事实；平台定义、更新时点、评论采样范围等限制仍由研究快照如实提供。

“事件与证据”页顶部及账号档案中现在提供同账号 T/C 局部对照。两侧分别展示日期原文、媒体时长、互动原值、正文标签、采样观察与研究者解释；展开“默认窗口评论”可阅读原始行序和本帖匿名别名。T/C 是观察配对标签，尚未控制形式、曝光、日期及商业因素。评论数不代表独立人数，播放位置不代表观看时长。

深读源文件由 `../pipeline/deep-adapter.cjs` 可选接入；更新真实输入后重跑 `../pipeline/build-snapshot.cjs`，会同时更新多文件站点和 `standalone.html`。单文件版可下载后双击在本机浏览器打开；无需联网取数。本站未自动生成情绪趋势，未公开部署。

## 继续下一期：保留历史，而非覆盖旧观察

1. **新快照：** 先点击“导出 JSON”保留当前工作包，再导入新的 snapshot.json。导入只切换当前视图，不自动把不同日期、窗口或平台相加。导出文件名包含完整时间，不再只按当天命名。刷新会恢复发布快照；导入内容不作为浏览器永久存储。
2. **同账号复访：** 原始采集层继续使用同平台 publicId，新增观察 id 和 observedAt；保留旧记录，不改旧 id 的内容。轻读原生文件可追加记录，账号档案保留多次历史，冻结槽位状态只用最近一次。深读同一 T/C 角色有多次记录时全部展示，不自动挑高赞。别名仍仅帖内有效。
3. **跨期归档：** 每次管道构建将旧、新快照写入 snapshots/，名称含观察时点和内容哈希。已存在相同归档不会覆盖；相同日期不同内容会另存。用户可导入任一归档回看。本次 GitHub 交付保留分阶段原始输入，不附本轮反复重建的中间快照重复副本；这些副本仍留本地。跨期统计比较尚未自动实现，不能把横截面误当增长。
4. **候选分类：** 在“事件与证据”的“本机事件候选分类”展开表单，可手动新建、修改分类/情绪假设/触发/阶段/证据 ID。保存保留上一版本；记录是本机待核命题，不会改写原始证据或宣布趋势。导入同 ID 不同内容时保存冲突副本。导出包包含 localCandidates 和修订历史。

本机复核备注与候选使用 localStorage；不跨设备自动同步、不自动写 GitHub。导入时已有本机账号备注优先保留，候选冲突另存；需要采纳另一份备注可手动修改。本机空间不可用时页面提示导出。候选中引用的旧证据 ID 在新快照可能缺失，应回对应快照复核，不能由同名补关联。

## 模型评论编码附件

方法页与证据页提供可展开模型编码附件。逐批保留代码本、遮蔽初码、语境复核和原始记录链接；汇总保留核心/资格诊断分母。不同批次未施测的新代码保持“未施测”，不补零。模型审计不是人工双盲，默认评论窗口不是代表性受众样本；多标签次数不是人数或情绪强度。

## 标题级内容地图

管道自动优先读取 `card-map-v2.json`，不存在时使用 `card-map-v1.json`，均不存在时展示空态。`content-map-adapter.cjs` 校验上游文件 SHA-256，再用面板槽位、平台账号 ID、笔记 ID、卡片原始行序、完整标题、读取时间逐项匹配原平台卡片证据。失配时构建失败；不按同名猜配。完整分类原稿、版本、输入哈希、原卡片证据 ID 均保留在 `data.js` 所含对象的 `contentMap` 中，离线生成的 `snapshot.json` 包含同一数据。

本页把三层交集分开：精确原题同词、显式对象规范化/近义归一、较宽的临时内容概念族。前两层可展开查看各账号的原题与原帖链接，概念族只作筛选。这些交集都不证明同一现实事件、共同情绪或初主升；不按点赞或预期机会排序。分类只读标题，实际视频动作未施测，未知和日期缺失保留。

初始面板与后增覆盖面板分别显示。扩展是在已知初始矩阵之后选择，不是独立复测或随机市场样本。主页首 6 条可见非置顶卡不等于严格最近 6 条；空槽不补造内容。`qualified` 只表示公开自填女性＋个人呈现的操作性入组，不表示实名或目标女性受众已确认。

新增对象族没有回编旧批时，不能直接将两批标签数当趋势变化。原始编码版本与施测范围可在页首展开；映射层不增加原平台证据数量。回归命令：`node ../pipeline/content-map-adapter.test.cjs`。

## 深读扩展、外部横查与候选队列

管道读取 `deep-observations.json`、`deep-extension-observations.json`、`deep-crosscheck-observations.json`，逐文件保留原稿及哈希，再统一检查观察 ID 与来源关联。T/C 为观察配对标签；D 为诊断用途，可能是资格诊断或已符合操作性资格账号的事件定位诊断；X 为面板外横查。X 身份保存在证据的 `externalIdentity`，不增加账号池或冻结面板分母，不冒充核心样本。

无独立标题时原始 `title` 仍为空，界面以正文摘录作导航并明确标注。已识别的采集模板错误只添加 `correction`，保留原始 `scope` 可审计。搜索 12 个 DOM 结果位中的建议模块与 11 张笔记卡分开，不将建议词算独立帖子。官方日期核查只提供事件时间或指代锚点，不证明帖子内容真实、平台传播或情绪因果。

`comment-coding-latest-summary.json` 的 `sourceArtifacts` 决定接入哪些编码批次，自动核对哈希与逐条原评论。不同代码本、批次勘误、未施测标签和核心/诊断/外部三组分母保留；当前合并版不覆盖旧代码本。

`event-candidates.json` 是人工研究核查队列。管道把明确 `slotIds` 与 `noteIds` 链接到已存原帖和官方核查记录，完整候选原稿另存，不用同名猜关联。候选顺序不是热度、情绪强度或爆量概率排行；本轮没有候选被验证为初主升。核查队列可在界面展开支持、反证、替代解释、下一步与原帖来源。新增候选需更新独立文件，界面本机候选功能只保存你自己的修订。

仓库布局为 `docs/research/explorer/`、`docs/research/pipeline/`、`docs/research/data/x-model-2026-10-05/` 时，可从仓库根目录运行 `node docs/research/pipeline/build-snapshot.cjs`。`paths.cjs` 自动识别仓库及本工作区布局；也可传 `--research-dir` 与 `--output-dir`。这是离线复建，不会抓取网页或写入 GitHub。

界面平台和状态用中文；可解析的 ISO 读取时间显示北京时间，并在悬停提示中保留原值。来源“昨天”“3天前”等日期原文不自动换算。类目数排除“全部”入口，后者另列。

