# 前沿模型视频制作能力现状

**2026-10-12｜V0.1.1｜以 Claude Opus 5.5 的公开作品为主，持续更新**

当前公开作品已展示出完整音乐短片、风格化角色动画、程序化毛绒角色、实时三维世界和商业动效的制作能力。最有价值的进步，是语言模型可以把创意转成可编辑的程序，调动图像、音频、三维和剪辑工具，并反复检查输出。漂亮成片的来源差异很大：有的像素由代码绘制，有的动画依赖高质量静帧或现成模型，有的最终镜头来自 Seedance 等视频模型。

对在在，值得采用的是**稳定角色资产、明确动作与接触、共用时间轴、可重复渲染和逐层验收**。程序动画不必停留在 PPT 效果；但一个高赞演示也不能证明它已经能稳定制作身份准确、猫体正确、交互可信的在在。本文是公开能力与工具链的观察记录，不是模型总排名、市场有效性验证或新增角色规范。

制作路线与验收以[视频工作流](VIDEO_WORKFLOW.md)为入口；角色与真实性以[AGENTS](../../AGENTS.md)为准。本文保存外部案例及其技术含义。逐条浏览见[中文案例索引](FRONTIER_VIDEO_CASEBOOK.md)，事实与版本见[案例数据](data/frontier-video-cases.json)，具体可复用模块见[模块数据](data/frontier-video-modules.json)。

## 1 观察范围与证据口径

累计观察范围为 2026-09-25—10-12（UTC）的 X 作品与工程，另保留 9 月 23—24 日有源码或重要公开互动的发布初期案例，以及明确标注的更早方法材料；报告日期使用上海时间。入口包括作者原帖、评论、个人网站、公开工程与作品合集；合集只负责发现线索。高传播成片和可读源码的工程分别取样，避免只研究能开源的作品，或只研究获赞的作品。

每项事实分别记录以下证据，不能用一个总分互相替代：

| 证据 | 能说明什么 | 边界 |
|---|---|---|
| X 原站计数 | 在观察时产生的浏览、赞、转发、收藏和回复 | 浏览不是独立观众；不能证明留存、商业回报或制作难度 |
| 大账号公开引用、回复、转发 | 作品确实获得该账号公开关注 | 不能证明未公开的观看；也不是技术认证 |
| 作者制作披露 | 作者报告的工具、素材、人工参与和耗时 | 提示词描述的是要求；不自动证明每个要求被执行 |
| 实际源码和固定提交 | 该版本实现了哪些绘制、动画、音频与导出模块 | 不能独立证明全部代码由某模型编写，也未必是原帖当日版本 |
| 分段画面观察 | 具体造型、构图、材质和对应关系 | 不冒充完整正常速度盲评或独立听觉评价 |

本轮静态读取公开代码，未运行陌生仓库或独立重制全部作品。原站播放不稳定、只获得镜像或尚需登录的项，保留状态，不补造结论。样本包含成功作品、工程和反例，但受作者公开意愿、传播筛选与检索可见性影响，不能据此估算典型成功率。

累计资料库共 **47 条作品、工程、对照或方法记录**，分为 23 条主要作品、13 条工程参考、8 条对照与反证、3 条方法历史。19 条含静态源码或代码文档核查，18 条含原站可见计数；两组有重叠，不代表 19 次独立复现或 47 部完整审看的影片。另保留 19 条职业回应与实务评估记录、4 组可复用工程模块。发现入口覆盖 X、作者网站、GitHub 和公开职业评论；这是一份目的性样本，不是全网普查或传播榜单。

本轮仍有以下缺口，按要求记录并跳过：部分 X 转发记录未能在原站解析，只保留存档线索；Lemomo 在线画廊加载失败，只有固定源码与制作说明；Mary Poplin 的公开文字可读，但嵌入媒体不可用、评论需要登录；Plush Frog 与多部高传播影片没有公开原始工程；[Le Dev 的新说唱短片](https://x.com/ledevultime/status/2108470772167815293)把完整流程留在付费课程里，未补查其省略的工具。没有为补齐这些缺口新增登录、付费、权限或执行陌生软件。

## 2 高传播作品实际使用了什么

下表保留初次核查的 X 原站计数快照；增量快照以案例 JSON 中的时间为准，数字会继续变化。为便于阅读，浏览量作近似显示；精确计数、观察时间与证据状态保存在案例数据。各行不是同条件竞赛。

| 作品与原帖 | 本轮原站表现 | 已知工作流 | 对能力的实际含义 |
|---|---:|---|---|
| [The Clodyssey，anabology](https://x.com/anabology/status/2105325733312884869) | 619 万浏览，9,102 赞 | 完整音乐视频；作者明确新作人工参与更多，音乐为 Suno、Claude 与作者协作 | 支持长片整合与传播能力，不能称所有音画均由代码生成 |
| [Donald 的 Claude Pop 改编](https://x.com/donaldjewkes/status/2102801274173587569) | 394 万浏览，11,068 赞 | 约 5 分钟口述 brief，作者称代理运行 12 小时；可访问 SD2.5、ElevenLabs、参考库与工程 | 单次用户输入可以启动长制作过程；工具权限不等于已核验逐项 API 调用 |
| [同题 showreel，kirill sh](https://x.com/shneural/status/2103151003272962130) | 188 万浏览，6,784 赞 | Skia Python 绘制二维，Blender 脚本绘制三维，Python 编排预装采样音源 | 展示一次同提示词的动效对照；两者运行时间不同，不是等预算总排名 |
| [Tidewater，Dan Greenheck](https://x.com/dangreenheck/status/2102878170089169235) | 89.3 万浏览，5,865 赞 | 原生 WebGPU、海洋与天空 shader、现成环境及人物资产、已有动作；有公开源码 | 实时三维世界可由代理深度搭建；角色与物料复用仍很重要 |
| [五分钟纪录短片，Gavin Purcell](https://x.com/gavinpurcell/status/2103304514329854102) | 90.9 万浏览，4,272 赞 | Runway MCP 调用镜头与音频工具，作者两轮意见后完成；这是后续长片之前的独立作品 | 展示代理组织镜头、讲述与剪辑的能力；不能把后续作品的成本与工具倒填到此片 |
| [All the Way Here，John Knopf](https://x.com/johnknopf/status/2103698854399099057) | 76.7 万浏览，3,127 赞 | 作者线程称每帧由代码用文字绘制；人发现首版走调后改用 ElevenLabs 演唱 | 代码视觉与专用音频工具可以形成统一作品，人的听觉验收仍是关键 |
| [Austerlitz，Winter](https://x.com/WinterArc2125/status/2103116235009347650) | 64.4 万浏览，2,641 赞 | Canvas 角色图集、WebGL 地形与镜头，程序音乐／音效，离线 Kokoro 旁白 | 少量角色姿态与统一场景可以支撑完整影片；属于 9 月 24 日的早期补充案例 |
| [We Didn’t Start the Scaling，Domenic](https://x.com/domenic/status/2103846928027160609) | 57.1 万浏览，1,560 赞 | 日漫版本用 Anima 静帧，再由代码裁切、编排和动画化；首发回复称其他五种用 canvas，后续 K-pop 版增加生成舞蹈视频 | 高质量角色资产与代码运动可以分工；初版原帖与后续专辑版本须分开 |
| [复古动画，A.I.Warper](https://x.com/AIWarper/status/2106466745661980904) | 53.9 万浏览，4,143 赞 | Opus＋Blender MCP 白膜 → Seedance 2.5 → Resolve Studio／Fusion | 与本项目预演路线直接相似；生成视频承担最终视觉，白膜承担运动关系 |
| [代码短片，Matt Shumer](https://x.com/mattshumer_/status/2103928105320763818) | 11.4 万浏览，1,296 赞 | 作者称全代码、少量句子启动；本轮见夜间女孩与钢琴的简化插画画面 | 支持可观看的角色短片尝试；未取得原始工程，不指定具体渲染库 |
| [Tessel，Leon Lin](https://x.com/LexnLin/status/2104148233106723099) | 9.8 万浏览，1,340 赞 | React／Remotion、Python 合成音乐与音效、60fps、统一时间表、子帧运动模糊、FFmpeg | 音画同步和导出可以被工程化；作者仍承认音效搭配有改进空间 |
| [SPARK，Shikhar](https://x.com/xikhar/status/2105315982525014067) | 7.3 万浏览，829 赞 | 作者称 Opus 在 Blender 中制作，代码绘制材质并生成音效 | 机械角色、材质、灯光与特效能构成统一风格；未取得原始 .blend |
| [Claude’s day off，Ishu Agrawal](https://x.com/ishuagra02/status/2107488996490166538) | 7.5 万浏览，1,382 赞 | 作者称参考驱动的代码动画，未用 Blender 或视频生成模型；JavaScript 的说法带保留，原始电影工程未公开审计 | 连贯世界、摄影与角色气质值得参考；不能由后继 skill 反推本片的全部实现 |
| [程序化动物，Majid](https://x.com/majidmanzarpour/status/2105723245722812598) | 原站显示 2 万浏览，311 赞 | WebGL 动物形体、四足 rig、区域毛流及有状态动画，有公开源码 | 比毛绒外观更接近猫体问题，但在在身份与舞姿仍需独立校准 |
| [Plush Frog，NinjaCodex](https://x.com/N1njaCodex/status/2106535130550472707) | 6,230 浏览，133 赞 | 浏览器毛绒角色交互；作者描述 WebGPU 与软体／毛发规格，原始源码未取得 | 是材质与柔软感参考；高质感、复杂规格和高传播是不同结论 |

### 公开大账号与专业回应

[Elon 的 Clodyssey 引用帖](https://x.com/elonmusk/status/2106685209085202535)本轮约 582 万浏览、16,361 赞。他也在[较早回复](https://x.com/elonmusk/status/2105338968329884044)中明确更喜欢前作，同时认为新作仍令人印象深刻。这说明他的回应具有比较和偏好，不宜简单概括为逢作品必鼓励。引用帖与原帖的浏览不能相加当作独立受众；对 AI、奇点等题材的兴趣，也可能参与传播，不能把全部流量归因于动画技术。

[Claude Code 工程师 Thariq](https://www.thariq.io/)在[公开引用](https://x.com/trq212/status/2102870353781641416)中指出，所谓一键作品背后有长提示词、skills、示例与 API keys；他在[下一条](https://x.com/trq212/status/2102870443321676043)仍称赞成片。专业回应同时支持结果的吸引力与环境准备的重要性，而不是否定模型能力。

[Addy Osmani 的浏览器讲解](https://x.com/addyosmani/status/2103009037164110327)使用自己的文章，由模型写 JavaScript 绘制动画帧。他具有长期浏览器工程经历，但[本人履历](https://addyosmani.com/bio/)显示当前已加入 Anthropic，不能作为无厂商关联的独立评价。精确渲染器、原始工程和耗时尚未公开核实。

对成片的职业评价里，[Mary Poplin 对 Gavin 五分钟初版的公开转发](https://www.linkedin.com/posts/marypoplin_i-would-tighten-the-edit-up-only-a-little-activity-7509271416052269057-_Nzc)最具体：她认为经过少量人工调整后，多数普通观众可能接受其专业完成度；具体调整包括收紧几个片段的开头、修正手指异常慢动作并调整背景音乐。她的 VFX、合成与后期经验可由[Boris FX 雇主访谈](https://borisfx.com/news/ask-the-artist-mary-poplin-senior-product-specialist/)核对；这是一位专业人士有条件的判断，不是盲测或全行业认证。她后来对另一部《Present Company》的喜爱，应作为另一条回应记录。

公开评论也存在保留意见。[Leon Abboud 的同类 showreel 评论区](https://www.linkedin.com/posts/leonabboud_i-saw-people-on-x-saying-opus-55-could-do-activity-7510307547288014848-e8wN)中，设计及动画从业者 Haik Avanian、Todor Hlebarov 和 Rob Birnie 分别质疑表达目的、价格对标与模板化视觉。它们评价的是该条作品，不能移植为对 Winter、Plush Frog 或全部模型作品的否定。本轮通过公开文本读取这些评论，尚无逐条评论永久链接和原站登录核对，身份与证据边界见[职业回应数据](data/frontier-video-professional-reception.json)。

[Marcello Amora 的公开评论](https://www.linkedin.com/posts/nicolauattallah_this-is-getting-nuts-i-decided-to-test-activity-7510655886017830912-NtnZ)则报告 Opus／Fable 配合 AE、Premiere、DaVinci 和专用音画工具显著加速初剪、素材组织与声音处理，前期创意、选素材和后期精修仍耗时。这描述他自己的实践，不能归为该评论所回应影片的已核工具链。[Pixel8 的两个实际 brief](https://www.pixel8production.com/blog/opus-5-5-motion-graphics)也经过多版修订才达到团队要求；修订集中在可读性、构图、真实产品操作、转场与节奏。两者都有正常的商业利益，记录其具体经验比将其视为无条件背书更有用。

## 3 四种制作路线不能混为一种

| 路线 | 像素与运动来自哪里 | 代表 | 主要优势 | 主要代价 |
|---|---|---|---|---|
| 程序绘制与渲染 | Canvas、SVG、WebGL／WebGPU 或 Blender 执行代码 | Plush Frog、Ex Nihilo、墨韵、SPARK | 时序、参数和重渲染可控；适合明确风格及抽象运动 | 复杂角色造型、骨骼、毛流和表演仍需专门实现 |
| 现成资产配代码动画 | 图集、生成静帧、扫描模型或已有 rig；代码组织动作与镜头 | Domenic、Tidewater、Mankyu | 视觉上限可由资产提供，不必重新发明全部造型 | 身份、透视、遮挡与动作衔接要单独验收 |
| 白膜驱动视频生成 | Blender 固定空间和时序，视频模型补最终像素 | A.I.Warper | 精确预演可降低运动歧义，生成模型补材质和细节 | 生成式解释仍可能误解接触、照搬代理缺陷或改变身份 |
| 多工具完整制作 | 代理生成镜头、声音、图像，再编排剪辑与后期 | Donald、Gavin Purcell | 能完成更长且媒介丰富的成片 | 依赖外部模型、预算、上下文、失败处理与人工导演 |

同一作品可跨多条路线。讨论“纯代码”时，应同时回答：代码是否绘制最终像素、外部资产是否存在、音乐是否合成、是否调用视频生成，以及是否经过人修改。只回答第一项会掩盖其余成本。

## 4 可读源码揭示的质量来源

### 统一时间轴让音画同步可以反复修改

[Tessel 原工程](https://github.com/Leonxlnx/claude-launchvideo/tree/f0906e8629fa524c7cedc1ac959bf987005ee846)将 33 秒、60fps 与 120BPM 的视觉和音频 cue 放在同一时间定义中；Python 生成声音，Remotion 绘制画面，再由 FFmpeg 合并。源码还有基于运动速度的子帧采样和同步检查。不过同步脚本只检查三个窗口，不代表每个事件都经过全片验证。

[Ex Nihilo](https://justinperea.com/lab/ex-nihilo)的可读代码把鼓点事件表同时交给声音和视觉，具有可指定时刻的渲染与离线采样接口。[固定版本](https://github.com/ErwannRobin/ex-nihilo/blob/e87a5a56c3884b07a932408ff76990c47004995c/ex-nihilo.html)来自明确署名 Justin 的第三方拷贝仓库，本轮未取得原作者工程的逐字一致性校验；其中已有定时捕获接口。后来的网页 WebCodecs MP4 按钮由 fork 作者新增，不能追认成原作者当时就有的功能。

这解释了代码简版为何可以比连续淡入淡出更有节奏：动作、切镜、音效和停顿共用事件表，能精确改变提前量、落点和持续时间。BGM 给出时间网格，镜头仍需安排准备、运动、落稳与信息停留；每一拍都切换并不自动更好。

### 高质量资产承担造型，代码承担组织

[Domenic 的作者回复](https://x.com/domenic/status/2103971818717720842)明确说明，日漫人物是 Anima 静帧，Claude 管理、裁切并动画化；最初只有单张人物上下晃动，作者要求补跑步动作帧。当前公开源码的跑步使用三张姿态图循环，配合镜头、视差和卡拍剪辑。这里的日漫质感不是从一根骨架或低面几何自动长出来的。

该回复描述的是首发阶段。[当前作品页的版本记录](https://domenic.me/we-didnt-start-the-scaling/)显示，9 月 29 日 K-pop 2.0 版已加入生成舞蹈片段与 WebGL 编排，之后还加入 RVC 声线和竖版适配。不能把早期“其余五版用 canvas”推广为当前全部版本的素材清单，也不能把后来增加的工具倒填到首发日漫帖。

后续 K-pop 的[实际源码](https://github.com/domenic/domenic.me/blob/43b171f66faae3817a21299d635fd1ac57d93f18/src/we-didnt-start-the-scaling/assets/engine/k-pop.js#L3199)把生成舞蹈预处理为 WebP 图集，再按歌曲时间选帧，以 WebGL 纹理平面合成。动作来自生成片段，代码控制时序、站位、镜头和后期；浏览器逐帧渲染不等于动作本身由代码创造。这种方法可以研究为短片资产路线；迁移到在在时，若输入片段已有猫型错误，合成器不会自动修复。公开运行时也不等于完整资产生成过程已可复跑。

[Tidewater 的 CREDITS](https://github.com/dgreenheck/tidewater/blob/4811ba48d795197de5621985f404e765c0b7c0ef/CREDITS.md#L8)列出 Poly Haven 环境资产、Rocketbox 人物和已有动作、42 个 CC0 声音；云层方案还改编自版权持有者已有的 Sky Pro WebGPU，并在本仓库以 MIT 许可发布。源码中的蒙皮、动作混合、运动向量与后期共同改善连贯性。作者的图形经验与现成模块是环境的一部分。

### 少量姿态可以形成完整角色表演

[Winter 的固定源码](https://github.com/WinterArc21/Battle-of-Austerlitz-Film/blob/86dae32d20f0a0f2395e7dc8938846fd51e355a6/web/engine/sprites.js)显示，士兵和马先由 Canvas 绘成姿态图集，再作为二维面片进入 WebGL 地形。步行、奔跑与马步态使用循环帧，肢体由 IK 求解；队形路径、连续镜头与雾光形成整体运动。[旁白](https://github.com/WinterArc21/Battle-of-Austerlitz-Film/blob/86dae32d20f0a0f2395e7dc8938846fd51e355a6/tools/tts.py)使用离线 Kokoro，实际音频时长决定时间表，声音还按场景距离计算传播延迟。这是完整场景组织的实作，不是完整三维人物骨骼，也不证明近景猫舞姿已准确。

Lemomo 的《胖橘案卷》提供直接的猫型参考。[制作说明](https://github.com/lemomo-ai/lemo-opuscar/blob/a75e2b3384cded87955c8743b5a59db06ea491a8/styles/halftone-dossier/DEMO.md)与[角色源码](https://github.com/lemomo-ai/lemo-opuscar/blob/a75e2b3384cded87955c8743b5a59db06ea491a8/styles/halftone-dossier/demo/index.html#L199)分别保留坐、跑、趴、蜷的短腿猫轮廓，共用头部与表情控制；主体位置以 30fps 更新，线条刻意以 10fps 抖动。120BPM 的准备、冲击、落稳与停顿，给出具体的节奏组织。该片图像、音乐与音效均由程序生成，外部资源主要是字体。

同仓库《The Moon Can't Sleep》的[制作说明](https://github.com/lemomo-ai/lemo-opuscar/blob/a75e2b3384cded87955c8743b5a59db06ea491a8/styles/crayon-book/DEMO.md)采用另一套方法：人物按视角和姿态绘制，轮廓、填色与遮挡分层；蜡笔星星被水彩显现的过程承担剧情。音乐先行，以三拍子组织动作与留白。它使用 CC0 乐器采样和 Kokoro，公开记录换声音、修遮挡和修被子误读，不能套用前一片“无采样、无旁白”的描述，也不能称一次生成。

两片属于可读源码的角色参考，尚无已核验的 X 原帖传播数据。仓库 stars 不是影片观众数；当前源码也不能代替首发工程与全片正常速度审看。

最后一轮补查发现 Leon Lin 10 月 9 日发布的[30 秒纸艺风动画](https://x.com/LexnLin/status/2108567673890111948)。本轮可见彩色纸层隧道、层叠海浪与折纸形体；作者[明确称未用 skill](https://x.com/LexnLin/status/2108569692357161299)，[音乐披露](https://x.com/LexnLin/status/2108567676142629016)为 Kevin MacLeod 的既有 CC BY 4.0 曲目。该片仅约 3,855 浏览、107 赞，属于较新风格线索，尚非高传播成熟案例。没有公开渲染器或工程，不能由同一作者的旧 Tessel 推断其使用 Remotion，也不能把纸艺风画面视为实体纸拍摄或全部像素纯代码的证明。它提醒我们区分画风、既有音乐与实际制作机制，而不是看到好作品就寻找一套相同 skill。

同一作者的另一项[运动图形重建工程](https://github.com/Leonxlnx/motion-recreation/tree/0c9c37c784bee4923ecc56b8d5e8791420e06bee)归因于 Astra，与上述纸艺片和 Tessel 分开。其 Canvas／WebGL 场景使用测量关键帧、复用的图形轮廓和精确时刻绘帧；[离线脚本](https://github.com/Leonxlnx/motion-recreation/blob/0c9c37c784bee4923ecc56b8d5e8791420e06bee/tools/render.mjs)等待资源后逐帧输出 PNG，再用 FFmpeg 编码并合入既有音轨。公开清单列出 1,520 张纹理、约 8.63GB 的十包资产；本轮未下载这些纹理，不能独立鉴定每项素材内容。README 的 SSIM 0.977 是作者报告的特定检查点结果，不是当前全片的独立复测，更不是“人眼相似度 97.7%”。[NOTICE](https://github.com/Leonxlnx/motion-recreation/blob/0c9c37c784bee4923ecc56b8d5e8791420e06bee/NOTICE.md)明确未提供覆盖全仓的许可，来源署名也不等于授权复用。它作为工程参考说明：精确重建可依赖大量既有资产，不能把浏览器渲染统称为零素材的纯代码创造。

### 毛发和猫型需要独立的身体系统

[Majid 的程序化动物](https://github.com/majidmanzarpour/threejs-procedural-animals/blob/c95ae49346aa8e140a924376cec6cf0073d99512/src/species/cat/rig.js#L1)提供以家猫比例为基础的形体、四足骨骼、步态、十段尾巴，以及区域毛长和毛流。头颈接缝还通过[统一重叠区域的蒙皮权重](https://github.com/majidmanzarpour/threejs-procedural-animals/blob/c95ae49346aa8e140a924376cec6cf0073d99512/src/species/cat/regions.js#L73)处理，避免姿态改变时皮肤分离和毛根断层；这不只是毛发颜色或长度的渐变。身体要先可读，毛发再跟随表面与关节。该工程使用 WebGL／GLSL，不是即插即用的 WebGPU 在在资产。

本轮在[公开演示](https://majidmanzarpour.github.io/threejs-procedural-animals/)选择同一只橘猫，实际核对了完整四足站姿、坐姿末端，以及暂时关闭毛发表面后的骨骼显示：头颈与躯干连续，坐姿保留猫的身体结构。该观察支持其确有家猫形体系统，不是人形模型加猫头；它尚不证明连续高速运动、长毛、在在身份或指定舞姿已通过，在线部署也未与上述固定提交逐字匹配。

它的动物本体通过有状态的 `update(dt)` 推进；[演示的 seek](https://github.com/majidmanzarpour/threejs-procedural-animals/blob/c95ae49346aa8e140a924376cec6cf0073d99512/showcase/src/demo.js#L829)会重置镜头链和随机种子，再按固定步长重演。用于任意时刻渲染或子帧采样，需要保留重演机制或烘焙状态，不能直接把累积更新当作 `frame(t)`。

[Plush Frog 原帖](https://x.com/N1njaCodex/status/2106535130550472707)与[交互作品](https://claude.ai/artifact/2TuoziKbWZEbbkDs8s6Aux)呈现柔软、毛绒的角色外观与交互效果。公开 prompt 提出软体约束、毛根、毛流和光照要求；本轮未取得可审计的完整原始源码与会话日志，因此不能确认这些要求逐项如何实现。不能把 prompt 里的粒子数、shell 数量或成本要求直接写成已核验的实现参数，更不能将青蛙的软体结构直接套在猫的四足 rig 上。

### 整个镜头的统一比单独加特效更重要

[Ishu 的 video-by-reference 技能](https://github.com/ishuagrawal/skills/tree/63278582cf758794ad2f42aad015f8a88c6cbdca/skills/video-by-reference)把参考分析、可量化风格、故事、按媒介选引擎、确定性绘帧、音频、Chrome／FFmpeg 导出与检查组成一条链。它提供统一世界、共用 cue 与确定性绘帧的制作模板；本轮可查的[初始发布提交](https://github.com/ishuagrawal/skills/commit/507734fb681cf3a641609f6e7e54c133955e5d33)日期是 10 月 8 日，晚于[10 月 6 日的 Claude’s day off](https://x.com/ishuagra02/status/2107488996490166538)。这支持后继可复用方法的分析，仍不能证明该仓库就是那部片的完整原始工程。

[墨韵的固定源码](https://github.com/axtonliu/moyun/tree/eb488acf811122bb9a574d87fb148ffa42ed4c23)确实实现 WebGL2 流体、湿墨扩散、笔刷纸纹与 WebAudio 拨弦合成，画面和声音服务同一媒介。不过它以实时 `dt` 累积状态并使用随机数；[录制脚本](https://github.com/axtonliu/moyun/blob/eb488acf811122bb9a574d87fb148ffa42ed4c23/scripts/record.py#L30)通过 CDP 实时捕获画面、录制音频，再转为固定帧率，不是任意 `frame(t)` 的离线电影引擎。精确复用到卡拍制作时，必须另做状态控制。

### Plush Frog 与 Claude’s day off 的实际异同

| 对比项 | Plush Frog | Claude’s day off |
|---|---|---|
| 主要任务 | 单个毛绒角色的材质、柔软感和交互 | 约 69 秒多场景影片的世界、摄影和动作组织 |
| 画面质量来源 | 可观察毛绒轮廓、眼部高光和落地阴影；软体与毛发算法细节仍主要是公开规格 | 可观察暖光、环境层次和统一角色；作者称代码动画，对 JavaScript 的归因带保留，具体渲染器未定 |
| 公开工程证据 | 可操作 artifact，完整源码与制作日志缺失 | 作者披露及抽帧；后继参考制作 skill 已公开，原片工程缺失 |
| 可以借鉴 | 材质、毛流、接触阴影与柔软变形的目标 | 统一世界、摄影、动作和声音的整体设计 |
| 尚不能据此保证 | 猫体 rig、短爪范围和完整舞蹈 | 原片全部工具、精确成本，以及同方法必然复现其质量 |

两者都提示代码动画可以超越简单图形平移，但解决的是不同问题。在在不必先做完整物理毛球；应先有正确猫体与可读动作，再选择毛绒渲染或整体风格。上述比较来自公开披露和分段观察，未作两部作品的连续盲评。

### 检查器自身也需要验证

本次增量的具体依据见[Anatomy 工程条目](FRONTIER_VIDEO_CASEBOOK.md#工程参考)及[模块数据](data/frontier-video-modules.json)。它补充的工程启示是：检查动作时，除起止姿态外还需覆盖中间状态与反向边界；检查工具也要用已知违规和已知正常的样本反查。粗筛漏掉对象、浏览器错误未传递到退出状态，都可能产生“检查通过”的假象。

这不增加任何角色或市场验收标准，也不宣称已在在在上复现。Anatomy 的机械图解用途与未核实的具体模型版本已在数据中单列；不能把转发者的模型标签、当前修复版本或高互动量倒填成原作制作事实。

### 能直接研究的工具模块

以下是静态核实的可复用接口，不代表已在本机安装或成功运行。固定版本、依赖、许可来源、输入输出和验收条件见[工具模块数据](data/frontier-video-modules.json)。

| 工程 | 可复用部分 | 迁移到 7 秒在在时必须补的部分 |
|---|---|---|
| [Tessel](https://github.com/Leonxlnx/claude-launchvideo/tree/f0906e8629fa524c7cedc1ac959bf987005ee846) | 共用 cue、Remotion 绘帧、Python 声音、自适应子帧、FFmpeg 合成与颜色转换 | 替换产品动效为猫动画；改竖屏和真实 BGM；检查全部切点及接触，不只原脚本三个窗口 |
| [Howseen](https://github.com/howseen-ai/claude-motion-design/tree/3d90d349ef3fdde9b7e89de4df4a2159c9e8697f) | `seek(t)`、从音乐 drop 反推截取起点、音效峰值对齐、精确截帧 | 例片／模板的时长、URL 与事件写死；补切点列表、错误退出和颜色验证，不能直接照搬 24 秒参数 |
| [Ishu 后继模板](https://github.com/ishuagrawal/skills/tree/63278582cf758794ad2f42aad015f8a88c6cbdca/skills/video-by-reference) | Canvas 的 `frame(t)`、独立音频、局部重渲、联系表和规格检查；通过 CDP 绘帧 | 接角色与运动系统；补 FFmpeg 非零退出检查和最终媒体核验；参考片不自动变成可编辑猫资产 |
| [Anatomy](https://github.com/wheresryan22/anatomy/tree/689dcf966e63d92be10a5d593c6e19e10acd4422) | 共用状态、SVG／WebGL 分层、动作边界检查与检测器回归；细节见模块数据 | 猫资产、接触与确定时间导出需另建；机械检查不替代动物形态、表演或情绪验收 |

这些仓库的 MIT 声明不覆盖全部依赖与外部媒体：Remotion 有独立许可，字体、音乐和模型各有来源。复用时按实际依赖与素材核对；本轮不安装、不迁入第三方代码，也不把声明的技术要求全部算作已实现功能。

[Functional Emotions](https://github.com/ledbetterljoshua/functional-emotions-video)用 Canvas 底画、WebGL 笔触、字词对齐和分章编排形成长 MV。歌词出自 Opus 4.6，音乐来自 Suno，视觉制作使用 5.5；人否决首版纯文字方案后转向更多镜头。统一媒介能减少“素材贴在背景上”的割裂，但不能替代角色身份与动作检查。

## 5 哪些宣传词需要拆开理解

### 一键是输入次数，不是制作复杂度

Donald 的[完整 brief](https://x.com/donaldjewkes/status/2102801469976248500)预置了原片、音乐、参考、skills、API 和较大预算；其[工具说明](https://x.com/donaldjewkes/status/2102801906573935057)明确可访问 SD2.5 与 ElevenLabs。公开材料支持一个用户消息启动制作，不能证明一个采样过程、零资产、零内部审阅或所有像素均由代码绘制；本轮没有逐项 API 调用记录。可用预算也不等于实际支出。

Gavin Purcell 的作品必须分开记录。[五分钟初版](https://x.com/gavinpurcell/status/2103304514329854102)的[制作自述](https://gavinpurcell.com/blog/claude-opus-5-5-has-taste)披露 Runway MCP、Seedance 2.5、Nano Banana Pro、Lyria，以及两轮人工意见；约一小时、约 125 美元是作者估算。[Present Company](https://x.com/gavinpurcell/status/2103640568576585932)是另一个讨论 AI 演员的作品，作者称 three-shot，其[本片专属披露](https://www.linkedin.com/posts/gavin-purcell_opus-55-and-dreamina-ais-seedance-25-activity-7509642481068797952-XMAO)明确 Opus、Fig 与 Dreamina Seedance 2.5。[27 分钟 The Last Invention](https://gavinpurcell.com/the-last-invention)则是四天、137 句主持人台词、每句两次 ASR 核查，并使用 HyperFrames、由作者逐版观看；作者另报约 6 小时人工反馈和约 500 美元外部 credits，均非独立审计。后两片的工具、成本和过程不能倒填到初版。作者有长期电视制作经验，也披露 Runway Creator Program 试验额度；这既是可贵的导演实践，也限制了对普通新手成本的外推。

### 商业集成中的模型与渲染器各负什么责任

10 月 9 日，[Synthesia 创始人的 Syren 发布帖](https://x.com/vriparbelli/status/2108557435640156341)明确自述 Opus 5.5 配合 Syren renderer，支持三维并可通过浏览器或 MCP 使用。[产品页](https://www.synthesia.io/syren)称代理把视频写成代码，再渲染并允许聊天修改；这是厂商产品声明，内部实现尚未审计，不计入个人独立成功案例。

作为另一项独立接口参照，[Synthesia 通用 MCP 文档](https://docs.synthesia.io/reference/synthesia-mcp)列出品牌／模板上下文、建草稿、查状态、启动渲染和查成片，并说明该连接器不支持修改已有视频或精修草稿内容。该页没有明确覆盖 Syren，不能将这些限制外推为 Syren 的 MCP 能力；后者的实际工具列表本轮未核实。产品网页聊天、通用连接器与具体渲染器须分别核对。商业集成仍提示一种分工：语言模型负责编排，平台提供资产与渲染，成片质量和“一次输入”效果不能全部归为裸模型。本轮仅阅读公开资料，没有连接、上传、生成或购买服务。

### 工程指标不等于审美胜率

[shneural 的环境说明](https://x.com/shneural/status/2103441806532706655)称两模型同机、同提示词、最高推理、记忆关闭，均能使用预装音源、Surge XT、VST 和 Blender MCP。但 Opus 用约 90 分钟，Astra 用约 35 分钟，不含渲染；只有选出的单次结果，没有独立重复和盲评。这支持具体制作选择与结果不同，不能推为同等预算全面优胜。

[Cinetic 的公开评估](https://github.com/Leonxlnx/cinetic/blob/bee5d7807205d5543472c38312507f9bf366cbbf/docs/evaluation.md#L5)比较同一代理带与不带该技能的结果，不能当作 Opus 对其他模型的总排名。其所谓中立评判者仍是语言模型；23 对结果来自少数重复 brief 和多个迭代轮，基线只制作一次后重复使用，不能视为 23 个独立任务。作者报告规格通过率较高；但部分规格就是该技能的约定，基线没有获得同样的具体指令，因此规格差距也包含指令差异。中立语言模型偏好判断中技能版本赢 7/23，耗时与 token 约为基线三倍。完整 harness、judge prompt 与逐维原始评价未随文公开；后续技能评估也不能追认成早期 Tessel 的全部制作过程。

高帧率、子帧模糊、复杂 shader 和精准音频，只能解决对应问题。猫爪伸得过长、头颈断开、重心漂移或动作语义错误，无法靠模糊与卡拍修复。反过来，刻意低帧率的角色姿态配连续镜头运动，也可以成立，不能把 60fps 当作唯一审美标准。

一个有用但有限的补充是 [Muzli 的同题复测](https://muz.li/blog/openai-devday-2026-for-designers/)：同一设计作者用三个 brief 比较 Opus 与 G6.1 Sol，双方均有浏览器工具及自动截图修正。12 秒片头中，作者报告 Opus 约 50 分钟、Sol 约 8 分钟；他更喜欢前者的概念和完成度，后者更快。两边使用不同编排环境，每题各一次，作者还修复过一次挂起的工具，因此不能据此计算总体胜率或公平成本比。公开[Opus 片头](https://files.muzli.cloud/blog/claude-opus-5-5-for-designers/demos/motion/index.html)和[Sol 片头](https://files.muzli.cloud/blog/openai-devday-2026-for-designers/demos/motion/index.html)可直接对照；本轮核对开场、中段和收束画面，未将抽帧当作全速曲线盲评。它说明快速执行、可修改和审美偏好需要分别记录。

### 成本与版本应保持可比

Dan Greenheck 的[原帖](https://x.com/dangreenheck/status/2102878170089169235)中的 1,874.40 美元是 token 的 API 等价金额，作者实际使用月费订阅；[后续回复](https://x.com/dangreenheck/status/2103111455386055014)又按月额度分摊估算约 25 美元。两者都不应当作这次任务的独立现金账单。

[mexicat 的导出工程](https://github.com/mexicat/pdoom-video/blob/fa164b74fd0b26a99375715b619c55b4a0fb3d05/app/scripts/render.ts#L110)随后增加了自适应时间采样、并行渲染和颜色修复。早版和新版的渲染时间、内存、文件大小不能混合引用：作者早版报告 4K 约 2.5 小时，后版约 57 分钟与约 23GB 峰值内存；13GB 是编码成片大小。[颜色修复 PR](https://github.com/mexicat/pdoom-video/pull/3)以合成色块检查 BT.709 转换与标签，没有重跑整片；本轮也未独立复现。比较模型时应固定场景、输入、素材、权限、时间预算和验收任务，再加一次明确的修改要求。

成本至少分为模型额度或 API 费用、第三方图像／视频／语音 credits、渲染算力、已有资产与人的工时。墙钟时间还需分清主动制作与后台渲染。作者自报的低价、订阅分摊价和按 API 定价换算的 token 价值不能放在同一列当作真实采购报价。完整工具日志与账单缺失时，保留“作者估算”。

## 6 对在在应怎样分工

本轮最有依据的调整是将**角色资产的质量**与**运动编排的质量**分别建设。火柴人能验证节奏，但不能证明正式猫资产已经可用；一个漂亮静帧也不能证明关节、接触和运动成立。以下是技术试验的分工，不改变角色或内容立项要求。

```mermaid
flowchart TD
  A[已批准身份与画风] --> B[统一猫资产或姿态图集]
  C[事件与动作目标] --> D[最小动作和镜头时间表]
  E[确定 BGM 与音效] --> D
  B --> F[代码或 Blender 可编辑动画]
  D --> F
  F --> G[定时渲染与分层检查]
  G --> H{最终视觉路线}
  H --> I[直接渲染成片]
  H --> J[匹配关键帧与白膜交给视频模型]
  I --> K[正常速度与逐帧验收]
  J --> K
```

| 工作 | 适合交给代码／Blender | 适合交给图像／视频模型 | 最终验收 |
|---|---|---|---|
| 在在身份 | 固定比例、rig、毛区、眼耳尾控制与版本 | 生成候选设定图或高质量姿态资产 | 回到已批准母本；不能自动替换角色 |
| 主动作与接触 | 支撑点、路径、遮挡、动作提前量、停顿、唯一控制点 | 补自然细节或生成最终外观 | 检查四肢、受力、接触、卸力及自主性 |
| 节奏与镜头 | 单一时间表、BGM cue、镜头连续性、可重复改版 | 参考风格及质感 | 正常速度是否可读，不能只看逐帧对齐 |
| 毛发与材质 | 可编辑 groom、稳定光照、跟随骨骼及接触 | 视觉参考、纹理候选、生成式细化 | 不遮关节、不漂移、不形成贴片感 |
| 最终画面 | 选择直接程序渲染或 Blender 渲染 | 需要时用关键帧＋预演完成质感提升 | 全片逐帧与正常速度分别检查 |

三种最小系统值得分开试验：

1. **二维身份图集配代码动画。** 从已批准身份制作少量必要姿态与表情，统一轮廓、视角与配色，再用代码控制位置、遮挡、镜头、耳尾与节拍。Domenic 的多姿态改进提供直接依据。它适合有限角度与动作；姿态缺失时不能靠拉长爪子补齐。
2. **统一猫 rig 配 Blender 动作。** 先用完整猫身体、明确肩肘腕与后肢关节、固定尾根、分区 groom，通过慢速转身和接触测试后再上舞蹈。优先调用合适资产，但导入模型不等于已完成 rig；单视角动作提取也不能保证深度正确。
3. **程序化毛绒角色。** 适合特定风格的交互与短动作，可研究软体、毛流与光照；需要自行建立猫型、关节和接触系统，技术风险高于现成资产配动画。Plush Frog 是材质和柔软感参考，不是已完成的在在解决方案。

在上一版工作流中，“简化代码 → Blender 简版 → Blender 细化 → Seedance”可作为需要空间控制时的路径。应保留直接代码成片和二维图集两条出口，避免每条都强制经过全部工序。选择依据是本次最难的问题，而不是工具的多少。

## 7 一次可比较的短片试验

下一轮先固定一条 7 秒技术任务、同一身份和同一音轨，不增加新剧情。可编辑动画、直接渲染和视频模型版本用同一组动作节点比较。通过标准应分别记录，不能以一个“总体不错”覆盖错误。

| 层次 | 检查方法 | 不通过时修改哪里 |
|---|---|---|
| 身份与身体 | 已批准视角与关键姿态；缺失的侧、背视角标为推定并确认；头颈、四肢、尾根连续 | 母本、模型、图集或 rig |
| 动作 | 静音正常速度观看，确认动作意义、支撑和重心 | 姿态、路径、约束、缓入缓出 |
| 接触与遮挡 | 接近、触碰、受力、解除逐段检查 | 空间关系、碰撞、遮挡层和视频生成约束 |
| 节奏 | 音画同时正常播放，标准备、落点、停顿和信息停留 | 共用事件表；先改时序，后加特效 |
| 材质 | 固定光照比较毛区、轮廓与表面稳定性 | groom、shader、纹理、生成强度 |
| 导出 | 固定帧率、音频偏移、重复渲染、切点污染 | 渲染时钟、采样、编码与 mux |

遇到之前反复出现的“猫很乱、卡拍但不像、加模糊才顺”，可以按下列顺序定位。它是依据源码与失败记录提出的试验方法，本轮尚未在正式在在资产上执行。

| 表面问题 | 最小排查 | 应修的层 |
|---|---|---|
| 静帧就不像猫、转头时头颈分开 | 关闭毛发、材质、模糊和 BGM，看灰模与关节极值 | 母本比例、关节、拓扑、蒙皮；目标够不到时改空间，不能拉长猫爪 |
| 姿态正确但中间滑爪、穿透 | 标出接近、触碰、承重、解除，检查世界坐标与遮挡 | root／IK 控制权、约束、支撑转换与道具路径 |
| 回放正常，跳帧重渲后变样 | 固定 seed、步长与初始状态，同一时刻重复及乱序求帧 | 状态重置、重演或烘焙；`update(dt)` 不能直接冒充 `frame(t)` |
| 模糊后顺，原帧却跳或切点重影 | 同动作输出无模糊和有模糊两版，检查切点前后 | 中间姿态、解算跳变、子帧时钟与跨切点采样 |
| 原帧正常，MP4 顿挫、色偏或音画偏 | 核帧数与时间戳、色块往返、最终成片闪光与点击声对齐 | 队列、漏帧、颜色转换、编码与合成；与浏览器实时掉帧分别诊断 |

工具检查只能证明对应技术条件。联系表、响度、帧率和同步通过，也不代表猫型、情绪表达或市场点击已通过。

只有身份、动作与空间都成立后，才讨论毛发和镜头精修。正式发布吸引力与市场验证仍遵守项目原有流程；外部模型演示的播放量不替代在在的发布数据。

## 8 之后如何更新

2026-10-12 增量：新增 Anatomy 工程及模块，固定 Oct12 源码快照并记录后续修复与原帖的版本边界；补上 Ishu 后继模板的作者发布帖及 UTC 日期。没有新增独立职业评审，原 19 条回应保持不变。本轮的模型路由传闻及只增加工具组合名称的帖子未据此升级为能力结论。

本页与同名案例数据是技术观察的唯一维护位置，Git 历史保存旧版。每次先读取现有记录，按原帖 status ID、作品和工程版本去重；原帖改名不产生新作品，引用帖与原帖分别记录互动关系。

案例事实只编辑 JSON，中文索引由[生成脚本](../../tools/generate_frontier_video_casebook.py)更新。在仓库根目录运行 `python tools/generate_frontier_video_casebook.py`，提交前再运行 `python tools/generate_frontier_video_casebook.py --check`。脚本使用 Python 标准库，不联网；检查重复 ID、原帖与分组计数，避免索引和数据各改一份后发生偏差。

持续更新重点为：新的高传播角色作品、专业人士有内容的回应、原始源码与资产出处、具体失败修复、同条件比较，以及能被在在复用的模块。发现原先归因错误时直接纠正，并记录改正原因；不为凑数量收录重复合集或把旧作品的刷新日期当成新作。

[MotionPromptGallery](https://motionpromptgallery.com/)可作为后续发现入口：本轮页面显示 178 条、其中 80 条标注 Opus 5.5，覆盖讲解、音乐视频、交互图形与产品动效，并提供原帖链接。它是选编合集，模型、工具与提示词标注仍需回原作者核验；数量不计入上述已整理记录，也不能用作模型成功率。

一次具体核对说明了这一限制：合集将[Ethan Mollick 的递归讲解](https://motionpromptgallery.com/p/recursion-explainer-with-shifting-video-styles-emollick/)标为 Canvas，但作者[原帖下的制作说明](https://x.com/emollick/status/2103691113509056757)明确自述 React／SVG 绘制、Python 合成音乐音效，并预先以代码生成颗粒与散景纹理。这里应优先保存作者归因与标签冲突，仍等待原始源码；不能直接把合集的工具标签写成已核实现。

已建立每周一当地时间 10:00 的维护任务，继续更新这一组文档与数据。需要登录、额外权限或付费的步骤记录后跳过。没有显著新证据时维持现状；出现新的实际能力、反例、可复用工程或证据改正时才更新结论。当前样本支持多路线继续试验，尚不支持“某一模型全面最强”或“一套 skill 稳定完成所有猫视频”的判断。
