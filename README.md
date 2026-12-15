# math-tutor

一套可以帶著走的數學講解規則。學任何數學都能用：微積分、線性代數、機率統計、證明、最佳化、機器學習、強化學習。它**先給完整答案，再一步一步講到你懂**：

- **固定順序**：題目、題目背景、為什麼會用到這個方法、符號表、答案、逐步推導、重點。
- **符號表**：題目和推導裡的每個符號都講：怎麼讀、在這題代表什麼。
- **攤開隱藏代數**：每個等號後面寫出用了哪條規則，專抓講義跳過的那一行（正負號、係數、換指標、連鎖律、逆矩陣、期望值）。
- **針對一步追問**：問哪一步就只講那一步，拆得更細，必要時代簡單數字示範。
- **其他寫法**：符號表另外列出別的課本常用的記號，例如 $v_\pi$ 和 $V^\pi$。
- **驗算**：能用數字檢查的步驟實際算一次（有程式工具就用 SymPy），驗不過就直說。
- **三種講法**：深入（預設）、觀念＋驗算、學生答案（像學生自己寫的滿分作答，完整不跳步；每段後面附白話教學解析，灰字不用抄）。
- **題目卷分流**：整份作業先拆題，依你的研究方向標價值星等和建議講法，再一題一題講。
- **拆先備**：某一步看不懂時，往下拆它依賴的先備概念，一次一層。
- **可視化**：需要時附 SVG，或做一頁手機能開的互動 HTML。

## 檔案

```
math-tutor/                               （倉庫根目錄）
├── SKILL.md                              講解規則本體（Agent Skills 格式）
├── references/
│   ├── algebra-pitfalls.md               代數陷阱清單：通用代數、求和、微積分、線代、機率、不等式，加上 ML、RL、統計、證明小節
│   └── visualization-template.html       可視化模板（單檔、免建置、KaTeX + SVG + 滑桿）
├── prompts/
│   └── condensed-system-prompt.md        濃縮版提示詞（約 500 字），貼進聊天 app 用
├── adapters/
│   ├── AGENTS.md                         給讀 AGENTS.md 的 agent（Codex、Cursor 等）
│   └── GEMINI.md                         給 Gemini CLI
├── app/
│   └── math-chat.html                    「數學講解室」對話頁的原始檔
├── math-tutor.zip                        打包好的 skill，給 Claude.ai 上傳用
└── demo/
    └── softmax-cross-entropy.html        舊版示範頁：softmax 交叉熵的梯度為什麼是 p − y
```

## 數學講解室（對話頁）

線上版：[數學講解室](https://claude.ai/artifact/BrYCKGVyzwF2rpfs9Z7kSd)（目前是私人頁面，只有擁有者能開；要給別人用，從頁面的分享選單分享，或用 `app/math-chat.html` 自己發布一份）。

`app/math-chat.html` 是一個在 Claude 裡開的對話頁：

- **輸入**：打字、貼 LaTeX、拍照，或上傳檔案（照片、PDF、txt、md、tex）。
- **回答**：答案用雙框標出來，步驟編號在左邊，每一步標類型（代數變形、連鎖律、求和…）。符號表多一欄「其他寫法」。
- **自動驗算**：Claude 在能驗算的步驟後面附驗算式，頁面用 [math.js](https://mathjs.org) 隨機代值檢查，標「已驗算 ✓」「驗算不符」或「無法驗算」。只有數值檢查，不是符號證明。
- **三種講法**：輸入列展開後選「深入」「觀念＋驗算」「學生答案」。每份答案下面也有「學生答案」，把剛講完的整理成可交的版本：讀起來像學生自己寫的滿分作答，完整不跳步；每一段後面附白話的「教學解析」，用較小的灰字夾在旁邊，「複製」只複製要抄的；這個模式不驗算。
- **題目卷**：上傳檔案或貼上文字時，頁面會自動判斷是一題還是一整份題目卷（貼文字看題號；照片和 PDF 先讓 Claude 快速看一眼），整份的才分流，判斷錯時答案下面有一個按鈕可以改回來。分流時先拆題：每題的主題、價值星等、建議講法、一句理由、要記住的直覺，以及作業的格式規定。點一題就用那個講法開始，上方有「題目清單」和「下一題」。講子題時會一起帶上大題的題幹和表格，以及原始頁面（同一次開著頁面時），不會只拿子題那一行去解。價值依「研究方向」判斷，在選單裡設定一次就會記住。
- **追問**：每一步有「問這一步」和「拆先備」；先備概念可以再往下拆。
- **講義與記號**：每門課可以存一份記號表（自己打或從講義整理），講解會照那門課的寫法。
- **複習卡**：你按過「問這一步」「拆先備」的步驟會變成複習卡，並統計最常卡的步驟類型；之後的講解會在那些類型多拆一層。
- **互動圖**：適合畫圖的步驟會附可拖曳的點和滑桿。
- **匯出**：每題或整段對話匯出成 Markdown（複製、下載），或存成 Claude 文件。
- **介面**：照 Anthropic 開源的 [frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design) 的流程設計，主題是「方格計算紙加一支螢光筆」：介面只用灰階，唯一的顏色是螢光黃，只畫在答案和現在這一題；推導步驟串在一條細線上，答案框右下角有 ∎。輸入列平常縮成一條藥丸，點下去才長出第二排（附件、講法、送出）；講法、難題模式和記號都收在同一個從底部滑出的面板裡（會先收起鍵盤，面板跟著可見畫面調整大小，不會跑出螢幕）。往下捲時上方列會縮小，讓對話佔滿畫面。提示訊息只在需要時浮出幾秒。
- 對話、記號表、研究方向、複習卡都存在你自己的私人空間；「難題模式」用比較強的模型，比較慢。

它透過 Claude 頁面的功能呼叫 Claude，會用到你的 Claude 方案用量。只能在 Claude 裡打開，下載下來直接用瀏覽器開不能提問。

## 怎麼用在其他地方

### 1. 支援 Agent Skills 的工具（Claude Code、Claude.ai 等）

SKILL.md 是 [Agent Skills](https://agentskills.io) 開放格式：一個資料夾、一份有 `name` 和 `description` 的 SKILL.md，參考檔放旁邊。agent 會依 description 自己判斷什麼時候載入。

- **Claude Code**：最快是 `git clone https://github.com/zhi816/Math-Tutor ~/.claude/skills/math-tutor`。或手動把整個 `math-tutor` 資料夾放到 `~/.claude/skills/math-tutor/`（所有專案都能用），或專案裡的 `.claude/skills/math-tutor/`。
- **Claude.ai／Claude 桌面版**：下載這個倉庫裡的 `math-tutor.zip`，上傳到設定的 Skills（技能）區。
- **其他支援 Agent Skills 的 agent**：把資料夾放進它的 skills 資料夾，路徑以它的文件為準。

### 2. 讀 AGENTS.md 或 GEMINI.md 的命令列 agent

- **Codex、Cursor 等**：把 `math-tutor` 資料夾放進專案，再把 `adapters/AGENTS.md` 的內容貼進專案根目錄的 `AGENTS.md`。
- **Gemini CLI**：同樣放好資料夾，把 `adapters/GEMINI.md` 的內容貼進專案根目錄的 `GEMINI.md`，裡面用 `@./math-tutor/SKILL.md` 匯入整份規則。

### 3. 聊天 app（ChatGPT、Gemini、Claude Projects）

把 `prompts/condensed-system-prompt.md` 的內容貼進 ChatGPT 自訂 GPT 或專案指令、Gemini 的 Gem 指令，或 Claude Project 的 instructions。想要更完整，把 `references/algebra-pitfalls.md` 一起上傳成知識檔。

## 怎麼問最有效

- 直接貼題目或拍照，它會先把題目重寫一次，確認讀對了再解。
- 看到哪一步不懂，就說「第 3 步怎麼來的」或「這裡的 $\gamma$ 是什麼」。
- 想看數字怎麼跑，說「用簡單的數字代進去示範這一步」。

## 自己做可視化

複製 `references/visualization-template.html`，改檔案開頭註解標的三處：標題、`STEPS`（每一步的說明、LaTeX 和理由）、`draw()`（用滑桿參數畫 SVG）。推導預設全部展開；想一行一行看，把 `shown` 改成從 0 開始。手機瀏覽器直接打開就能用。
