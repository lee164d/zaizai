# 搜寻 V1 本地运行说明

本仓库提供 [搜寻模块 V1](research/SEARCH_MODULE.md)、[完整 Skill](../.agents/skills/zaizai-comment-core-search/SKILL.md)、[Q&A](QA.md)和 Node.js 标准库辅助脚本。按当前工具文档操作右侧原生前台。仓库默认值是准备新一轮的起点，实时状态由本地配置和 session 提供。

## 现有工作区

先读指向当轮的 `search-current.json`、session、账本、评论库和使用中的协议。V1 配置可以在当前授权下更新，保留已结束窗口、证据和历史记录。明确切到新一期时，按 V1 新建本期记录。恢复同一期时，从它的证据和进度继续。

现有配置采用原 `zaizai-search-current-v1` 文件结构。迁移时以本轮授权为准，核 `search_mode`、市场、入口、原发与赞门、评论深度、窗口及授权，再让配置与 session 的 `instruction_revision` 对齐。将 `paths.market`、`paths.search_module`、`paths.qa` 和 `paths.test_card` 指到已读的实际文件。历史配置缺 `paths.search_module` 时，预检可发现同一检出下的正式 V1 并绑定指纹。已建立的本地记录仍通过自己的配置指针读取。

## 每日独立开工

用本轮唯一名称建立空状态，例如 `node tools/init-comment-search.cjs --run 20261212-xhs-01`。输出在 `outputs/search-20261212-xhs-01/`。继续同一轮用它的配置，核对 session、阶段和截止时间。新一天重新建轮，不顺延授权，不改旧账本。在当前委托明确要做两路时，分路记首次发现，共用本轮查重。

查当前和历史用 `node .agents/skills/zaizai-comment-core-search/scripts/check-source.cjs --runs <outputs绝对路径> --id 6b1bc6ac000000000c00e88f`。只读下一级目录中 search-current.json 指向的目录内账本，按实际文件去重。分散目录可追加多个 `--runs`，单份或未配置的另加 `--ledger <账本绝对路径>`。多账本报告各自文件和命中数。缺文件或无法解析先记录查重缺口，按有依据的范围继续。兼容原 JSON、逐行 NDJSON 和 JSONL。顶层原帖链接和声明的作品 ID 可命中，主页预览、嵌套链接和昵称仅作提示。检查命中记录的去留、账号和事件，未打开、受阻及已审分开。换平台或换剪辑仍需核对是否同一件事。

## 旧格式初始化（兼容）

安装 Node.js，读 Skill 和正式 V1 后建立空本地状态。

```text
node tools/init-comment-search.cjs
```

脚本建立空账本、空评论库、未开工 session、配置和连续性说明。已有任一目标状态时保留旧数据。初始窗口为空，阶段为 `paused_not_started`，所有用户账号操作开关关闭。默认市场样本、评论深度和正式作者门槛见 [config/comment-search-defaults.json](../config/comment-search-defaults.json)。入口默认为未选，偶像、指定梗和其他专项由本轮任务选择。旧指定梗口径可保留于所属轮次的设置。

开工时核本轮授权，同步配置和 session 的阶段、有效窗口与版本记号。任何关注、点赞或生图按当前授权处理。用户明确授权无截止时，用 `window.unbounded:true`、`end_utc:null`，在 `authorization.duration_mode` 写 `unbounded`，保存实际指令到 `latest_instruction` 并列入 `latest_user_rules`。其余按当期固定起止运行。

## 开始、恢复与校准

先完整理解 GitHub 项目入口、模块、Skill、Q&A、当轮配置和适用的参考。预检输出读取至末尾。

```text
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs inspect --config <当前配置绝对路径>
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs ack --config <当前配置绝对路径> --understanding <本轮实际理解JSON绝对路径> --receipt <outputs下新receipt文件绝对路径> --invocation <本次唯一标识>
node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs verify --config <当前配置绝对路径> --receipt <同一文件> --invocation <同一标识>
```

理解JSON填写 `full_skill_read:true`、`qa_read:true`、实际 `fingerprint`、`end_marker`。再用本轮实际内容填写 `root_and_audience`、`effective_gates`、`comment_promotion`、`like_scope`、`window_and_next_step` 和 `browser_qa`。在窗口与下一步里写清入口能交付什么对象、下一动作检验什么。规则或指纹变化时读新文本。预检检查文件、期限和回执的一致性，实际语义与浏览结果由当步核验。

原始截图、完整浏览日志、音视频、本地主控状态、账号授权和在途窗口留在本地。跨环境绑定实际角色参照，按 [已确认视觉材料](characters/APPROVED_REFERENCES_20261115.md) 核对身份与姿态。 [早期 Skill 封装研究](research/skill-authoring-20261107/RESEARCH.md)

暂停用 `node .agents/skills/zaizai-comment-core-search/scripts/preflight.cjs pause --config <当前配置绝对路径>`，已交付收尾用同一命令把 `pause` 换成 `close`。两者仅写该轮 session，清空当前回执指针，保留历史、截止和账本，配置阶段仍表示原计划。暂停后恢复要在原授权内同步状态，再 inspect、ack、verify。已关闭的轮次不能恢复为搜寻。

回执名称必须是新文件。暂停时生成的回执只能留档，恢复时以本次登记的最新回执核验。历史账本根级的 `url / link / href / u` 支持按作品链接查重。`source` 有时指向上一跳，仅当链接与本行作品 ID 一致时计入。查到记录须再看当时是预览、拦截或实开。

## 轮末交付

在本轮输出目录随搜寻保存证据文件，并用节点编号把账本、原帖画面和评论连起来。到截止时按[轮末固定步骤](research/SEARCH_MODULE.md#search-timeline-closeout)用已存材料审计并导出一张时间线图，与本轮报告放在一起。报告保留原帖链接及证据索引。

### 从已选节点直接出图

新版 JSON 账本的 `sources` 里，给要上图的原帖加 `timeline`。已有信息沿用原字段，缺评论写本轮停在哪一步。以下仅示范字段，填写本次实读内容和真实来源。

```json
{
  "sources": {
    "X1": {
      "observed_at": "2026-12-12T09:48:00+08:00",
      "via": "01 芭比小郭",
      "url": "https://www.xiaohongshu.com/explore/6b1bc6ac000000000c00e88f",
      "observed": "临考求招，递出一把透明尺。",
      "decision": "留共同截止日，换景先检查会不会只像教技巧。",
      "timeline": {
        "frame": "frames/exam.jpg",
        "at": "00:06",
        "comment": "十条根评和十条回复中有四个疑问项，同文解释仅来自两人。"
      }
    }
  }
}
```

运行 `node tools/export-search-timeline.cjs <ledger.json路径> review.svg`。按查阅时间排成一张本地可点的 SVG，放在账本旁边。节点画面用同目录或下级目录的 PNG / JPEG。只给可直接用路径访问的 HTTPS 原页，图中链接不带查询参数和片段。图里嵌入截图，留作内部复核。重导要换文件名。旧账本原样保存，手工复盘同样适用。

本地检查用 `node --test tools/daily-search.test.cjs`。会话文件须归属本轮配置所在目录或其下级。脚本只校验记录和顺序，不联网查证。交付前点测链接、缩看全图，分开看手机可读性和原帧细节。
