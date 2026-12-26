# Run AI review on Windows

**English** · [简体中文](./ai-review.zh-CN.md) · [Back to Love Kline](../README.md)

Curious why a line came across as caring or distant? Use your own DeepSeek API key to score each message again, read the reasons and compare the result with the local chart.

**Want to try the setup without spending anything on model calls?** Follow the three-message example through step 4 and close the preview with **×**. At that point Love Kline has sent no chat text to DeepSeek. For a free chart without setup, use the [online demo](https://love-kline.honedporcupine64.chatgpt.site).

## 1. Download and extract the project

[Download the Love Kline ZIP](https://github.com/Xxm177/love-kline/archive/refs/heads/master.zip). Right-click the ZIP, choose **Extract All**, then open the extracted project folder. Keep its files together. The Windows filenames and launcher prompts are in Chinese.

| File | What it opens |
| --- | --- |
| `开启AI精读.cmd` | The launcher and a local web page with optional AI review. Use this file for the walkthrough. |
| `心动曲线.html` | The standalone chart. It works offline. To send a review request, start the launcher above. |

## 2. Prepare your computer

Double-click **`开启AI精读.cmd`**. If a key prompt or a browser window opens, go to step 3. Stay online during the first launch while the app downloads any missing dependencies.

If the window says `未找到可用的运行环境`, the launcher needs a tool called uv to set up Python and the project's dependencies.

1. Search for **PowerShell** in the Windows Start menu and open it.
2. Paste the command below, press Enter and follow the installation prompts.

   ```powershell
   winget install --id=astral-sh.uv -e
   ```

3. Close PowerShell, open a fresh window and run `uv --version`. Once you see a version number, return to the extracted folder and double-click `开启AI精读.cmd` again.

If Windows cannot find `winget`, use the Windows instructions in the [official uv installation guide](https://docs.astral.sh/uv/getting-started/installation/). By default uv [downloads the Python version it needs](https://docs.astral.sh/uv/guides/install-python/#automatic-python-downloads). You can skip the frontend development tools.

## 3. Create a key and enter it in the launcher

1. Sign in to the [DeepSeek API keys page](https://platform.deepseek.com/api_keys). Create a key, give it a name such as `Love Kline`, then copy it and keep it private. Before requesting a review, check that your API account has credit available.
2. When the launcher displays `请输入 DeepSeek 密钥`, paste the key and press Enter. **The key stays invisible. You won't even see asterisks.** Pressing Enter with an empty field skips the key. If you see a numbered prompt about an earlier setup, enter `2` and press Enter to supply your own key.
3. When you see `心动曲线已启动`, leave the window open. Your browser should open a local address beginning with `http://127.0.0.1:`. If it doesn't, copy the full address from the launcher into your browser. The port number can change each time. Select **English** at the top right of the page.

Enter your key only in the launcher on your computer. Keep it out of the chat box, review preview, screenshots and GitHub issues. A key typed at the prompt lasts for that session. If `DEEPSEEK_API_KEY` is already configured, the launcher may open the page without prompting.

## 4. Preview three fictional messages

Paste these lines into the page the launcher opened. Choose **Chart my chat**, then **AI review** at the top right of the results.

```text
Jamie: Home safe?
Sam: Just got in. Thanks for waiting up.
Jamie: Sleep well. See you tomorrow!
```

<img src="../assets/readme/ai-preview-en.png" width="504" alt="The AI review dialog shows three lines without sender labels and a Send and analyze button">

Seeing three lines in the preview confirms that the local service is running and detected a configured key. **Only an actual API call can confirm the key works.**

Before using a real conversation, make sure you have permission to share it. The preview removes sender labels and tries to mask phone numbers, email addresses and names. Check for details it missed. You can replace a whole message with `[omitted]`. Keep the line count and order unchanged.

## 5. Send the review and compare results

Choosing **Send and analyze** calls DeepSeek and may incur charges. The local service receives your edited preview and timestamps. It forwards only the preview text and sequence numbers to DeepSeek. Your edits affect the AI scores. The browser keeps the original messages for you to revisit.

- **Read the results.** Look for the **AI review** label and expand **Messages** to see the reasons. Choose **Local** and **AI results** to compare the charts. AI explanations and Excel labels are in Chinese.
- **Fill any gaps.** If **Retry missing scores** appears, it requests only messages that still lack scores. This may incur additional charges.
- **Finish.** Choose **Delete** to remove the local review task. Press Ctrl+C in the launcher to stop the service. Deleting or canceling a task cannot recall text already sent to DeepSeek or remove downloaded files.

## How much does one review cost?

Love Kline uses `deepseek-flash` to score individual messages in batches. DeepSeek bills for input and output tokens, the units it uses to process text. These examples assume an average of 25 input and 35 output tokens per short message, including a share of the instructions and formatting, with no cache hits or retries.

| Chat length | Total input / output tokens | Off-peak | Peak |
| --- | ---: | ---: | ---: |
| 100 messages | 2,500 / 3,500 | About $0.0025 | About $0.0050 |
| 1,000 messages | 25,000 / 35,000 | About $0.0248 | About $0.0495 |

The examples use the [official USD rates](https://api-docs.deepseek.com/quick_start/pricing) per million tokens. Off-peak rates are USD 0.15 for input and USD 0.60 for output. Peak rates are USD 0.30 for input and USD 1.20 for output. Message length, output length, automatic retries and requests for missing scores can change the cost. Check your [DeepSeek account](https://platform.deepseek.com/) for actual charges.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| No AI review button, or a message about offline mode | Open the page from `开启AI精读.cmd`, then generate a chart. Look for `http://127.0.0.1:` in the address bar. |
| Missing API key | Close the launcher, reopen it and paste your key when prompted. Press Enter. |
| Cannot connect to the service | Keep the launcher open. If you restarted it, use the address from the new window. |
| The preview works but no scores come back | Check your connection, API key and credit balance. Review the [DeepSeek error guide](https://api-docs.deepseek.com/quick_start/error_codes) before trying the three-line example again. |

<details>
<summary>Check the local service without a key or chat messages</summary>

Open the project folder in File Explorer, type `powershell` in the address bar and press Enter. Run the command below.

```powershell
.\开启AI精读.cmd --check
```

The text `页面和服务检查通过` means the local page and service passed the check. The test service then stops automatically. Double-click the launcher to start a normal session.

</details>
