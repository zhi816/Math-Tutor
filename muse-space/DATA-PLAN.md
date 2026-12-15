# Data Plan

## Context provenance
- `幫我做空間網址在https://github.com/zhi816/Math-Tutor`（使用者原話；依該私人倉庫復刻「數學講解室」）
- 研究報告（research_notes/math-tutor-repo/report.md）：倉庫已提取，`app/math-chat.html`（118,774 bytes）是復刻主體，介面、CSS、互動邏輯、提示詞（RULES/SPLIT_RULES/NOTATION_RULES/MODE_RULES）、@@ 區塊解析、KaTeX、math.js 驗算、互動圖 SVG、題目卷分流、課程記號、複習卡、匯出 Markdown 全保留；原版 window.claude 的 sample/db/downloads/mcp 換成空間機制；研究方向預設「低資源機器翻譯研究（NLP 實驗室，監督式 Seq2Seq）」；不留「要在 Claude 裡打開」文案。
- README.md 功能清單與「方格計算紙＋一支螢光筆」主題照原版。

## Tested sources
### ctx.inference.complete（空間伺服器端生成）
**Used by**: generate action（講解、拆題分流、單/多題判斷、記號整理）
**Test command**: `printf 'const r = await ctx.inference.complete("Reply: @@答案 2", { schema: z.object({ text: z.string() }) }); return r;' | bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js`
**Sample output**: `{"text":"@@答案 2"}`
**Processing**: schema 固定 `{text:string}`，提示詞沿用原版 RULES 等原文與 @@ 區塊格式；圖片以 JPEG/PNG base64 傳入（InferenceImageInput 只收 jpeg/png），前端先縮圖轉 JPEG。無模型分級：難題模式改為提示詞要求拆更細、先自我驗算，UI 文案照實說明，不假裝換模型。無串流：保留「正在寫答案…」狀態，停止鈕在前端中止等待。

### 原版檔案（研究目錄提取檔）
**Used by**: client 移植（markup/CSS/JS 邏輯）
**Test command**: 直接讀 `app/math-chat.html` 全文 1482 行、README、report.md
**Sample output**: CSS 主題變數、RULES 提示詞、parse/verify/renderPlot/splitSheet/send 等完整邏輯；window.claude 使用點僅 sample/db/downloads/mcp/user 五處
**Processing**: 以腳本抽取 style/body/script 移植進 client，僅改接生成與保存層、匯出下載、錯誤文案；KaTeX/math.js/DOMPurify 改 npm 打包（katex、mathjs、dompurify），PDF 維持原版延遲載入 pdf.js（cdn.jsdelivr.net，含 worker），字型沿用 Google Fonts Noto Sans/Serif TC。

## Long-term data behavior
- **Refresh policy**: 無外部資料刷新；對話/記號/研究方向/複習卡存空間 DB（chats、courses、kv 表），重開還在。
- **Growth**: 對話列表上限 200 筆（原版行為），單對話保存上限沿原版 SOFT_DOC 提示。
- **Ordering**: 對話依更新時間新到舊。
- **Time semantics**: 時間戳為 epoch ms，列表以 zh-TW 本地格式顯示。

## Rejected approaches
- **Tried**: 用 React 重寫全部 UI
  **Why rejected**: 原版 1482 行已完整實作所有互動，照原樣移植最忠實且風險低；只換生成/保存介面。

## 2026-12-15 輸入框與背景生成
- 輸入列改永遠單列（＋／講法 pill／輸入框／送出），多行才長高（上限 5 行）；鍵盤打開時以 visualViewport 貼齊可見畫面底部、拿掉底部預留，不留黑空。狀態改輸入列上方細列；上傳圖／PDF 頁面改小縮圖橫列、點按放大。
- 生成改伺服器背景工作（jobs 表）：submitJob 先持久化使用者訊息＋附件（prompt 與圖片存 payload）再排隊，ctx.agent.spawnTask 啟動的背景任務呼叫 runJob 在伺服器端跑 ctx.inference 並把結果寫回對話 body；離開畫面／切換對話／關 App 不取消。同一對話依序排隊、不同對話並行；失敗保留輸入與附件可重試或略過；停止鈕取消背景工作。前端輪詢 getJobs 接狀態、對話列表標示處理中／已完成／處理失敗，開啟時還原上次對話（meta.lastChat）。講義記號整理同走背景工作。模式參考小說空間 generation_jobs 的 spawnTask＋lease＋recovery 做法。

## 2026-12-15 Muse 專屬分支 dev_muse
- 使用者指定：Muse 版版面與底層跟 main 的 Claude 原版不同、需要客製化，屬於 Muse 的修改都放 zhi816/Math-Tutor 的 `dev_muse` 分支，不要推 main；之後改版都同步到該分支 `muse-space/` 目錄（完整原始碼快照，不含資料庫、對話、node_modules、build 輸出與 icon 等二進位資產），repo 根目錄原版檔案保留原樣。
- `dev_muse` 從 main 730a73601e31 切出；該提交「學生答案：作答只放手寫內容且不跳步，講解另外收合，不驗算」空間尚未同步（空間依前一版 207e52e 復刻），經使用者確認才套用。main 有新規則時同樣經使用者確認才同步進空間。
