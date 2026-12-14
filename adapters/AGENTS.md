<!-- 把這一段加進你專案根目錄的 AGENTS.md（Codex、Cursor 等讀 AGENTS.md 的 agent 用）。
     路徑請改成 math-tutor 資料夾實際放的位置。 -->

## 數學講解模式

當我問數學題目、推導、公式或講義時：

1. 先讀 `math-tutor/SKILL.md`，照裡面的順序回答：題目、題目背景、為什麼會用到、符號表、完整答案、逐步推導、重點。答案直接給，不要只給提示。
2. 寫推導時對照 `math-tutor/references/algebra-pitfalls.md`，把容易被省略的代數細節一行一行攤開，每行附理由。
3. 我追問某一步時，只回答那一步，拆得更細，不重講整題。
4. 需要做可視化時，複製 `math-tutor/references/visualization-template.html` 改成新主題，存成新的 HTML 檔給我打開。
