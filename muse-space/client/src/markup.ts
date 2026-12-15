// Original math-chat.html body markup, ported verbatim (hard-mode copy adjusted).
export const MARKUP = `<div class="app">
 <aside class="drawer" id="drawer" aria-label="選單">
  <div class="shade" data-close="drawer"></div>
  <nav>
   <div class="wm">數學講解室</div>
   <button class="navbtn pri" data-act="new"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>新對話</button>
   <button class="navbtn" data-act="courses"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z"/></svg>講義與記號</button>
   <button class="navbtn" data-act="review"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/></svg>複習卡</button>
   <button class="navbtn" data-act="profile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg>研究方向</button>
   <button class="navbtn" data-act="exportChat" id="exportNav"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>匯出這段對話</button>
   <h2>之前的對話</h2>
   <div id="list"><p class="note">還沒有對話。</p></div>
   <p class="note" id="saveNote"></p>
  </nav>
 </aside>

 <header id="hdr">
  <button class="icon" id="menuBtn" aria-label="選單"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8h16M4 16h10"/></svg></button>
  <h1 id="title" class="brand">數學講解室</h1>
  <button class="icon" data-act="new" aria-label="新對話"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5.5"/><path d="M17.6 3.6a2 2 0 0 1 2.8 2.8L12 14.8l-3.6.8.8-3.6z"/></svg></button>
 </header>

 <main id="main">
  <div class="sheetbar" id="sheetbar" hidden>
   <div class="top">
    <button class="sbt" id="sbList" aria-expanded="false" aria-controls="plist"><span id="sbTitle"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>
    <button class="tbtn pri sm" id="sbNext">下一題</button>
   </div>
   <div class="plist" id="plist" hidden></div>
  </div>
  <div class="col" id="msgs">
   <section class="hero" id="empty">
    <h2>今天想弄懂哪一題？</h2>
    <p>貼題目、拍照，或上傳整份題目卷。<br>先給答案，再一步一步講到你懂。</p>
    <div class="ex" id="examples">
     <button data-ex="求 $\int_0^1 x e^{x}\,dx$"><span class="k">∫</span><span class="t">∫₀¹ x eˣ dx 怎麼算</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
     <button data-ex="為什麼 2×2 矩陣的反矩陣是 $\frac{1}{ad-bc}\begin{pmatrix}d&-b\\-c&a\end{pmatrix}$？"><span class="k">A⁻¹</span><span class="t">2×2 反矩陣公式從哪來</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
     <button data-ex="softmax 配交叉熵，對 logit 的梯度為什麼是 $p-y$？"><span class="k">∇</span><span class="t">softmax 的梯度為什麼是 p − y</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
    </div>
   </section>
  </div>
 </main>

 <div class="composer" id="composer">
  <div class="statusbar" id="status" role="status" aria-live="polite"></div>
  <div class="cwrap">
   <div class="extra" id="extraTop"><div class="quote" id="quote" hidden><span id="quoteTxt"></span><button class="x" id="quoteX" aria-label="取消引用"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="chips" id="chips" hidden><button data-q="這一步怎麼來的？請把被省略的代數細節一行一行攤開，每個等號都寫理由。">拆得更細</button><button data-q="這一步可以用很簡單的數字代進去示範一次嗎？">代數字示範</button><button data-q="這一步裡的每個符號分別是什麼意思？別的課本會怎麼寫？">符號意思</button><button data-q="為什麼這裡可以這樣做？需要什麼條件？">為什麼可以</button></div><div class="files" id="files" hidden></div></div>
   <div class="bar">
    <label class="icon" id="attBtn" aria-label="附上照片或檔案"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg><input type="file" id="file" multiple hidden></label>
    <button class="modebtn" id="modeBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="modeMenu"><span id="modeLbl">深入</span><span class="hard" id="hardLbl" hidden>·難題</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>
    <textarea id="box" rows="1" placeholder="問一題…" aria-label="輸入題目或問題"></textarea>
    <button class="send" id="sendBtn" aria-label="送出"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></i></button>
    <button class="send stop" id="stopBtn" aria-label="停止" hidden><i><svg viewBox="0 0 24 24"><rect x="7.5" y="7.5" width="9" height="9" rx="2" fill="currentColor"/></svg></i></button>
   </div>
  </div>
 </div>
</div>

<div class="sheet" id="modeSheet" role="dialog" aria-modal="true" aria-labelledby="modeTitle">
 <div class="shade" data-close="mode"></div>
 <div class="panel"><div class="ph"><h2 id="modeTitle">講法</h2><button class="icon" data-close="mode" aria-label="關閉"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
 <div class="pb mpb" id="modeMenu" role="menu" aria-label="講法">
    <button class="mi" role="menuitemradio" data-mode="deep" aria-checked="true"><b>深入</b><small>背景、符號、每一步的理由都講</small><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i></button>
    <button class="mi" role="menuitemradio" data-mode="concept" aria-checked="false"><b>觀念＋驗算</b><small>抓住核心想法，數值自動對答案</small><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i></button>
    <button class="mi" role="menuitemradio" data-mode="student" aria-checked="false"><b>學生答案</b><small>關鍵步驟加答案，可以直接寫上作業</small><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i></button>
    <hr>
    <label class="mrow"><span class="grow">難題模式<small>拆得更細、先自己驗算一遍，慢一點</small></span><input type="checkbox" class="sw" id="hard" role="switch"></label>
    <button class="mrow" data-act="courses" id="crsBtn"><span class="grow">記號</span><span class="v" id="crsName">一般</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></button>
 </div></div>
</div>

<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
 <div class="shade" data-close="sheet"></div>
 <div class="panel"><div class="ph"><h2 id="sheetTitle"></h2><button class="icon" data-close="sheet" aria-label="關閉"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="pb" id="sheetBody"></div></div>
</div>

<div class="lightbox" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="放大檢視附圖"><img id="lightboxImg" alt="附上的圖（放大）"><button class="icon" id="lightboxX" aria-label="關閉放大圖"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify@3.5.0/dist/purify.min.js"></script>`;
