<h1 align="center">💗 心动曲线 · Love Kline</h1>

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  哪句话让聊天悄悄升温了？把聊天记录画成曲线，点一下高峰，就能回看那天的原话。
</p>

<p align="center">
  <a href="https://love-kline.honedporcupine64.chatgpt.site"><strong>免费在线体验</strong></a> ·
  <a href="https://github.com/Xxm177/love-kline/archive/refs/heads/master.zip">下载电脑版 ZIP</a> ·
  <a href="./guides/ai-review.zh-CN.md">AI 精读图文教程</a> ·
  <a href="#开发与复测">开发说明</a>
</p>

**第一次来？** 用电脑打开体验版，点「试试示例」。点「换个示例」可以切换三段虚构故事。

| 想怎么用 | 怎么打开 | 费用与隐私 |
| --- | --- | --- |
| [在线体验](https://love-kline.honedporcupine64.chatgpt.site) | 打开网页，无需登录 | 免费，聊天在浏览器里分析 |
| 电脑离线画图 | 解压 ZIP，双击 `心动曲线.html` | 免费，断网也能用 |
| [自己运行 AI 精读](./guides/ai-review.zh-CN.md) | Windows 双击 `开启AI精读.cmd`，填自己的 DeepSeek API 密钥 | DeepSeek 按用量收费，确认后才发送预览内容 |

![虚构示例的 10 天心动曲线。选中 5 月 19 日，右侧显示那天的告白。](./assets/readme/line-zh-CN.jpg)

## 画一条自己的曲线

1. **放入聊天。** 复制几句微信、QQ 或其他聊天文字，点「一键粘贴」。也可以把 TXT 或 LOG 文件拖进输入框，或点「导入文件」。重新导入文件会替换框里的内容。
2. **点「生成心动曲线」。** 点曲线上的高峰或低谷，回看对应的消息。「换一句」可以翻看其他心动瞬间，「逐句看看」可以查看每句话的分数和理由。
3. **探索和保存。** 切到「K 线」看每段对话的起伏，或点「保存心动卡片」生成一张不含昵称和原文的 PNG。「修改聊天」保留原文，方便接着补充。「清空退出」清除本页的聊天和结果。

右上角的「English」和「中文」切换界面、示例和导出标签的语言。切换时会保留原文、结果和缩放位置，聊天本身不会被翻译。浏览器允许时会记住你的语言选择。

## 可以粘贴什么

中文、英文和中英混聊都可以。没有日期时，每行写一句，昵称可省略。复制下面这几行就能试。

```text
布丁：今天加班，有点累
年糕：辛苦啦，给你留了热汤
布丁：到家了！有你真好
年糕：Good night ❤️
```

**手机微信粘贴含图片的聊天时，可能只收到一部分文字。** 点「核对末尾」检查最后一句。漏了几句就点「手动粘贴下一段」，前面的内容会保留。长记录建议在电脑上粘贴，或导入 TXT。

<details>
<summary>微信转发、时间格式和英文聊天示例</summary>

微信的昵称、时间和正文可以各占一行。合并转发里有两层昵称和时间时，程序会尝试提取原消息的作者和时间。

```text
布丁
2026年6月7日 9:15
早安

年糕
2026年6月7日 9:16
[动画表情] 早呀
```

也支持日期分隔线、时间在前和昵称在前的格式。

```text
————— 2025年6月1日 —————
布丁 09:03
我拍了楼下的猫
09:04 年糕：好可爱
```

```text
2025-06-01 08:00 布丁：早安
年糕  2025-06-01 08:02
早上好
记得带伞

2025-06-01 08:05 布丁
好的，出门啦
```

英文聊天导出支持常见的 12 小时制和 24 小时制。程序会参考同一份记录中没有歧义的日期来判断月、日顺序。若无法判断，年份在末尾的日期默认按月、日、年读取，两位数年份按 20xx 处理。

```text
[8:15 PM, 5/24/25] Alex: I miss you!
5/24/25, 8:17 PM - Sam: Me too.
```

时间完整时按先后排序，同一时间保留原顺序。缺少完整日期时保留消息顺序。混合格式可能导致部分行无法识别，页面会显示跳过数。

</details>

<details>
<summary>粘贴没反应、只收到图片或导入失败</summary>

- 浏览器不允许自动读取时，电脑点输入框按 Ctrl+V，Mac 用 ⌘+V。手机点「手动粘贴」，长按输入框选「粘贴」，或用输入法的剪贴板。追加时如果出现「添加到末尾」，点一下即可。
- 图文混贴时，网页会尝试从剪贴板提供的纯文本、富文本或文本文件里找回对话。图片和动画表情只保留标记。若只收到图片，请打开合并转发记录，选中文字再复制。网页无法还原微信没提供的文字。
- 单次最多 10 MiB、20 万条消息。支持 UTF-8（含 BOM）、GBK/GB18030 和带 BOM 的 UTF-16。过长的记录可以分段分析。不能直接导入聊天数据库、截图或语音。

</details>

## 怎么读图

本机分析根据中英文关键词、表情和部分否定表达给每句打 **−5 到 +5 分**。曲线显示累计分数。点「心动瞬间」旁的「换一句」，可以看看哪些话贡献了正分。

**曲线平，不代表感情淡。** 日常闲聊、反话和只有你们才懂的梗，可能都被记成 0 分。聊天条数也会影响累计值。把它当成回看聊天的小游戏就好。

- **缩放和拖动**。鼠标移到想看的位置，滚动滚轮缩放，按住左键左右拖动。手机用加减按钮和手指横拖。点「看全部」恢复全图。
- **时间和消息量**。跨日记录按天显示，单日或缺少日期时按消息顺序显示。长记录会合并成多个区间。下方量柱越高，说明这段里已评分的消息越多。红色升温，绿色降温，灰色持平。

<details>
<summary>K 线、均线和量柱示例</summary>

<img src="./assets/readme/candles-zh-CN.jpg" width="670" alt="虚构对话的日 K 线、5 段和 10 段均线，以及红绿灰三色消息量柱">

每根 K 线记录一段对话的首个累计值、最高值、最低值和末值。只有一条消息时，从上一段的末值起画，第一条从 0 起画。均线取最近 5 个和 10 个区间的收盘值计算。量柱颜色跟随 K 线。

</details>

## 隐私与分享

| 操作 | 会包含什么 |
| --- | --- |
| 在线体验或离线分析 | 文字在当前浏览器处理，应用不上传或持久保存聊天。 |
| 邀请朋友、给点反馈 | 邀请链接不附带聊天或结果。反馈由你复制后自行发送。 |
| 保存心动卡片 | PNG 包含曲线和统计，可能显示日期与消息量。昵称和原文不会出现在卡片里。 |
| 保存含原文的表格 | CSV 包含本机的昵称和聊天原文。请妥善保管，分享前仔细检查。 |

喜欢这个小工具的话，欢迎在[仓库首页](https://github.com/Xxm177/love-kline)点一颗 ⭐ **Star**。反馈导入问题时，请用虚构对话复现，保护双方隐私。

## 可选的 AI 精读

**[打开 Windows 图文教程](./guides/ai-review.zh-CN.md)**，从安装 uv、申请密钥到预览确认、费用估算和常见问题，一步一步操作。

公开版和单独打开的 HTML 都只在本机评分。用 Windows 启动器打开后，还可以让 DeepSeek 对每条消息重新评分。请先核对预览中的私人信息。只想试操作，关掉预览即可。点「确认发送并精读」后才会发给 DeepSeek。

精读理由和 Excel 内容为中文。带完整时间的记录可导出三张工作表的 Excel，内容基于精读时提交的版本。无日期的记录导出 CSV，包含本机原文。

<details>
<summary>运行环境、密钥、数据清理和任务限制</summary>

- 启动器会尝试项目的 Python 环境和本机原项目的环境。缺少环境时需要先安装 [uv](https://docs.astral.sh/uv/)，首次运行会下载锁定的依赖。
- 可以只为本次运行输入密钥。若检测到旧配置，启动器会询问是否沿用，回车可跳过。也可以在环境变量或项目的 `.env` 文件里设置 `DEEPSEEK_API_KEY`。不要提交密钥。`DEEPSEEK_MODEL` 默认值为 `deepseek-flash`，项目关闭了[思考模式](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/)。
- 没有日期的记录用占位时间保持顺序，页面不显示这个时间。任务保存在本机单个服务进程中，按匿名会话隔离，结束约 30 分钟后清理。可提前取消或删除。浏览器离开页面时会尝试删除任务，关闭服务会清空本机任务。
- 已发给 DeepSeek 的请求无法撤回，第三方数据处理取决于该服务。已保存的文件和系统剪贴板需自行管理。
- 每批默认最多 50 条、16,000 字符。全局最多同时调用模型 5 次，单次请求超时 60 秒，缺项最多自动重试一次。部分失败时可只补评缺失项。未评分的消息不计入累计、均分和中性统计。全部失败时仍可查看本机结果。
- 同时最多运行 2 个异步任务，另有 4 个等待位，每个会话最多有 2 个活跃任务。多进程部署或对外开放前需配置共享任务存储、身份验证和用量限制。

</details>

## 开发与复测

前端使用 Vue 3、TypeScript 和 Vite，开发环境使用 Node.js 24。可选的 Python 服务需要 Python 3.13 及以上和 uv。以下命令从仓库根目录开始。

<details>
<summary>构建双击版、公开版和分享包</summary>

构建双击版会生成 `frontend/dist` 和根目录的 `心动曲线.html`。

```sh
cd frontend
npm ci
npm test
npm run build
cd ..
```

公开版只需发布 `frontend/dist-public/index.html`。浏览器测试需要 Chrome 和 Node 能加载的 Playwright，使用虚构聊天检查电脑、手机、图文粘贴和语言切换。

```sh
cd frontend
npm run build:public
npm run test:public
node tests/language.cjs
node tests/paste-parts.cjs
cd ..
```

在根目录运行 `python make_release.py` 生成分享包。包内只包含离线页面、可选启动器、服务源码和依赖清单。不会打包密钥、虚拟环境或测试记录。

</details>

<details>
<summary>运行本机服务、测试和 Docker</summary>

```sh
uv sync --locked
uv run --frozen python -m unittest discover -s tests
uv run --frozen python launch.py --check
uv run --frozen python tests/run_browser.py
```

最后一项需要 Chrome 和 Playwright。测试会自动启停服务，用模拟结果替代模型调用，检查文件在 `.checks` 中。测试不能测定真实模型的耗时、费用或表现。

使用 Docker 时，在仓库根目录运行 `docker compose up --build`，打开 [本机页面](http://127.0.0.1:3000/)。前端把 `/api` 代理到 `backend:8000`。本地开发也可以运行 `uv run --frozen uvicorn app.main:app`，再在 `frontend` 中运行 `npm run dev`。Vite 将请求转发到 `127.0.0.1:8000`。

</details>

<details>
<summary>本机 API 速查</summary>

本机服务的 `/docs` 提供交互说明。接口可带或不带 `/api` 前缀。异步任务需保留同一会话的 Cookie。直接调用接口会将输入交给服务端，测试时请使用虚构数据。

| 接口 | 用途 |
| --- | --- |
| `GET /health` | 检查密钥是否已配置，不检验密钥是否有效 |
| `POST /upload` | 解析带时间的聊天，返回识别和跳过数量 |
| `POST /analyze` | 单句精读 |
| `POST /kline` | 根据已有评分生成关系指数和日 K 线 |
| `POST /generate-kline` | 同步精读 |
| `POST /generate-kline-async` | 提交异步任务 |
| `GET /task/{id}?summary=true&scores=true` | 获取进度、汇总和不含原文的逐句分数 |
| `GET /task/{id}/messages?page=1&page_size=100` | 分页获取消息明细 |
| `POST /task/{id}/retry` | 只补评缺失项 |
| `DELETE /task/{id}` | 取消并删除任务 |
| `GET /task/{id}/export` 或 `POST /export` | 导出三张工作表的 Excel |

</details>
