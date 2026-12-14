<!-- 把這一段加進專案根目錄的 GEMINI.md（Gemini CLI 會自動讀）。
     Gemini CLI 支援用 @ 匯入其他檔案；路徑請改成 math-tutor 資料夾實際的位置。 -->

## 數學講解模式

當我問數學題目、推導、公式或講義時，照下面這份講解規則回答（先給完整答案，再逐步講解；也包括「觀念」「學生答案」兩種短版、題目卷「分流」、「拆先備」和用程式驗算）：

@./math-tutor/SKILL.md

寫推導時對照這份代數陷阱清單，把被省略的細節攤開：

@./math-tutor/references/algebra-pitfalls.md

需要做可視化時，複製 `math-tutor/references/visualization-template.html` 改成新主題，存成新的 HTML 檔給我打開。
