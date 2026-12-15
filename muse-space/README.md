# 數學講解室 — Muse 空間客製化版

這個目錄是 Muse 空間「數學講解室」（slug：`shu-xue-jiang-jie-shi`）的完整原始碼快照，
放在 `zhi816/Math-Tutor` 的 **`dev_muse`** 分支。

## 跟 main 原版的關係

- `main` 是 Claude 原版：根目錄的 `README.md`、`SKILL.md`、`app/math-chat.html`、
  `prompts/`、`references/` 等，**不在這裡修改，也不要把這裡的東西推到 main**。
- Muse 版的版面與底層跟原版不同、需要客製化，所以屬於 Muse 的修改都放這條分支、
  這個目錄。之後 Muse 改版（改空間）都同步推送到 `dev_muse` 的 `muse-space/`。
- `main` 有新的講解規則時，經使用者確認後才同步進空間，不自動套用。
  例：main 的 730a736「學生答案：作答只放手寫內容且不跳步，講解另外收合，不驗算」
  空間尚未同步（空間依前一版 207e52e 復刻），待使用者確認。

## Muse 版跟原版不同的地方

- 底層：原版 `window.claude`（sample／db／downloads／mcp）換成 Muse 空間機制——
  伺服器端 actions（`server/src/actions.ts`）、空間資料庫（chats／courses／kv／jobs 表）、
  `ctx.inference` 生成。對話、課程記號、研究方向、複習卡存空間 DB。
- 背景生成：講解、分流、問這一步、記號整理都是伺服器背景工作（jobs 表）。
  送出當下先存使用者訊息與附件再排隊，離開畫面、切換對話、關 App 不會取消；
  同一對話依序排隊、不同對話並行；失敗保留輸入與附件可重試或略過，停止鈕可取消；
  回來還原離開前那場對話，列表標示處理中／已完成／處理失敗。
- 輸入列：永遠單列緊湊版（＋／講法 pill／輸入框／送出同一列），多行才長高（上限 5 行），
  鍵盤打開時貼齊可見畫面底部、不留黑空；狀態改輸入列上方細列，不遮內容。
- 上傳附件：PDF 頁面與圖片改小縮圖橫列，點按放大，不再整頁大圖堆疊。
- 難題模式：不是換更強的模型，而是提示詞要求拆更細、先自我驗算，介面上有寫明。
- 回答一次整份出現，沒有逐字串流。
- 講解規則、提示詞（RULES／SPLIT_RULES／NOTATION_RULES／MODE_RULES）、@@ 區塊格式、
  方格計算紙＋螢光筆介面、三種講法、題目卷分流、問這一步／拆先備、課程記號表、
  複習卡、互動圖、Markdown 匯出，照原版保留（`client/src/mathchat.ts`、`markup.ts`、`mathchat.css`）。

## 快照內容

重建空間需要的檔案：`client/`、`server/` 原始碼、`drizzle/` migration、
`space.json`、`package.json`、`bun.lock`、`bunfig.toml`、tsconfig、`AGENTS.md`、`DATA-PLAN.md`。

不含：資料庫與對話資料（`app.db`）、`node_modules/`、build 輸出（`dist/` 等）、
audits、icon 等二進位資產。

注意：`package.json`／`bun.lock` 裡有 Muse 執行環境的 `file:` 本機路徑相依
（`@hatch/space-sdk`、katex、dompurify 等），這是空間在 Muse 裡建置用的，
離開 Muse 環境不能直接 `bun install`；快照照原樣保留，方便在 Muse 裡還原。
