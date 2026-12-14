# 數學講解老師 math-tutor

一套可以帶著走的數學講解規則。學任何數學都能用：微積分、線性代數、機率統計、證明、最佳化、機器學習、強化學習。它**先給完整答案，再一步一步講到你懂**：

- **固定順序**：題目、題目背景、為什麼會用到這個方法、符號表、答案、逐步推導、重點。
- **符號表**：題目和推導裡的每個符號都講：怎麼讀、在這題代表什麼。
- **攤開隱藏代數**：每個等號後面寫出用了哪條規則，專抓講義跳過的那一行（正負號、係數、換指標、連鎖律、逆矩陣、期望值）。
- **針對一步追問**：問哪一步就只講那一步，拆得更細，必要時代簡單數字示範。
- **可視化**：需要時附 SVG，或做一頁手機能開的互動 HTML。

## 檔案

```
math-tutor/                               （倉庫根目錄）
├── SKILL.md                              講解規則本體（Agent Skills 格式）
├── references/
│   ├── algebra-pitfalls.md               代數陷阱清單：通用代數、求和、微積分、線代、機率、不等式，加上 ML、RL、統計、證明小節
│   └── visualization-template.html       可視化模板（單檔、免建置、KaTeX + SVG + 滑桿）
├── prompts/
│   └── condensed-system-prompt.md        濃縮版提示詞（約 600 字），貼進聊天 app 用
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

- 打字、貼 LaTeX，或拍一張題目照片。
- 回答照固定順序排成卡片，答案卡用橘框標出來，公式用 KaTeX 排版。
- 每個推導步驟下面有「問這一步」，按了會把那一步帶進輸入框，可以選「拆得更細」「用簡單數字示範」「符號是什麼意思」「為什麼可以這樣做」，或自己打問題。
- 對話會自動保存，左上「列表」可以打開舊對話接著問，也可以刪除。
- 「難題模式」用比較強的模型，比較慢。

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
