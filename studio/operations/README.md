# 本地记录的核对、备份和恢复

在项目根目录用 Node 24 运行。以下命令中的 `第一次备份` 和 `恢复副本` 是示例目录名。工具只写入新目录或空目录，不覆盖现有工作。检查和备份可以在工作台运行期间执行。

```powershell
node studio/operations/index.cjs check
node studio/operations/index.cjs backup "backups/第一次备份"
node studio/operations/index.cjs verify "backups/第一次备份"
node studio/operations/index.cjs restore "backups/第一次备份" "恢复副本"
node studio/operations/index.cjs check --root "恢复副本"
```

要和原项目同时查看，可以在项目根目录启动恢复副本。示例使用另一个端口，浏览器会打开恢复后的工作台。

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File studio/launch.ps1 -Root "恢复副本" -Port 43181
```

只启动服务可以运行 `node studio/server.cjs --root "恢复副本" --port 43181`。启动前会比对名单、历史复扫和冻结摘要，防止把不同版本的数据放进同一工作台。启动器通过 `/api/health` 的 `rootId` 核对本地路径。若目标端口已由另一套资料使用，应换一个空闲端口。请启动恢复后的目录，保留原始备份供复核。

直接运行 `node studio/operations/index.cjs backup` 会在项目的 `backups` 下按 UTC 时间生成新目录。备份完成后会自动核验。复制到另一块盘后，可以再运行一次 `verify`。保管好整个目录，里面可能包含未发布的附件和私人笔记。摘要用于发现损坏或前后不一致，备份未加密。

## 如何判断结果

- 命令成功时返回轮次数 `runs`、历史事件数 `events`、附件记录数 `assets`、去重文件数 `media`、V1 来源文件数 `references` 和每日原件数 `dailyFiles`。业务上的缺口列在 `warnings`，例如已结束的分组还有未核入口。核验通过不代表作品或分组任务全部完成。
- 若报原始回报与已存事件不一致，先在工作台刷新，核对对应的分组记录和提交时间。等正在写入的回报完成后再备份。来源丢失、附件内容变化、事件摘要或前版链不符都会阻止操作，失败时返回非零状态。
- 目标目录已有内容时换一个空目录。中途断开时保留未完成文件供检查，重新备份时使用新目录。只有完整且通过核验的备份可供恢复。

## 保存范围

|内容|处理方式|
|---|---|
|工作记录|SQLite 在线备份保存全部轮次、修改历史和素材索引。合并日志只对备份副本执行。离线检查使用临时副本，避免在已关闭的工作目录创建日志文件。|
|工作台附件|按所有历史附件事件的内容摘要索引，逐个核对长度和 SHA-256。同一内容只保存一份，事件完整保留。|
|每日原件|保存 `outputs/search-v1-*` 中的 `search-current.json`、`coverage.json`、`w组号.json`、`w组号.receipt.json`、`agents.ndjson`、`kernels.json`，以及已有的 `session.json`、`ledger.json`、`continuation.md`、`comment-core-library.json`。|
|固定来源|保存 V1 名单、历史复扫、来源表、直接引用的主页和报告、逐席复核说明、关联依据及原始抽帧图集，共 446 个文件。早期 445 份文件的副本可能缺少逐席复核说明，检查时会提示。外部网页、未登记的素材、其他项目历史档案和应用程序不在备份范围内。|

固定来源的核对使用 [V1 快照](../pool/README.md)原有摘要，另在[补充来源摘要](sources.json)中列出 259 份主页、报告、粉丝和 IG 线索来源的 SHA-256。备份清单保存每个文件的相对路径、长度和摘要。恢复前先核对清单、数据库、原件和附件，再按原目录结构复制到另一处。

恢复后仍使用同版工作台，启动时指向新副本的 `outputs` 和 `outputs/studio-v1-local`。原项目和原始备份继续保留。分组配置文件中的绝对路径按原文保留，恢复操作不会启动搜寻、派发任务或调用旧路径。

## 接入方式

[index.cjs](index.cjs) 提供异步函数 `check(options)`、`backup(target, options)`、`verify(source)` 和 `restore(source, target)`。检查和备份默认读取本项目，`options.root` 指定另一套已恢复的数据，`options.outputs` 和 `options.dir` 可单独覆盖每日轮次总目录和数据库目录。对应的命令行参数为 `--root`、`--outputs`、`--dir`。恢复结果的 `directory`、`outputs`、`dir` 分别给出三个新路径。

运行 `node --test studio/operations/operations.test.cjs` 在独立临时目录演练多日恢复与异常检查。
