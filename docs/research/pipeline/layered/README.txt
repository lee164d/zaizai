本轮 KOC / KOL 专用离线包

从仓库根目录运行：
  node docs/research/pipeline/layered/make-layered-package.cjs
  node docs/research/pipeline/layered/make-layered-package.test.cjs
当前本地工作区可用 work/zaizai-x-model/pipeline/layered/ 对应路径。
--site-dir 指定完整 runtime 文件目录，--report 指定报告路径；相对参数按命令当前工作目录解析。
没有构建依赖或外部抓取。依赖上一级 zip-single.cjs 和站点实际核心/分块/view/module.css。

输出：site（仓库 explorer）下 layered-standalone.html 与 layered-standalone.zip。
ZIP 单成员文件可解压后双击，搜索、筛选、分区及详情离线可用。
包只加载本轮分层快照，含其已验收的旧48账号最小历史索引；不加载旧353主数据或旧presence完整资料。
本轮方法和两项有限核验文稿没有嵌入；链接指向 GitHub，需要联网和私库权限，原站链接也可能需要登录。
不修改源runtime，不改data的身份/SHA/分母；仅打包副本的方法文稿链接前缀转换到已指定GH路径。
所有原站原件仍不打入离线包；本包继承已审批投影，不替代语义审阅。

package-report.json 保存源文件SHA、数据SHA、字节数、ZIP CRC校验所用输出hash和范围。
GitHub只上传ZIP和适当的报告/源码，不上传数MB的HTML；写文件前严格校验真实create_blob Base64参数<1,000,000字节。
历史 standalone.zip 与 presence-standalone.zip 保持不变。
Node测试包括危险关闭标签转义、严格分块顺序、VM往返/身份不变、ZIP CRC、上传阈值、内存DOM交互；它不代替根任务浏览器视觉验收。

已审发布资料复建（可从仓库相对路径运行）
  node docs/research/pipeline/layered/build-layered-published.cjs --output-dir layered-release-v1
  node docs/research/pipeline/layered/build-layered-published.test.cjs
输入是仓库explorer中已经审阅的有序分块、core/view/module.css与published-runtime-manifest.json。
先校验25个输入文件SHA、分块数据SHA、冻结manifestHash，再向全新输出目录复制并生成index和离线HTML/ZIP。
不需要也不查找原始评论、简介、原始截图、个人目录或采集私有API。拒绝覆写源目录及已存在的输出目录。
这只复建现有已审显示资料，不是从平台重新收集、重算原始统计或重新批准语义；不能据此声明原生原件可在仓库中完整复核。
原完整 build-layered-native.cjs 依赖仅本地原档、summary原件、质量校验器和审批材料，保留本地，不作为此公开复建路线的依赖。

未来新增采集与字段
须先在本地完成身份/来源SHA绑定、原始材料审阅与发布最小化，输出新的已审runtime。
维护者确认该runtime已获批准后，可运行：
  node docs/research/pipeline/layered/build-layered-published.cjs --record-current-published-manifest
此命令仅记录当前文件完整性清单，不授予发布批准；不能把manifest kind或schema头当作审批。
目前不接受任意JSON快照直接升级为已审资料。后续如需JSON入口，应另提供真实字段审阅来源及严格白名单验证，不能简单跳过本地审批链。
