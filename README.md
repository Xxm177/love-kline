<h1 align="center">💗 Love Kline · 心动曲线</h1>

<p align="center">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  Which message turned the conversation around? Chart your chat, then click a peak to revisit the words behind it.
</p>

<p align="center">
  <a href="https://love-kline.honedporcupine64.chatgpt.site"><strong>Try the live demo</strong></a> ·
  <a href="https://github.com/Xxm177/love-kline/archive/refs/heads/master.zip">Download ZIP</a> ·
  <a href="#development">Developer guide</a>
</p>

**First visit?** The demo opens in Chinese. Select **English** at the top right, then **Try a sample**. Choose **Next story** to explore three fictional conversations. No account required. The demo analyzes your chat in your browser.

![A fictional ten-day conversation. Selecting the May 19 peak reveals a message about wanting to meet every weekend.](./assets/readme/line-en.jpg)

## Chart your own chat

1. **Paste a conversation** or drag a TXT or LOG file into the box. You can also choose **Import file**. Importing a file replaces the current draft.
2. **Select Chart my chat.** Click a peak or dip to revisit a message from that point. Use **Next** for another highlight, or open **Messages** to see each score and the reason behind it.
3. **Explore and save.** Switch to **Candles** to see the highs and lows within each period. **Save card** creates a PNG without names or message text. **Edit chat** keeps your draft. **Clear** removes the chat and results from the page.

**Prefer to work offline?** Extract the ZIP and open `心动曲线.html` in a recent version of Edge or Chrome. The standalone page works without installation, internet access or an API key.

Switch between **English** and **中文** at any time. The interface, new samples and export labels follow your selection. The original messages stay in their own language, and you keep your results and zoom position. The browser remembers your language preference when storage is available.

## What can I paste?

English, Chinese or both in the same conversation. Without dates, use one message per line. Names are optional. Try copying these four lines.

```text
Sam: Long day. Finally heading home.
Jamie: 辛苦啦，给你留了热汤。
Sam: Home safe! You're the best.
Jamie: Good night ❤️
```

**On a phone, WeChat can leave out messages when you copy a chat with photos.** Use **Check end** to verify the last line, then **Paste next part** to add anything missing. For long chats, a desktop browser or a TXT file works best.

<details>
<summary>Timestamped exports and forwarded WeChat conversations</summary>

Common English exports can use a 12-hour or 24-hour clock. Love Kline checks other dates in the same chat to infer month and day order. If the order is still ambiguous and the year comes last, it assumes month/day/year. Two-digit years are read as 20xx.

```text
[8:15 PM, 5/24/25] Alex: I miss you!
5/24/25, 8:17 PM - Sam: Me too.
```

WeChat often puts the name, timestamp and message on separate lines. For nested forwards, Love Kline tries to use the original sender and time.

```text
Sam
2026年6月7日 9:15
Good morning!

Jamie
2026年6月7日 9:16
[动画表情] 早呀
```

Date headings, sender-first records and timestamp-first records also work.

```text
————— 2025年6月1日 —————
Sam 09:03
I found the bakery cat!
09:04 Jamie: So cute!
```

```text
2025-06-01 08:00 Sam: Morning!
Jamie  2025-06-01 08:02
Good morning!
Remember your umbrella.

2025-06-01 08:05 Sam
Got it, heading out.
```

Complete timestamps put messages in chronological order. Ties keep their original order. If dates are missing, the chart follows the pasted order. Mixed formats can leave some lines unreadable. The results page shows how many were skipped.

</details>

<details>
<summary>Missing text, image-only pastes and file limits</summary>

- If the browser blocks the **Paste** button, click the text box and press Ctrl+V or ⌘+V. On phones, choose **Paste manually** and hold the text box to paste, or use your keyboard's clipboard. If **Add to chat** appears, select it to append the next part.
- When a selection contains photos, the app looks for a fuller conversation in plain text, rich text or a text file on the clipboard. Photos and stickers appear as text markers. If the clipboard supplies only a bitmap, open the forwarded chat and select the text inside it. The app cannot recover text that WeChat never copied.
- Each import supports up to 10 MiB and 200,000 messages. Supported encodings include UTF-8 with or without a BOM, GBK/GB18030 and UTF-16 with a BOM. Split larger chats into sections. Screenshots, voice notes and chat databases cannot be imported directly.

</details>

## Read the chart

Local scoring uses English and Chinese keywords, emoji and some negations. Each message adds **−5 to +5 points** to a running total. Select a point to see a message from that part of the conversation.

**A flat line can mean the app missed an inside joke.** Everyday small talk and sarcasm can score zero, and longer chats have more chances to move the line. Treat the chart as a playful way to revisit a conversation. It cannot tell you how someone feels about you.

- **Zoom and pan.** Scroll over the point you want to inspect, then drag left or right. On a phone, zoom with the plus and minus buttons and drag with a finger. **Show all** brings back the full chart.
- **Time and volume.** Chats spanning several days are grouped by day. Single-day and undated chats follow message order. Long chats can be grouped into intervals. Taller bars mean more scored messages. Red means warmer, green means cooler and gray means flat.

<details>
<summary>Candlesticks, moving averages and volume</summary>

<img src="./assets/readme/candles-en.jpg" width="670" alt="Daily candlesticks, moving averages over five and ten periods, and color-coded message volume for the sample conversation">

Each candle shows the first, highest, lowest and final cumulative score for a period. A single-message candle starts at the previous close, or zero for the first message. The moving averages use the last 5 and 10 closing scores. Volume bars follow the candle colors.

</details>

## Privacy and sharing

| Action | What it includes |
| --- | --- |
| Live demo or offline analysis | Your browser processes the text. The app does not upload or persist the conversation. |
| Invite or Feedback | An invitation contains just the site link. You choose whether to copy feedback and send it yourself. |
| Save card | The PNG includes the chart and statistics such as dates and message counts. It omits names and messages. |
| Save CSV with messages | The CSV includes original names and messages. Review it carefully before sharing. |

Enjoyed the chart? Give [Love Kline](https://github.com/Xxm177/love-kline) a ⭐ **Star** at the top of the repository. When reporting an import problem, please use a fictional example to protect both people's privacy.

## Optional AI review

The public demo runs locally in your browser. On Windows, you can also start a local service that asks DeepSeek to score individual messages. This requires internet access and your own API key. Usage may incur charges.

1. Extract the full project or the Windows sharing bundle. Double-click `开启AI精读.cmd` and leave the launcher window open. Paste your chat into the page it opens and generate a local chart first.
2. Select **AI review**. The preview removes sender labels and tries to mask phone numbers, email addresses, links, names and addresses. **Automatic masking can miss private details.** Check each line and make sure you have permission to share it. You can edit the text while keeping one message per line in the original order.
3. Select **Send and analyze** only when ready. The local service receives the preview and timestamps. It sends just the message text and sequence numbers to DeepSeek. Edits affect the AI scores. The chart still shows the original messages held in your browser.

AI explanations and Excel labels are in Chinese. For timestamped chats, the three-sheet Excel export uses the submitted version. Undated chats export to a CSV containing the original messages.

<details>
<summary>Setup, API keys, cleanup and task limits</summary>

- The launcher checks for a Python environment in the project and in the original local installation. If neither is available, install [uv](https://docs.astral.sh/uv/). The first run downloads the locked dependencies.
- Enter a key for the current session or use `DEEPSEEK_API_KEY` in the environment or a local `.env` file. If an earlier configuration is detected, the launcher asks before reusing it. Press Enter to skip it. Keep API keys out of Git. The default `DEEPSEEK_MODEL` is `deepseek-flash` with [thinking mode](https://api-docs.deepseek.com/guides/thinking_mode/) disabled.
- For undated messages the service uses a placeholder timestamp to preserve order. The UI hides it. Tasks live in one local process, isolated by anonymous session, and expire about 30 minutes after completion. You can cancel or delete them sooner. The browser also attempts deletion when you leave the page. Stopping the service clears its tasks.
- Deleting a local task cannot recall a request already sent to DeepSeek. The provider's data practices apply. Downloaded files and clipboard contents stay under your control.
- Batches default to 50 messages and at most 16,000 characters. The service allows up to five simultaneous model calls with a 60-second timeout per request. Missing items get at most one automatic retry. You can retry just the missing scores. Unscored messages are excluded from totals, averages and neutral counts. Local results remain available if the AI request fails.
- At most two asynchronous jobs run at once, with four waiting slots and two active jobs per session. A public or multi-process deployment needs shared task storage, authentication and usage limits.

</details>

## Development

The frontend uses Vue 3, TypeScript and Vite with Node.js 24. The optional Python service requires Python 3.13 or later and uv. Start each workflow from the repository root.

<details>
<summary>Build the standalone page, public demo and Windows bundle</summary>

Build the standalone page first. This installs the frontend dependencies and generates `frontend/dist` and `心动曲线.html` in the repository root.

```sh
cd frontend
npm ci
npm test
npm run build
cd ..
```

For the browser-only demo, publish just `frontend/dist-public/index.html`. The browser checks need Chrome and Playwright available to Node. They use fictional chats to test desktop and mobile layouts, mixed text and image pastes, and language switching.

```sh
cd frontend
npm run build:public
npm run test:public
node tests/language.cjs
node tests/paste-parts.cjs
cd ..
```

Run `python make_release.py` at the root to package the offline page, optional launcher, service source and dependency manifests. The bundle excludes keys, virtual environments and test records.

</details>

<details>
<summary>Run the local service, tests and Docker</summary>

```sh
uv sync --locked
uv run --frozen python -m unittest discover -s tests
uv run --frozen python launch.py --check
uv run --frozen python tests/run_browser.py
```

The final check requires Chrome and Playwright. It starts and stops the service, mocks model calls and writes test output to `.checks`. These tests do not measure real model latency, fees or quality.

For Docker, run `docker compose up --build` from the root and open the [local app](http://127.0.0.1:3000/). The frontend proxies `/api` to `backend:8000`. For local development, run `uv run --frozen uvicorn app.main:app` and then `npm run dev` in `frontend`. Vite forwards API requests to `127.0.0.1:8000`.

</details>

<details>
<summary>Local API reference</summary>

Visit `/docs` on the local service for the interactive reference. Routes work with or without the `/api` prefix. Keep the same session cookie for asynchronous jobs. Calling these endpoints directly sends your input to the service, so test with fictional data.

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Check whether a key is configured. This does not validate the key. |
| `POST /upload` | Parse timestamped text and return message and skipped counts |
| `POST /analyze` | Score one message |
| `POST /kline` | Generate the relationship index and daily candles from scores |
| `POST /generate-kline` | Run a synchronous analysis |
| `POST /generate-kline-async` | Start an asynchronous job |
| `GET /task/{id}?summary=true&scores=true` | Get progress, a summary and scores without message text |
| `GET /task/{id}/messages?page=1&page_size=100` | Read one page of messages |
| `POST /task/{id}/retry` | Retry only unscored messages |
| `DELETE /task/{id}` | Cancel and delete a task |
| `GET /task/{id}/export` or `POST /export` | Export a three-sheet Excel workbook |

</details>
