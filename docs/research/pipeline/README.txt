X 研究快照导入管道 V0.1

运行环境：Node.js 标准库，无安装依赖、无网络请求、无浏览器控制。

在 GitHub 仓库根目录运行：
  node docs/research/pipeline/build-snapshot.cjs
  读取 docs/research/data/x-model-2026-10-05/，重建 docs/research/explorer/。
  paths.cjs 同时兼容开发工作区的 work/zaizai-x-model/{pipeline,site} 布局。
  --research-dir 和 --output-dir 的相对路径相对于命令当前工作目录解析，不是脚本文件夹。
  --output-dir 必须已有 index.html/styles.css/core.js/app.js 及 presence-data.js/presence-core.js/presence-view.js，不接受缺静态壳的空目录。

旧研究10套与新增账号感知/传输2套离线回归（仓库根目录运行）：
  node docs/research/pipeline/build-snapshot.test.cjs
  node docs/research/pipeline/native-adapter.test.cjs
  node docs/research/pipeline/deep-adapter.test.cjs
  node docs/research/pipeline/iteration.test.cjs
  node docs/research/pipeline/standalone.test.cjs
  node docs/research/pipeline/content-map-adapter.test.cjs
  node docs/research/pipeline/research-attachments.test.cjs
  node docs/research/explorer/tests/core.test.cjs
  node docs/research/explorer/tests/audit-02.test.cjs
  node docs/research/explorer/tests/native-readings.test.cjs
  node docs/research/pipeline/presence.test.cjs
  node docs/research/pipeline/presence-package.test.cjs
  不运行历史 browser-smoke.cjs；GUI 由根任务统一通过授权 CUA 验收。

新增独立账号感知批次（不把本轮48账号观察并入旧研究统计）：
  node docs/research/pipeline/build-presence.cjs
  node docs/research/pipeline/make-standalone.cjs
  node docs/research/pipeline/make-presence-package.cjs
  输入 docs/research/data/account-presence-2026-10-05/manifest.json 与 raw/presence-*.json。
  输出 presence-snapshot.json / presence-chunks.json / 有序presence-data*.js / presence-build-report.json；旧 data.js 与 snapshot.json 不变。
  开发工作区命令前缀为 work/zaizai-x-model/pipeline/。
  --presence-dir 与 --output-dir 可指定输入/输出，均按命令当前工作目录解析。
  实际采集schema按首条raw适配，原始sourceFiles与SHA256完整保留；未知格式报错不忽略。
  页面 #presence 独立导入/导出本轮JSON；固定48身份、原序与未读槽保留，缺字段不冒称已读0或采样完成。
  实际未保存的截图引用保持缺失，部分卡标题标DOM全文且可见性未核；不由标题补造封面。

开发工作区输入（只读；仓库中保留相同文件名及 raw/ 层级，根目录改为 docs/research/data/x-model-2026-10-05）：
  research/x-model-v01-2026-10-05/raw/xhs-all-01.json
  research/x-model-v01-2026-10-05/raw/xhs-category-sweep-01.json
  research/x-model-v01-2026-10-05/raw/dy-all-01.json
  research/x-model-v01-2026-10-05/raw/dy-category-sweep-01.json
  research/x-model-v01-2026-10-05/panel-xhs-frozen.json（存在时接入）
  research/x-model-v01-2026-10-05/panel-dy-frozen.json（存在时接入）

输出（生成文件，不手改）：
  work/zaizai-x-model/site/data.js
  work/zaizai-x-model/site/snapshot.json
  work/zaizai-x-model/site/build-report.json
  work/zaizai-x-model/site/standalone.html（资源与当前数据内嵌，可直接单文件打开）

核心规则：
1. 平台 + publicId 去重；publicId是供应商展示的原平台公开标识，原生稳定身份仍待核。
   抖音 providerRow 含变化行号前缀，只作来源定位；不拆成推测稳定ID。
2. 账号展示最近有效记录。所有原行、原列名、筛选、排序、读取时间与行序保存在
   account.provenance；完整原输入和SHA256保存在sourceBatches。重复来源不抛弃。
3. 带audit的3个小红书试验/过渡批次不入池、不作证据，仍留coverage、log、原输入。
   其rows为null（不适用），observedRows保留真实看到的10行。
4. 抖音只有全部20行+居家20行；另外28类 unavailable 且rows=null。未知不是0。
5. 笔记数/平均互动等原始字段不跨平台补齐；抖音notes7=null。
   w/万等显示数仅换算供筛选，标记约数，不算增长率，不修正可疑极大值。
6. provider_row 是真实供应商记录，不是原生帖子或评论。初始events为空。
   不能由候选账号数、互动或女性筛选推断市场规模、女性受众或初主升。
7. 固定面板只读取已冻结文件。校验冻结文件所依赖的原输入SHA256，按公开ID和
   来源位置对应原槽位。完整冻结文件保留在panels；不因后续访问失败替换样本。
   原生状态尚未接入时，attempted/qualified等保持null，不用冻结前pending假装当前状态。

原生读取扩展：
  可选路径为research/x-model-v01-2026-10-05/native-observations.json。
  已约定schema：{schemaVersion:1, observations:[{id,slotId,platform,publicId,observedAt,
  sourceUrl,identity,coverage,posts,interpretation,...}]}。完整输入保存在nativeSource。
  identity记录匹配与资格；coverage记录主页卡片范围；posts逐条保留原行序与原链接。
  全部按局部读取归类，不因6张卡片或detail字段存在就声称完整观看/评论已读。
  访问失败可identity:null、posts:[]、failure:{reason,...}，原槽位保留。
  未知schema版本、来源行重复、身份与槽位映射冲突等会明确失败，不猜字段。
  缺URL等可追溯性缺口形成显式validationWarnings，原始缺失不补写。
  buildSnapshot({nativeInput:null,deepInput:null})可显式构建仅供应商基线，供回归测试；CLI默认读取真实文件。
  native-adapter.cjs负责默认适配，buildSnapshot({nativeAdapter})可在schema明确后替换。
  原始链接（含小红书xsec访问参数）需保留；不收集Cookie、登录凭据或联系方式。

测试仅在Node中执行，没有截图或浏览器自动化。浏览器验收由根任务统一通过CUA完成。

只更新界面后可运行node work/zaizai-x-model/pipeline/make-standalone.cjs重新打包单文件。
多文件index.html需要同目录四个CSS/JS文件；standalone.html不需要服务器或相邻资源。
私有仓库存储与在线网站访问控制是两件事；本工具不部署、不修改仓库可见性。

局部深读（可选）：
  research/x-model-v01-2026-10-05/deep-observations.json
  格式 {schemaVersion:1,observations:[...]}；每条通过 platform + slotId 映射冻结账号。
  deep-adapter.cjs 保留完整 deepSource 和 rawDeepObservation；原帖生成为 post_sample，
  评论生成为 comment_sample，全部 scopeLimited=true，不能升级为完整观看或受众核验。
  T/C 为观察配对而非随机实验；正文/标签只做原样展示与文本提取，不自动判定商单、情绪或趋势。
  评论保持 sourceOrdinal、localAuthorAlias、日期/点赞/回复原文、图片标记、空文本。
  本帖匿名别名不能跨帖合并；统计 deepCommentRecords 是记录数，不是独立用户数。
  作者评论排除数量缺失时保持未知，build-report 分列已知合计与未知记录数。
  多次同角色深读全部保留，不自动选择最高点赞；未来重复读取会增加记录数，distinctPosts 另计。
  buildSnapshot({deepInput:null})仅关闭深读，原平台轻读仍可照常读取。
  离线回归：node pipeline/deep-adapter.test.cjs（从项目 work/zaizai-x-model 根目录）。

模型编码附件与扩展输入：
  默认优先读取 comment-coding-latest-summary.json；按 sourceArtifacts 的实际文件名和哈希读取 a/b/c/d 批次及各自代码本。
  缺少汇总时回退到 comment-coding-a-v2.json 或 comment-coding-a.json。显式 --coding 文件名可指定；--coding none 关闭。
  完整 raw、source hash 与逐条精确原评论关联保留。解释附件不新增原平台证据。未匹配记录显式标记。
  支持 panel-xhs-extension-frozen.json，其 sourceInputs 及 priorDesignInputs 分别校验；cohortKind/designTiming 保留。
  原生输入 native-observations.json、native-extension-observations.json、native-dy-observations.json 都为可选。
  每个文件和哈希保留在 nativeSources，合并后仅调用一次适配器；重复 id 报错，不静默去重覆盖。面板分母按 panelId 分开。

跨期与运行：
  node pipeline/build-snapshot.cjs
  node pipeline/build-snapshot.cjs --research-dir ../../../research/下一期真实目录
  node pipeline/build-snapshot.cjs --coding none
  可用 --output-dir 指定已含 index/styles/core/app 的完整站点目录；不是空输出目录。
  每次构建保留旧、新 snapshot.json 到 site/snapshots/（观察时点+内容哈希），相同归档不覆写。
  下一期应复制研究输入目录结构、更新真实数据与冻结规则；不要覆盖旧期原始文件。供应商表批次文件名/schema 按既定4个入口约定。
  buildSnapshot({nativeInput:null,deepInput:null,codingPath:null,contentMapPath:null,researchAttachments:null,candidatePath:null}) 为仅供应商基线。
  原生复访新增 id+observedAt，同一平台 publicId 保持；不要修改旧观察文本。若修正错误，用新观察说明修正关系。
  snapshot/standalone 是当前视图；历史档案只提供回读，不自动推算增长、初升或因果。

新增离线测试：node pipeline/iteration.test.cjs。

最终扩展：
  deep-observations、deep-extension-observations、deep-crosscheck-observations 三个可选文件一次合并，原文件和哈希保留。
  T/C为观察配对、D为诊断用途、X为面板外；X不加入账号池和固定面板。D不等于资格不明。
  comment-coding-latest-summary分开核心、资格/事件定位诊断及面板外分母；旧批新代码未施测不能补0。
  card-map-v2优先于v1，逐条匹配来源卡片，精确同词/归一对象/宽概念族三层分开。
  crosscheck-flashstep-search保留11卡+1建议模块；event-anchor-audit提供官方日期锚点，不证明情绪因果。
  event-candidates是核查队列，按slotIds和noteIds显式关联，不自动宣布初主升。
  构建在本机生成 snapshots/历史归档；本次GH包不带同期中间重建的重复副本，原分阶段数据仍保留。
  GitHub完整两轮入口：下载仓库ZIP→解压→docs/research/explorer/index.html；所有数据块须保留。
  新增 presence-standalone.zip→解压→双击presence-standalone.html，仅含本轮账号感知。
  旧standalone.zip保留为历史包，不含本轮增量；完整合并单文件仍可本地构建，未公开在线部署。

账号感知独立迭代与小文件传输：
  node docs/research/pipeline/build-presence.cjs
  node docs/research/pipeline/make-standalone.cjs
  node docs/research/pipeline/make-presence-package.cjs
  node --test docs/research/pipeline/presence.test.cjs docs/research/pipeline/standalone.test.cjs docs/research/pipeline/presence-package.test.cjs
  分块manifest列出的classic scripts顺序执行，无fetch、无服务器、无外部依赖；JSON无损拼合后才初始化页面。
  presence-snapshot.json只用于本地导出/重建检验，远端不再传重复副本；旧data.js不因新增本轮数据重传。
