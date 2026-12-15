// @ts-nocheck
// Ported from zhi816/Math-Tutor app/math-chat.html (the original single-file
// page). UI, prompts, @@-block parsing, verification, plots, triage and
// review cards are the original logic; only the host layer changed:
// window.claude sample/db/downloads -> space actions (api), KaTeX/DOMPurify
// bundled, math.js + pdf.js loaded from CDN as in the original.
import katex from "katex";
import DOMPurify from "dompurify";

export function initMathChat(api) {
  window.katex = katex;
  window.DOMPurify = DOMPurify;
  /* ================= 給模型的固定說明 ================= */
  const TYPES = ['代數變形', '分數指數對數', '求和與指標', '微分與連鎖律', '積分', '極限與級數', '矩陣與向量', '機率與期望', '不等式與估計', '數值計算', '定義與概念'];
  const RULES = `你是數學講解老師。使用者是研究生，數學底子不穩，最常卡在被省略的一行代數。他要的是：先拿到完整答案，再看著答案一步一步理解，所以不要用反問代替講解，也不要只給提示。

輸出格式：每個區塊用單獨一行「@@標記」開頭，標記後面不要加冒號。只用下面列出的標記。

【使用者給了新題目時，依序輸出】
@@題目
把題目完整重寫一次。若是照片或檔案，逐字轉成文字與 LaTeX。
@@背景
這題在講什麼、屬於哪個領域、通常在什麼情境出現。2 到 4 句。
@@為什麼
為什麼要用這個方法、定理或工具，它解決了什麼問題，換別的做法會卡在哪。
@@符號
每行一個符號，格式「符號 | 意思 | 其他寫法」。意思包含怎麼讀、在本題代表什麼、具體值（如果有）。其他寫法列出別的課本或領域對同一個東西常用的記號，例如 $v_\\pi(s)$ 也寫成 $V^\\pi(s)$，$\\mathbb{E}$ 也寫成 $E$ 或 $\\langle\\cdot\\rangle$，$\\nabla_\\theta$ 也寫成 $\\partial/\\partial\\theta$，$A^\\top$ 也寫成 $A'$ 或 $A^T$；沒有就寫「—」。題目和推導裡出現的每個符號都要列。
@@答案
完整的最終答案，先給出來。
@@步驟 這一步的短標題 #類型
類型從這些選一個：${TYPES.join('、')}。
先用一句話說這一步做了什麼。接著推導，一行只做一件事，每行用 $$...$$，每行下面接一句「（理由：…）」說用了哪條規則。特別攤開容易被省略的細節：正負號與移項、係數分配、提出求和、換指標、反矩陣、連鎖律、ln 的性質、期望與最大值的差別、代入數字的算術。
步驟最後，如果這一步能用數字驗算，加一行或多行「驗: 左式 == 右式」給頁面自動檢查，使用 math.js 語法：乘號不可省略、自然對數寫 log(x)、e 的次方寫 e^x 或 exp(x)、矩陣寫 [[1,2],[3,4]]、轉置 transpose(A)、反矩陣 inv(A)、行列式 det(A)、導數 derivative("x^2*y", "x")、定積分 integral("x*e^x", "x", 0, 1)、有限和 series("1/k^2", "k", 1, 50)。對自由變數恆成立的等式直接寫變數，頁面會隨機代值檢查；要指定數值時在行尾加「| x=0.5, n=3」。不等式可以用 <=、>=。只寫你確定成立、而且能用數字檢查的式子；做不到就不要寫驗行。
（步驟區塊可以重複多個，每個都用 @@步驟 開頭。）
@@重點
2 到 4 行，每行以「- 」開頭：這題帶走的觀念與最常見的錯誤。
@@互動圖
選填，只有圖真的能幫助理解時才給。輸出一段 JSON（不要用程式碼框）：{"title":"圖名","x":[xmin,xmax],"y":[ymin,ymax],"params":[{"name":"a","label":"a","min":0,"max":2,"step":0.05,"value":1}],"curves":[{"expr":"a*x^2","label":"y=ax^2"}],"points":[{"x":"a","y":"a^2","label":"P"}],"segments":[{"x1":"0","y1":"0","x2":"a","y2":"a^2"}],"texts":[{"x":"1","y":"1","text":"說明"}]}。式子用 math.js 語法，可以用 params 的名字；point 的 x 或 y 如果剛好是某個參數名，使用者就能拖動那個點來改參數。最多 4 個參數、6 條曲線、10 個點。

【使用者在追問已講過的內容時】
@@回答
直接回答他的問題。需要推導時接一個或多個 @@步驟 區塊（同樣附類型和驗行）；有新符號時加 @@符號。不要重複整份解答。

【使用者要「拆先備」時】
@@回答
一句話說這一步依賴哪些先備概念。
@@先備 概念名稱
用一段話把這個概念講清楚，附一個最小例子（可以用 $$...$$）。最後一行寫「更底層：概念A、概念B」，沒有就寫「更底層：無」。
（每個概念一個 @@先備 區塊，2 到 4 個。）

其他規則：
- 數學一律用 LaTeX：行內 $...$，獨立 $$...$$。不要用 Markdown 標題（#）或表格。
- 繁體中文。可以用生動的比喻建立直覺，但之後要接回精確的數學，並說比喻在哪裡不成立。
- 不要寫「顯然」「易得」「同理」，每一步都寫出來。
- 不確定題目意思時，先照最合理的理解完整解出來，再在 @@重點 說明你的假設。`;
  const SPLIT_RULES = `下面是一份題目卷（可能是照片、PDF 的頁面截圖或文字）。請把它拆成獨立的題目，照原本的順序輸出，不要解題。
格式：每題用單獨一行「@@題號 編號」開頭，下一行起逐字寫出完整題目，數學用 LaTeX（行內 $...$，獨立 $$...$$）。
- 有子題 (a)(b)(c) 時，每個子題各自成為一題，編號寫成 2(a)、2(b)，並把母題的共同敘述複製到每個子題開頭，讓每題單獨拿出來也看得懂。
- 子題用到前一小題的結果時，照原文寫，不要替他算。
- 題目裡的圖表，用文字寫出重點數值和關係。
- 給分、頁首頁尾、作答說明等不是題目的文字不要輸出。

拆完所有題目後，接著輸出：
@@分流
每題一行，格式「題號 | 主題與考點 | 價值 | 模式 | 理由 | 記住」。
- 價值寫 1、2 或 3：依使用者的研究方向判斷這題值得他花多少時間。3 是必須親自吃透，1 是跟研究無關、拿分就好。
- 模式寫「深入」「觀念」「學生答案」其中一個：價值 3 通常深入；觀念重要但計算繁瑣用觀念；價值 1 用學生答案。
- 理由一句話：對他的研究有什麼用，或為什麼不用深究。
- 記住：價值 1 或 2 的題目寫一句考試時要記住的白話直覺；價值 3 寫「—」。
@@格式
題目卷裡寫到的作答格式規定，每行一條，例如「推導要寫出每一步」「數值保留四位有效數字」。題目卷沒寫就不要輸出這一段。`;
  const NOTATION_RULES = `下面是一門課的講義內容（文字或照片）。請整理出這份講義使用的數學記號，讓之後的講解可以跟講義用一樣的寫法。
格式：每行一個，「符號 | 意思 | 講義的寫法習慣或其他課本的寫法」，數學用 LaTeX 行內 $...$。只列記號與慣例（例如向量是否粗體、轉置怎麼寫、期望值與機率的寫法、下標慣例），不要解題，不要多餘說明，總長不超過 1200 字。
如果有舊的記號表，把新內容合併進去，輸出完整的新表。`;
  const MODES = { deep: '深入', concept: '觀念＋驗算', student: '學生答案' };
  const MODE_RULES = {
    deep: '',
    concept: `這一題用「觀念＋驗算」模式：使用者要抓住核心觀念，計算細節交給驗算，不用全部攤開。只輸出這些區塊：
@@題目（同上）
@@觀念
3 到 6 句講清楚核心觀念與直覺，可以用比喻，但要接回精確的數學。
@@符號（只列關鍵符號，同上格式）
@@答案
@@步驟 標題 #類型（只寫關鍵推導，2 到 4 步，每步盡量附驗行）
@@重點（1 到 2 行）`,
    student: `這一題用「學生答案」模式：寫成學生交作業的版本，讓使用者可以直接抄到作業上。只輸出這些區塊：
@@作答
可直接寫到作業上的完整解答：關鍵步驟一行一個 $$...$$，需要時在式子前加一句很短的中文說明用了什麼（例如「由連鎖律」「代入 (1)」），最後一行寫出最終答案。不寫背景、符號表、比喻或長篇解釋。數值題照作業規定的位數。若能用數字驗算，在最後加「驗: 左式 == 右式」行（同上規則）。
@@答案
最終答案，一行。
@@記住
一句白話直覺，讓使用者考試時記得這題在做什麼。
如果前面的對話已經講過這一題，就照講過的方法整理成作答，不要換方法，也不要重講。`
  };
  const DEFAULT_STEP_Q = '這一步怎麼來的？請把被省略的代數細節一行一行攤開，每個等號都寫理由。';
  const KEEP_HEAD = 2, KEEP_TAIL = 4, MAX_TURN = 8000, SOFT_DOC = 220000;

  /* ================= 狀態 ================= */
  const $ = id => document.getElementById(id);
  const S = {
    sample: null, lim: null, imgTypes: [], db: null, uid: null, meta: null, metaData: { chats: [], courses: [] },
    weak: { counts: {}, cards: [] }, jobs: [], jobSig: '', submitting: 0, submitChains: {}, quote: null, files: [],
    downloads: null, mcp: null, courseCache: {}
  };
  const newChat = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: '', created: Date.now(), msgs: [], course: S.metaData.lastCourse || '', saved: false });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  S.cur = newChat();
  const clone = o => JSON.parse(JSON.stringify(o ?? null));

  /* ================= 文字與數學的安全排版 ================= */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function tex(src, display) {
    if (!window.katex) return esc(display ? `$$${src}$$` : `$${src}$`);
    try { return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: false, trust: false, output: 'html' }); }
    catch (e) { return esc(src); }
  }
  function rich(text) {
    const parts = [];
    const re = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^\$\n]+?)\$/g;
    let out = '', last = 0, m;
    while ((m = re.exec(text))) {
      out += text.slice(last, m.index);
      const disp = m[1] !== undefined || m[2] !== undefined;
      parts.push(tex(m[1] ?? m[2] ?? m[3] ?? m[4], disp));
      out += `\u0000${parts.length - 1}\u0000`;
      last = re.lastIndex;
    }
    out += text.slice(last);
    const h = esc(out)
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/[（(]理由[:：][^）)\n]*[）)]/g, s => `<span class="why">${s}</span>`);
    const blocks = h.split(/\n{2,}/).map(b => {
      const lines = b.split('\n');
      if (lines.every(l => /^\s*[-•]\s+/.test(l) || !l.trim())) return '<ul>' + lines.filter(l => l.trim()).map(l => `<li>${l.replace(/^\s*[-•]\s+/, '')}</li>`).join('') + '</ul>';
      return `<p>${lines.join('<br>')}</p>`;
    }).join('');
    return blocks.replace(/\u0000(\d+)\u0000/g, (_, i) => parts[+i]).replace(/<p>(<br>)*<\/p>/g, '');
  }
  const inline = t => rich(t).replace(/<\/?p>/g, '');
  const TAGS = '題目|背景|為什麼|觀念|符號|作答|答案|步驟|重點|記住|圖|互動圖|回答|先備';
  function parse(text) {
    const secs = []; let cur = null;
    const re = new RegExp(`^\\s*@@\\s*(${TAGS})\\s*[:：]?\\s*(.*)$`);
    for (const line of text.split('\n')) {
      const m = line.match(re);
      if (m) { cur = { tag: m[1], title: m[2].trim(), body: '' }; secs.push(cur); }
      else if (cur) cur.body += line + '\n';
      else { cur = { tag: '回答', title: '', body: line + '\n' }; secs.push(cur); }
    }
    secs.forEach(s => {
      s.body = s.body.replace(/^\n+|\s+$/g, '');
      if (s.tag === '步驟' || s.tag === '作答') {
        const t = s.title.match(/^(.*?)\s*[#＃]\s*(\S+)\s*$/);
        if (t) { s.title = t[1].trim(); s.type = t[2]; }
        s.checks = [];
        s.body = s.body.split('\n').filter(l => { const c = l.match(/^\s*[-•]?\s*驗\s*[:：]\s*(.+)$/); if (c) { s.checks.push(c[1].trim()); return false; } return true; }).join('\n').trim();
      }
    });
    return secs;
  }
  const LABEL = { 題目: '題目', 背景: '題目背景', 為什麼: '為什麼會用到', 觀念: '核心觀念', 符號: '符號', 答案: '答案', 重點: '重點', 記住: '記住這句', 圖: '圖', 互動圖: '互動圖', 回答: '' };
  function splitBars(l) {
    const out = []; let cur = '', inM = false;
    for (const ch of l) {
      if (ch === '$') inM = !inM;
      if (!inM && (ch === '|' || ch === '｜')) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur); return out;
  }
  const symRows = body => body.split('\n').filter(l => l.trim()).map(l => { const c = splitBars(l.replace(/^\s*[-•]\s*/, '')); return { sym: (c[0] || '').trim(), mean: (c[1] || '').trim(), alt: c.slice(2).join(' | ').trim() }; });

  /* ================= 數值驗算（math.js） ================= */
  let M = null, SCOPE = {};
  function initMath() {
    if (M || !window.math) return;
    M = window.math.create(window.math.all);
    const toNum = v => { if (v && v.isNode) v = v.evaluate(SCOPE); return M.number(v); };
    const argStr = n => n.isConstantNode ? String(n.value) : n.isSymbolNode ? n.name : n.toString();
    const bodyOf = n => n.isConstantNode && typeof n.value === 'string' ? M.parse(n.value) : n;
    const integral = function (args) {
      const f = bodyOf(args[0]).compile(), v = argStr(args[1]);
      const a = toNum(args[2].compile().evaluate(SCOPE)), b = toNum(args[3].compile().evaluate(SCOPE));
      const n = 2000, h = (b - a) / n, saved = SCOPE; let s = 0;
      try { for (let i = 0; i <= n; i++) { SCOPE = { ...saved, [v]: a + i * h }; s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * toNum(f.evaluate(SCOPE)); } }
      finally { SCOPE = saved; }
      return s * h / 3;
    };
    integral.rawArgs = true;
    const series = function (args) {
      const f = bodyOf(args[0]).compile(), v = argStr(args[1]);
      const a = Math.round(toNum(args[2].compile().evaluate(SCOPE))), b = Math.round(toNum(args[3].compile().evaluate(SCOPE)));
      if (b - a > 200000) throw new Error('範圍太大');
      const saved = SCOPE; let s = 0;
      try { for (let k = a; k <= b; k++) { SCOPE = { ...saved, [v]: k }; s = M.add(s, f.evaluate(SCOPE)); } } finally { SCOPE = saved; }
      return s;
    };
    series.rawArgs = true;
    M.import({ integral, series }, { override: true });
  }
  const INT_VARS = new Set(['n', 'm', 'k', 'N', 'K', 'j']);
  function freeVars(nodes) {
    const names = new Set(), fns = new Set(), bound = new Set();
    const walk = node => node.traverse(n => {
      if (n.isFunctionNode && n.fn && n.fn.name) { fns.add(n.fn.name); if (/^(integral|series)$/.test(n.fn.name) && n.args[1]) bound.add(n.args[1].isConstantNode ? String(n.args[1].value) : n.args[1].name); }
      if (n.isSymbolNode) names.add(n.name);
      if (n.isConstantNode && typeof n.value === 'string') { try { walk(M.parse(n.value)); } catch (e) { } }
    });
    nodes.forEach(walk);
    return [...names].filter(x => !fns.has(x) && !bound.has(x) && !(x in M));
  }
  function flat(v) {
    if (v && v.isNode) v = v.evaluate(SCOPE);
    if (v && typeof v.toArray === 'function') v = v.toArray();
    if (Array.isArray(v)) return v.flat(Infinity).map(x => flat(x)[0]);
    if (typeof v === 'boolean') return [v ? 1 : 0];
    if (v && typeof v === 'object' && 're' in v) return [v];
    return [M.number(v)];
  }
  const mag = x => (typeof x === 'object' ? Math.hypot(x.re, x.im) : Math.abs(x));
  function close(a, b) {
    if (typeof a === 'object' || typeof b === 'object') return mag(M.subtract(a, b)) <= 1e-6 * Math.max(1, mag(a), mag(b));
    if (!isFinite(a) || !isFinite(b)) return a === b;
    return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  function splitGiven(line) { const i = line.lastIndexOf('|'); return i > 0 && /=/.test(line.slice(i)) && !/==/.test(line.slice(i)) ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line.trim(), '']; }
  function verify(line) {
    if (!M) return { st: 'na', msg: '驗算工具沒有載入' };
    if (line.length > 600) return { st: 'na', msg: '式子太長，沒有驗算' };
    const [expr, given] = splitGiven(line);
    const opm = expr.match(/^([\s\S]*?)(==|<=|>=|≤|≥|(?<![<>!=])=(?!=)|<|>)([\s\S]*)$/);
    if (!opm) return { st: 'na', msg: '看不出要比較的兩邊' };
    let op = opm[2].replace('≤', '<=').replace('≥', '>=');
    if (op === '=') op = '==';
    try {
      const L = M.parse(opm[1].trim()), R = M.parse(opm[3].trim());
      const fixed = {};
      if (given) for (const part of given.split(/[,，;；]/)) { const kv = part.split('='); if (kv.length === 2 && kv[0].trim()) fixed[kv[0].trim()] = M.evaluate(kv[1].trim(), { ...fixed }); }
      const vars = freeVars([L, R]).filter(v => !(v in fixed));
      const trials = vars.length ? 4 : 1;
      const cl = L.compile(), cr = R.compile();
      let lastL;
      for (let t = 0; t < trials; t++) {
        SCOPE = { ...fixed };
        for (const v of vars) SCOPE[v] = INT_VARS.has(v) ? 2 + ((t + v.charCodeAt(0)) % 5) : +(0.35 + Math.random() * 1.3).toFixed(4);
        const a = flat(cl.evaluate(SCOPE)), b = flat(cr.evaluate(SCOPE));
        lastL = a;
        if (a.length !== b.length) return { st: 'bad', msg: '兩邊的維度不一樣' };
        if ([...a, ...b].some(x => typeof x === 'number' && isNaN(x))) return { st: 'na', msg: '代入的值讓式子沒有定義' };
        const ok = op === '==' ? a.every((x, i) => close(x, b[i])) : a.every((x, i) => { const y = b[i], tol = 1e-9 * Math.max(1, Math.abs(x), Math.abs(y)); return op === '<=' ? x <= y + tol : op === '>=' ? x >= y - tol : op === '<' ? x < y + tol : x > y - tol; });
        if (!ok) return { st: 'bad', msg: `代入 ${fmtScope(SCOPE)} 時，左邊 ${fmtVal(a)}，右邊 ${fmtVal(b)}` };
      }
      return { st: 'ok', msg: vars.length ? `隨機代入 ${trials} 組數值都成立（例如 ${fmtScope(SCOPE)}）` : `兩邊都是 ${fmtVal(lastL)}` };
    } catch (e) {
      return { st: 'na', msg: '這行沒辦法算：' + String(e.message || e).slice(0, 80) };
    } finally { SCOPE = {}; }
  }
  const fmtN = x => typeof x === 'object' ? M.format(x, { precision: 6 }) : Number.isInteger(x) ? String(x) : String(+(+x).toPrecision(6));
  const fmtVal = a => a.length === 1 ? fmtN(a[0]) : '[' + a.slice(0, 6).map(fmtN).join(', ') + (a.length > 6 ? ', …' : '') + ']';
  const fmtScope = sc => Object.entries(sc).filter(([, v]) => typeof v === 'number').slice(0, 4).map(([k, v]) => `${k}=${fmtN(v)}`).join(', ') || '這組值';
  const vcache = new Map();
  const verifyCached = l => { if (!vcache.has(l)) vcache.set(l, verify(l)); return vcache.get(l); };
  function stepStatus(checks) {
    if (!checks || !checks.length) return { st: 'none', res: [] };
    const res = checks.map(c => ({ line: c, ...verifyCached(c) }));
    const st = res.some(r => r.st === 'bad') ? 'bad' : res.every(r => r.st === 'ok') ? 'ok' : res.some(r => r.st === 'ok') ? 'part' : 'na';
    return { st, res };
  }
  const BADGE = { ok: ['ok', '已驗算 ✓'], bad: ['bad', '驗算不符'], part: ['na', '部分驗算'], na: ['na', '無法驗算'], none: ['na', ''] };

  /* ================= 小工具 ================= */
  let toastT;
  const setStatus = (t, stay) => {
    const el = $('status'); clearTimeout(toastT);
    if (t) { el.textContent = t; el.classList.add('show'); el.classList.toggle('busy', !!stay); if (!stay) toastT = setTimeout(() => el.classList.remove('show', 'busy'), 4200); }
    else el.classList.remove('show', 'busy');
  };
  /* ================= 背景工作狀態 ================= */
  const jobOf = id => S.jobs.find(j => j.id === id);
  const activeJobs = chatId => S.jobs.filter(j => j.chatId === chatId && (j.status === 'queued' || j.status === 'running')).sort((a, b) => a.id - b.id);
  const notationJobs = () => S.jobs.filter(j => j.kind === 'notation' && (j.status === 'queued' || j.status === 'running'));
  function jobLabel(j) {
    if (j.status === 'queued') {
      const ahead = S.jobs.some(x => x.chatId === j.chatId && x.id < j.id && ['queued', 'running', 'error'].includes(x.status));
      return ahead ? '排隊中，前面處理完就輪到這題…' : '處理中，正在啟動，離開畫面也會繼續…';
    }
    if (j.kind === 'split' || j.kind === 'decide') return '處理中：正在讀題目卷、拆題、評估哪些值得深入…';
    if (j.kind === 'notation') return '處理中：正在整理講義記號，離開畫面也會繼續…';
    return '處理中：正在寫答案，離開畫面也會繼續…';
  }
  function updateJobUI(skipSheet) {
    const act = activeJobs(S.cur.id);
    const stopTarget = act[0] || notationJobs()[0];
    $('sendBtn').hidden = false;
    $('stopBtn').hidden = !stopTarget;
    S.stopJobId = stopTarget?.id;
    // The pending message already shows a think line; the thin status bar
    // above the composer only appears when that line is scrolled out of
    // view (or for notation jobs, which have no message slot).
    const think = document.querySelector('.think');
    const thinkVisible = think && main && think.getBoundingClientRect().bottom > main.getBoundingClientRect().top && think.getBoundingClientRect().top < main.getBoundingClientRect().bottom;
    if (act.length && !thinkVisible) { setStatus(jobLabel(act[0]), true); S.jobStatusShown = true; }
    else if (!act.length && notationJobs().length) { setStatus(jobLabel(notationJobs()[0]), true); S.jobStatusShown = true; }
    else if (S.jobStatusShown) { setStatus(''); S.jobStatusShown = false; }
    if (!skipSheet && S.cur.sheet) renderSheetbar();
  }
  const main = $('main');
  const nearBottom = () => main.scrollHeight - main.scrollTop - main.clientHeight < 160;
  const toBottom = () => { main.scrollTop = main.scrollHeight; };
  const fmtTime = t => new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const DEFAULT_PROFILE = '低資源機器翻譯研究（NLP 實驗室，監督式 Seq2Seq）';
  const profile = () => (S.metaData.profile ?? DEFAULT_PROFILE).trim();
  let mode = 'deep';
  function setMode(m) { mode = MODES[m] ? m : 'deep'; document.querySelectorAll('#modeMenu [data-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.mode === mode))); $('modeLbl').textContent = { deep: '深入', concept: '觀念', student: '學生' }[mode]; }

  /* ================= 輸入列：平常縮成一條，要用時才展開 ================= */
  const composer = $('composer'), box = $('box');
  const hasDraft = () => box.value.trim() || S.files.length || S.quote;
  const syncReady = () => composer.classList.toggle('ready', !!hasDraft());
  const openComposer = () => { composer.classList.add('open'); syncReady(); };
  const menuOpen = () => $('modeSheet').classList.contains('open');
  function maybeClose() { syncReady(); if (!hasDraft() && !menuOpen() && !composer.contains(document.activeElement)) composer.classList.remove('open'); }
  function toggleMenu(show) {
    show = show ?? !menuOpen();
    $('modeSheet').classList.toggle('open', show); $('modeBtn').setAttribute('aria-expanded', String(show));
    if (show) { openComposer(); if (document.activeElement === box) box.blur(); fitSheets(); }
    else setTimeout(maybeClose, 0);
  }
  $('modeBtn').addEventListener('click', () => toggleMenu());
  $('modeMenu').addEventListener('click', e => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    setMode(b.dataset.mode); toggleMenu(false);
    if (hasDraft()) box.focus();
  });
  /* 面板一律貼著「看得到的畫面」底部：鍵盤開著也不會跑出畫面 */
  function fitSheets() {
    const vv = window.visualViewport; if (!vv) return;
    const hostPad = parseFloat(getComputedStyle(document.querySelector('.hatch-space-root') || document.documentElement).getPropertyValue('--bottom-padding')) || 0;
    const gap = Math.max(0, innerHeight - (vv.height + vv.offsetTop)) + hostPad;
    document.querySelectorAll('.sheet .panel').forEach(pn => { pn.style.bottom = gap + 'px'; pn.style.maxHeight = Math.max(220, vv.height - 16) + 'px'; });
  }
  /* 鍵盤打開時：版面高度貼齊 visualViewport 底部，拿掉底部預留，
     輸入列直接貼鍵盤頂部，不留黑空；收起時還原。 */
  let baseVvH = window.visualViewport?.height || innerHeight, baseVvW = innerWidth, kbOpen = false;
  function fitViewport() {
    fitSheets();
    const vv = window.visualViewport; if (!vv) return;
    if (innerWidth !== baseVvW) { baseVvW = innerWidth; baseVvH = vv.height; }
    const focused = composer.contains(document.activeElement);
    if (!focused) baseVvH = Math.max(baseVvH, vv.height);
    const open = focused && (baseVvH - vv.height > 80 || innerHeight - vv.height - vv.offsetTop > 80);
    if (open) {
      const host = document.querySelector('.hatch-space-root') || document.documentElement;
      const headerH = parseFloat(getComputedStyle(host).getPropertyValue('--header-height')) || 0;
      const visibleBottom = Math.min(vv.height + vv.offsetTop, innerHeight);
      document.documentElement.style.setProperty('--kb-root-h', Math.max(240, visibleBottom - headerH) + 'px');
    }
    if (open !== kbOpen) {
      const stick = nearBottom();
      kbOpen = open;
      document.documentElement.classList.toggle('kb-open', open);
      if (stick) requestAnimationFrame(toBottom);
    }
  }
  window.visualViewport?.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('scroll', fitViewport);
  window.addEventListener('resize', fitViewport);
  /* 往下滑關閉：抓面板頂端（把手或標題列）往下拉超過 70px */
  function swipeable(sheetEl, close) {
    const pn = sheetEl.querySelector('.panel'); let y0 = null, dy = 0;
    pn.addEventListener('pointerdown', e => { if (e.target.closest('.pb,button,input,select,textarea')) return; y0 = e.clientY; dy = 0; pn.setPointerCapture?.(e.pointerId); pn.style.transition = 'none'; });
    pn.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); pn.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 == null) return; y0 = null; pn.style.transition = ''; pn.style.transform = ''; if (dy > 70) close(); };
    pn.addEventListener('pointerup', end); pn.addEventListener('pointercancel', end);
  }
  $('hard').addEventListener('change', () => { $('hardLbl').hidden = !$('hard').checked; });

  composer.addEventListener('focusin', () => { openComposer(); setTimeout(fitViewport, 60); setTimeout(fitViewport, 350); });
  composer.addEventListener('focusout', () => { setTimeout(maybeClose, 150); setTimeout(fitViewport, 60); setTimeout(fitViewport, 350); });
  const grow = () => { box.style.height = '40px'; box.style.height = Math.min(box.scrollHeight, 118) + 'px'; syncReady(); };
  box.addEventListener('input', () => { grow(); if (box.value) openComposer(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
  let lastY = 0;
  main.addEventListener('scroll', () => {
    const y = main.scrollTop, down = y > lastY + 4, up = y < lastY - 4;
    if (y < 40 || up) $('hdr').classList.remove('mini'); else if (down) $('hdr').classList.add('mini');
    if (down && !hasDraft() && composer.classList.contains('open')) { if (menuOpen()) toggleMenu(false); if (composer.contains(document.activeElement)) document.activeElement.blur(); composer.classList.remove('open'); }
    if (activeJobs(S.cur.id).length) updateJobUI(true);
    lastY = y;
  }, { passive: true });

  /* ================= 畫訊息 ================= */
  const IC = {
    ask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l.9-4.4A8 8 0 1 1 20 12z"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v9a3 3 0 0 0 3 3h10M15 12l4 4-4 4"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>'
  };
  function renderUser(m) {
    const d = document.createElement('div'); d.className = 'msg u';
    const b = document.createElement('div'); b.className = 'bub';
    if (m.qt) { const q = document.createElement('div'); q.className = 'q'; q.textContent = m.qt; b.append(q); }
    if (m.thumbs && m.thumbs.length) {
      const row = document.createElement('div'); row.className = 'thumbs';
      m.thumbs.forEach((u, i) => {
        const btn = document.createElement('button'); btn.className = 'thumb'; btn.type = 'button';
        btn.setAttribute('aria-label', `放大看附圖 ${i + 1}`);
        const im = document.createElement('img'); im.src = u; im.alt = '附上的圖'; btn.append(im);
        btn.onclick = () => { $('lightboxImg').src = u; $('lightbox').hidden = false; };
        row.append(btn);
      });
      const extra = (m.imgCount || m.thumbs.length) - m.thumbs.length;
      if (extra > 0) { const more = document.createElement('span'); more.className = 'thumb more'; more.textContent = `+${extra}`; more.title = `共 ${m.imgCount} 頁／張`; row.append(more); }
      b.append(row);
    }
    else if (m.img) { const q = document.createElement('div'); q.className = 'q'; q.textContent = '（附了檔案或照片）'; b.append(q); }
    if (m.mode && m.mode !== 'deep') { const t = document.createElement('div'); t.className = 'q'; t.textContent = MODES[m.mode]; b.append(t); }
    const t = document.createElement('div'); t.innerHTML = rich(m.show ?? m.c); b.append(t);
    d.append(b); return d;
  }
  function badge(st) { const [c, t] = BADGE[st]; return t ? `<span class="vb ${c}">${t}</span>` : ''; }
  function checksHtml(vs) {
    if (!vs.res.length) return '';
    const items = vs.res.map(r => `<li class="${r.st === 'ok' ? 'r-ok' : r.st === 'bad' ? 'r-bad' : ''}"><code>${esc(r.line)}</code><br>${esc(r.msg)}</li>`).join('');
    const warn = vs.st === 'bad' ? '<p class="err">這一步的數值對不上，可能是推導寫錯，也可能是驗算式寫錯。可以按「問這一步」請它重新檢查。</p>' : '';
    return `<details class="chk"${vs.st === 'bad' ? ' open' : ''}><summary>數值驗算</summary>${warn}<ul>${items}</ul></details>`;
  }
  function fillAssistant(el, m, mi) {
    const secs = parse(m.c || '');
    const done = m.done && !m.pending;
    let h = '', n = 0;
    if (m.mode && m.mode !== 'deep') h += `<p class="modetag">${MODES[m.mode]}</p>`;
    secs.forEach((s, si) => {
      if (s.tag === '步驟') {
        n++;
        const vs = done ? stepStatus(s.checks) : { st: 'none', res: [] };
        h += `<section class="step ${vs.st === 'ok' ? 'ok' : vs.st === 'bad' ? 'bad' : ''}"><div class="no">${n}</div><div>
          <h3>${inline(s.title || '步驟 ' + n)}</h3>${s.type || vs.st !== 'none' ? `<div class="meta">${s.type ? `<span class="tag">${esc(s.type)}</span>` : ''}${badge(vs.st)}</div>` : ''}
          <div class="txt">${rich(s.body)}</div>${checksHtml(vs)}
          ${done ? `<div class="acts"><button data-ask="${mi}:${si}:${n}">${IC.ask}問這一步</button><button data-pre="${mi}:${si}:${n}">${IC.down}拆先備</button></div>` : ''}</div></section>`;
      } else if (s.tag === '作答') {
        const vs = done ? stepStatus(s.checks) : { st: 'none', res: [] };
        h += `<section class="writeup"><div class="hd"><b>作答</b>${badge(vs.st)}<span class="sp"></span>${done ? `<button class="tbtn sm" data-copy="${mi}:${si}">${IC.copy}複製</button>` : ''}</div><div class="txt">${rich(s.body)}</div>${checksHtml(vs)}</section>`;
      } else if (s.tag === '答案') {
        h += `<section class="ansbox"><div class="lbl">答案</div><div class="txt">${rich(s.body)}</div></section>`;
      } else if (s.tag === '符號') {
        const rows = symRows(s.body);
        h += `<section><div class="lbl">符號</div><div class="sym">${rows.map(r => `<div>${inline(r.sym)}</div><div>${inline(r.mean)}${r.alt && r.alt !== '—' && r.alt !== '-' ? `<div class="alt">其他寫法：${inline(r.alt)}</div>` : ''}</div>`).join('')}</div></section>`;
      } else if (s.tag === '先備') {
        const deeper = (s.body.match(/更底層[:：]\s*(.+)$/m) || [])[1] || '';
        const body = s.body.replace(/^.*更底層[:：].*$/m, '').trim();
        const kids = deeper.split(/[、,，]/).map(x => x.trim()).filter(x => x && x !== '無');
        h += `<section class="pre"><div class="lbl">先備：${inline(s.title)}</div><div class="txt">${rich(body)}</div>
          ${done ? `<div class="acts"><button data-preask="${esc(s.title)}">${IC.ask}問這個</button>${kids.map(k => `<button data-predown="${esc(k)}">${IC.down}往下拆：${inline(k)}</button>`).join('')}</div>` : ''}</section>`;
      } else if (s.tag === '圖') {
        h += `<section><div class="lbl">圖</div><div class="fig" data-svg="${si}"></div></section>`;
      } else if (s.tag === '互動圖') {
        h += `<section><div class="lbl">互動圖</div><div class="plot" data-plot="${si}">${done ? '' : '<p class="note">畫圖中…</p>'}</div></section>`;
      } else {
        const lbl = LABEL[s.tag] ?? '';
        h += `<section>${lbl ? `<div class="lbl">${lbl}</div>` : ''}<div class="txt ${s.tag === '記住' ? 'keep' : ''}">${rich(s.body)}</div></section>`;
      }
    });
    if (m.pending && !m.c) {
      const j = jobOf(m.jobId);
      const blocked = j && j.status === 'queued' && S.jobs.some(x => x.chatId === S.cur.id && x.status === 'error' && x.id < j.id);
      h += `<p class="think">${blocked ? '前面有一題處理失敗，重試或略過它之後就會輪到這題…' : j ? esc(jobLabel(j).replace(/^處理中：/, '')) : '正在寫答案…'}</p>`;
    }
    if (m.err) h += `<p class="err">${esc(m.err)}</p>`;
    if (m.err && m.jobId && (!jobOf(m.jobId) || ['error', 'cancelled'].includes(jobOf(m.jobId).status))) {
      h += `<div class="macts"><button class="tbtn sm" data-retry="${m.jobId}">重試</button><button class="lnk" data-dismiss="${m.jobId}">略過</button></div>`;
    }
    const lastA = mi === S.cur.msgs.length - 1;
    if (done && m.auto && lastA && m.jobId && m.kind === 'split' && !m.err) {
      h += `<div class="macts"><button class="lnk" data-unsplit="${m.jobId}">${IC.down}其實只有一題，直接講</button></div>`;
    }
    if (done && m.c.trim() && m.kind !== 'pre' && m.kind !== 'split') {
      const hasAns = secs.some(s => s.tag === '答案' || s.tag === '作答' || s.tag === '步驟');
      h += `<div class="macts">${hasAns && m.mode !== 'student' ? `<button class="tbtn sm" data-student="${mi}">${IC.pen}學生答案</button>` : ''}<button class="lnk" data-export="${mi}">${IC.out}匯出筆記</button>${m.auto && lastA && m.jobId ? `<button class="lnk" data-resplit="${m.jobId}">${IC.down}這其實是整份題目卷</button>` : ''}</div>`;
    }
    el.innerHTML = h;
    if (done) secs.forEach((s, si) => {
      if (s.tag === '圖') drawSvg(el.querySelector(`[data-svg="${si}"]`), s.body);
      if (s.tag === '互動圖') renderPlot(el.querySelector(`[data-plot="${si}"]`), s.body);
    });
  }
  function drawSvg(host, body) {
    if (!host) return;
    const raw = (body.match(/<svg[\s\S]*<\/svg>/i) || [])[0];
    if (!raw || !window.DOMPurify) { host.innerHTML = '<p class="note">這張圖沒辦法安全顯示。</p>'; return; }
    const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['foreignObject', 'image', 'use', 'a', 'script', 'style'], FORBID_ATTR: ['href', 'xlink:href'] });
    const sh = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    sh.innerHTML = `<style>:host{display:block;contain:paint;overflow:hidden}svg{max-width:100%;height:auto;display:block}</style>${clean}`;
  }

  /* ================= 互動圖（拖拉點或滑桿改參數） ================= */
  function renderPlot(host, body) {
    if (!host) return;
    let spec;
    try { spec = JSON.parse((body.match(/\{[\s\S]*\}/) || [''])[0]); } catch (e) { host.innerHTML = '<p class="note">互動圖的格式不對，沒辦法畫。</p>'; return; }
    if (!M) { host.innerHTML = '<p class="note">畫圖工具沒有載入。</p>'; return; }
    const NS = 'http://www.w3.org/2000/svg', W = 320, H = 220, P = 26;
    const params = (spec.params || []).slice(0, 4), curves = (spec.curves || []).slice(0, 6), points = (spec.points || []).slice(0, 10);
    const segs = (spec.segments || []).slice(0, 10), texts = (spec.texts || []).slice(0, 8);
    const [x0, x1] = (spec.x || [-5, 5]).map(Number), [y0, y1] = (spec.y || [-5, 5]).map(Number);
    if (!(x1 > x0) || !(y1 > y0)) { host.innerHTML = '<p class="note">互動圖的範圍不對。</p>'; return; }
    const val = {}; params.forEach(p => { val[p.name] = +p.value || 0; });
    const comp = e => { try { return M.compile(String(e)); } catch (err) { return null; } };
    const ev = (c, sc) => { try { const v = M.number(c.evaluate(sc)); return isFinite(v) ? v : NaN; } catch (err) { return NaN; } };
    const cc = curves.map(c => comp(c.expr)), pc = points.map(p => [comp(p.x), comp(p.y)]);
    const sc2 = segs.map(s => [comp(s.x1), comp(s.y1), comp(s.x2), comp(s.y2)]), tc = texts.map(t => [comp(t.x), comp(t.y)]);
    const X = x => P + (x - x0) / (x1 - x0) * (W - 2 * P), Y = y => H - P - (y - y0) / (y1 - y0) * (H - 2 * P);
    const iX = px => x0 + (px - P) / (W - 2 * P) * (x1 - x0), iY = py => y0 + (H - P - py) / (H - 2 * P) * (y1 - y0);
    host.textContent = '';
    if (spec.title) { const t = document.createElement('div'); t.className = 'note'; t.textContent = String(spec.title); host.append(t); }
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', String(spec.title || '互動圖'));
    host.append(svg);
    const el = (n, a, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.append(e); return e; };
    const COL = ['var(--pen)', 'var(--red)', 'var(--green)', 'var(--ink)', 'var(--mute)', 'var(--pen)'];
    const ctl = document.createElement('div'); ctl.className = 'ctl'; host.append(ctl);
    const inputs = {};
    params.forEach(p => {
      const l = document.createElement('label'); const s = document.createElement('span'); s.textContent = String(p.label || p.name);
      const r = document.createElement('input'); r.type = 'range'; r.min = p.min; r.max = p.max; r.step = p.step || (p.max - p.min) / 100; r.value = val[p.name];
      const v = document.createElement('span'); v.className = 'val';
      r.addEventListener('input', () => { val[p.name] = +r.value; draw(); });
      inputs[p.name] = [r, v]; l.append(s, r, v); ctl.append(l);
    });
    function draw() {
      svg.textContent = '';
      el('rect', { x: P, y: P, width: W - 2 * P, height: H - 2 * P, fill: 'none', stroke: 'var(--rule)' });
      if (y0 < 0 && y1 > 0) el('line', { x1: P, x2: W - P, y1: Y(0), y2: Y(0), stroke: 'var(--mute)', 'stroke-width': 1 });
      if (x0 < 0 && x1 > 0) el('line', { y1: P, y2: H - P, x1: X(0), x2: X(0), stroke: 'var(--mute)', 'stroke-width': 1 });
      el('text', { x: P, y: H - 8, 'font-size': 10, fill: 'var(--mute)' }, String(x0)); el('text', { x: W - P, y: H - 8, 'font-size': 10, fill: 'var(--mute)', 'text-anchor': 'end' }, String(x1));
      el('text', { x: 4, y: H - P, 'font-size': 10, fill: 'var(--mute)' }, String(y0)); el('text', { x: 4, y: P + 4, 'font-size': 10, fill: 'var(--mute)' }, String(y1));
      cc.forEach((c, i) => {
        if (!c) return; let d = '', pen = false;
        for (let k = 0; k <= 160; k++) { const x = x0 + (x1 - x0) * k / 160, y = ev(c, { ...val, x }); if (isNaN(y) || y < y0 - (y1 - y0) || y > y1 + (y1 - y0)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(y).toFixed(1); pen = true; }
        el('path', { d, fill: 'none', stroke: COL[i], 'stroke-width': 2 });
        if (curves[i].label) el('text', { x: W - P - 2, y: P + 12 + i * 12, 'font-size': 10, fill: COL[i], 'text-anchor': 'end' }, String(curves[i].label));
      });
      sc2.forEach(s => { const v = s.map(c => c ? ev(c, val) : NaN); if (v.some(isNaN)) return; el('line', { x1: X(v[0]), y1: Y(v[1]), x2: X(v[2]), y2: Y(v[3]), stroke: 'var(--mute)', 'stroke-dasharray': '4 3' }); });
      tc.forEach((t, i) => { const x = t[0] ? ev(t[0], val) : NaN, y = t[1] ? ev(t[1], val) : NaN; if (!isNaN(x) && !isNaN(y)) el('text', { x: X(x), y: Y(y), 'font-size': 11, fill: 'var(--ink)' }, String(texts[i].text || '')); });
      pc.forEach((c, i) => {
        const x = c[0] ? ev(c[0], val) : NaN, y = c[1] ? ev(c[1], val) : NaN; if (isNaN(x) || isNaN(y)) return;
        const bx = params.find(p => p.name === String(points[i].x).trim()), by = params.find(p => p.name === String(points[i].y).trim());
        const dot = el('circle', { cx: X(x), cy: Y(y), r: bx || by ? 8 : 4.5, fill: 'var(--pen)', stroke: 'var(--sheet)', 'stroke-width': 2 });
        if (points[i].label) el('text', { x: X(x) + 9, y: Y(y) - 8, 'font-size': 11, fill: 'var(--ink)' }, String(points[i].label));
        if (bx || by) {
          dot.style.cursor = 'grab'; dot.style.touchAction = 'none';
          dot.addEventListener('pointerdown', e => {
            dot.setPointerCapture(e.pointerId);
            const mv = ev2 => {
              const r = svg.getBoundingClientRect(), px = (ev2.clientX - r.left) * W / r.width, py = (ev2.clientY - r.top) * H / r.height;
              const clamp = (p, v) => Math.min(+p.max, Math.max(+p.min, v));
              if (bx) val[bx.name] = clamp(bx, iX(px)); if (by) val[by.name] = clamp(by, iY(py));
              draw();
            };
            const up = () => { svg.removeEventListener('pointermove', mv); };
            svg.addEventListener('pointermove', mv); dot.addEventListener('pointerup', up, { once: true }); dot.addEventListener('pointercancel', up, { once: true });
          });
        }
      });
      params.forEach(p => { const [r, v] = inputs[p.name]; r.value = val[p.name]; v.textContent = (+val[p.name]).toFixed(2); });
    }
    draw();
  }

  /* ================= 題目卷 ================= */
  const curItem = (chat = S.cur) => chat.sheet && chat.sheet.items[chat.sheet.cur];
  function renderSheetbar() {
    const sh = S.cur.sheet, bar = $('sheetbar');
    if (!sh || !sh.items.length) { bar.hidden = true; return; }
    bar.hidden = false;
    const it = curItem();
    $('sbTitle').innerHTML = it ? `<span style="display:flex;align-items:center;gap:8px"><span class="num">${esc(it.id)}</span><b>${it.topic ? inline(it.topic) : '第 ' + esc(it.id) + ' 題'}</b><span class="of">${sh.cur + 1}/${sh.items.length}</span></span>` : `<span style="display:flex;align-items:center;gap:8px"><b>題目卷</b><span class="of">共 ${sh.items.length} 題</span></span>`;
    const nxt = sh.cur < 0 ? 0 : sh.cur + 1;
    $('sbNext').textContent = sh.cur < 0 ? '從第一題開始' : nxt < sh.items.length ? '下一題' : '全部講完';
    $('sbNext').disabled = nxt >= sh.items.length;
    $('sbList').setAttribute('aria-expanded', String(!!sh.open)); $('sbList').setAttribute('aria-label', sh.open ? '收起題目清單' : '打開題目清單');
    const pl = $('plist'); pl.hidden = !sh.open;
    if (!sh.open) return;
    let h = '<div class="tri">';
    sh.items.forEach((x, i) => {
      const v = Math.max(0, Math.min(3, +x.value || 0));
      h += `<div class="trow ${i === sh.cur ? 'cur' : ''} ${x.done ? 'done' : ''}"><span class="tid">${x.done && i !== sh.cur ? '✓' : esc(x.id)}</span>
        <div class="tm"><b>${x.topic ? inline(x.topic) : inline(x.text.slice(0, 60))}</b>${v ? `<span class="val stars" role="img" aria-label="對你的研究價值 ${v} 分（滿分 3）">${[1, 2, 3].map(k => `<i class="${k <= v ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div>
        ${x.reason ? `<div class="r">${inline(x.reason)}</div>` : ''}${x.keep && x.keep !== '—' ? `<div class="r">記住：${inline(x.keep)}</div>` : ''}
        <div class="tgo"><select class="pill" data-msel="${i}" aria-label="第 ${esc(x.id)} 題的講法">${Object.entries(MODES).map(([k, t]) => `<option value="${k}" ${k === (x.mode || 'deep') ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="tbtn sm ${i === sh.cur ? '' : 'pri'}" data-go="${i}">${x.done ? '再看' : '開始講'}</button></div></div>`;
    });
    h += '</div>';
    if (sh.rules && sh.rules.length) h += `<p class="note">作業格式規定（學生答案會照這些寫）：</p><ul class="fmt">${sh.rules.map(r => `<li>${inline(r)}</li>`).join('')}</ul>`;
    h += `<div class="prof"><span>價值依研究方向判斷：${esc(profile() || '未設定')}</span><button class="tbtn sm" data-act="profile">改</button></div>`;
    pl.innerHTML = h;
  }
  $('sbList').onclick = () => { const sh = S.cur.sheet; if (!sh) return; sh.open = !sh.open; renderSheetbar(); };
  $('sbNext').onclick = () => { const sh = S.cur.sheet; if (!sh) return; const i = sh.cur < 0 ? 0 : sh.cur + 1; if (i < sh.items.length) gotoProblem(i); };
  $('plist').addEventListener('change', e => { const s = e.target.closest('[data-msel]'); if (s) { S.cur.sheet.items[+s.dataset.msel].mode = s.value; saveChat(); } });
  $('plist').addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) gotoProblem(+g.dataset.go); });
  function gotoProblem(i) {
    const sh = S.cur.sheet; if (!sh) return;
    sh.cur = i; sh.open = false; saveChat();
    const it = sh.items[i];
    const first = S.cur.msgs.findIndex(m => m.pid === it.id);
    renderAll();
    if (first >= 0) { document.getElementById('m' + first)?.scrollIntoView({ block: 'start' }); return; }
    const md = it.mode || 'deep';
    send(`請講解第 ${it.id} 題：\n${it.text}`, { pid: it.id, mode: md, show: `第 ${it.id} 題（${MODES[md]}）` });
  }
  function parseSplit(text) {
    const items = [], tri = {}, rules = [];
    let cur = null, sec = '';
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*@@\s*(題號|分流|格式)\s*[:：]?\s*(.*)$/);
      if (m) { sec = m[1]; if (sec === '題號') { cur = { id: m[2].trim() || String(items.length + 1), text: '' }; items.push(cur); } continue; }
      if (sec === '題號' && cur) cur.text += line + '\n';
      else if (sec === '分流' && line.includes('|')) {
        const c = splitBars(line.replace(/^\s*[-•]\s*/, '')).map(x => x.trim());
        if (c.length >= 4 && !/^題號$/.test(c[0])) tri[c[0]] = { topic: c[1], value: parseInt(c[2], 10) || (c[2].match(/⭐|★/g) || []).length, mode: /學生/.test(c[3]) ? 'student' : /觀念/.test(c[3]) ? 'concept' : 'deep', reason: c[4] || '', keep: c[5] || '' };
      } else if (sec === '格式' && line.trim()) rules.push(line.replace(/^\s*[-•\d.、)]+\s*/, '').trim());
    }
    items.forEach(it => { it.text = it.text.trim(); it.done = false; Object.assign(it, tri[it.id] || {}); });
    return { items: items.filter(it => it.text), rules: rules.slice(0, 8) };
  }
  const splitPromptOf = (text, pk) => SPLIT_RULES + `\n\n使用者的研究方向：${profile() || '未設定，價值依一般研究生判斷'}` + (pk.notes.length ? `\n\n（${pk.notes.join('；')}）` : '') + '\n\n＝＝＝ 題目卷 ＝＝＝\n' + [text, pk.text].filter(Boolean).join('\n\n');
  const imagesPayload = async imgs => {
    const out = [];
    for (const b of imgs || []) {
      const dataBase64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.onerror = () => rej(r.error);
        r.readAsDataURL(b);
      });
      out.push({ dataBase64, mimeType: b.type === 'image/png' ? 'image/png' : 'image/jpeg' });
    }
    return out;
  };
  const chatMetaOf = chat => ({ id: chat.id, title: chat.title || '', created: chat.created, course: chat.course || '', sheetJson: chat.sheet ? JSON.stringify(clone(chat.sheet)) : null });
  // Persists the pending pair + enqueues the job; local msgs already pushed.
  async function submitJobOrRestore(args, restore, chat) {
    S.submitting++;
    try {
      const r = await api.submitJob(args);
      chat.saved = true;
      const am = chat.msgs.find(m => m.jobUid === args.msgUid);
      if (am) am.jobId = r.jobId;
      S.metaData.chats = [{ id: chat.id, title: chat.title, updated: Date.now() }, ...(S.metaData.chats || []).filter(x => x.id !== chat.id)].slice(0, 200);
      if (S.cur.id === chat.id) writeMeta(m => { m.lastChat = chat.id; });
      renderList();
      pollJobs();
      return r;
    } catch (e) {
      restore();
      setStatus('送出失敗，輸入和附件都還在，檢查連線後再送一次。');
      return null;
    } finally { S.submitting--; }
  }
  async function submitSplit(text, files, pk, chat) {
    pk = pk || await packFiles(files);
    if (!chat.title) chat.title = (files[0]?.name || text.replace(/\s+/g, ' ').slice(0, 24) || '題目卷').slice(0, 40);
    const jobUid = 'j' + uid();
    const um = { r: 'u', uid: jobUid + '-u', c: '（上傳題目卷）', show: `上傳題目卷：${files.map(f => f.name).join('、') || '貼上的文字'}`, thumbs: pk.thumbs, imgCount: pk.imgs.length, img: !!pk.imgs.length, kind: 'split' };
    const am = { r: 'a', c: '', pending: true, done: false, auto: true, kind: 'split', jobUid };
    chat.msgs.push(um, am);
    if (S.cur.id === chat.id) { renderAll(); toBottom(); }
    const prompt = splitPromptOf(text, pk).slice(0, (S.lim?.maxPromptBytes || 400000) - 2000);
    // chatPrompt kept so 「其實只有一題」 can reuse the same attachments later.
    const chatContent = (text || '請講解附上的題目。') + (pk.text ? '\n\n附上的檔案內容：' + pk.text : '') + (pk.imgs.length ? '\n（附上題目的圖，請先在 @@題目 把它逐字轉成文字）' : '');
    const chatPrompt = turnsToPrompt(buildInputWith(await buildRules(mode, chat), { r: 'u', c: chatContent }, chat));
    await submitJobOrRestore({
      kind: 'split', chat: chatMetaOf(chat), appendMsgs: [um, am],
      splitPrompt: prompt, chatPrompt, hard: $('hard').checked,
      images: await imagesPayload(pk.imgs), msgUid: jobUid,
      metaJson: JSON.stringify({ text, fileNames: files.map(f => f.name), thumbs: pk.thumbs, imgCount: pk.imgs.length }),
    }, () => {
      chat.msgs = chat.msgs.filter(m => m !== um && m !== am);
      if (files.length && S.cur.id === chat.id) { S.files = files; renderFiles(); }
      if (text && S.cur.id === chat.id) { box.value = text; grow(); }
      if (S.cur.id === chat.id) renderAll();
    }, chat);
    updateJobUI();
  }

  /* ================= 檔案 ================= */
  const isImg = f => /^image\//.test(f.type), isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), isText = f => /^text\//.test(f.type) || /\.(txt|md|tex|csv|json)$/i.test(f.name);
  function renderFiles() {
    const w = $('files');
    if (!S.files.length) { w.hidden = true; w.textContent = ''; syncReady(); return; }
    w.hidden = false;
    w.innerHTML = S.files.map((f, i) => `<span class="f">${isImg(f) ? `<img alt="" data-th="${i}">` : `<span class="fi">${esc((f.name.split('.').pop() || '檔').slice(0, 4).toUpperCase())}</span>`}<span>${esc(f.name)}</span><button class="x" data-rm="${i}" aria-label="移除 ${esc(f.name)}">✕</button></span>`).join('');
    w.querySelectorAll('[data-th]').forEach(im => { im.src = URL.createObjectURL(S.files[+im.dataset.th]); });
    syncReady();
  }
  $('file').addEventListener('change', () => {
    const fs = [...$('file').files];
    const bad = fs.filter(f => !isImg(f) && !isPdf(f) && !isText(f));
    S.files.push(...fs.filter(f => !bad.includes(f)).slice(0, 12));
    if (bad.length) setStatus('這些檔案格式讀不了：' + bad.map(f => f.name).join('、') + '。可以用照片、PDF 或文字檔。');
    $('file').value = ''; renderFiles(); openComposer();
  });
  $('files').addEventListener('click', e => { const x = e.target.closest('[data-rm]'); if (!x) return; S.files.splice(+x.dataset.rm, 1); renderFiles(); });
  function canvasBlob(c, q) { return new Promise(r => c.toBlob(b => r(b), 'image/jpeg', q)); }
  async function thumb(blob) {
    try {
      const bm = await createImageBitmap(blob); const s = Math.min(1, 280 / bm.width);
      const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6);
    } catch (e) { return null; }
  }
  async function shrink(blob, maxBytes) {
    if (blob.size <= maxBytes && S.imgTypes.includes(blob.type)) return blob;
    try {
      const bm = await createImageBitmap(blob); let w = Math.min(bm.width, 1800), q = 0.85;
      for (let k = 0; k < 6; k++) {
        const c = document.createElement('canvas'); c.width = w; c.height = Math.round(bm.height * w / bm.width);
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
        const b = await canvasBlob(c, q); if (b && b.size <= maxBytes) return b;
        w = Math.round(w * 0.8); q = Math.max(0.5, q - 0.1);
      }
    } catch (e) { }
    return null;
  }
  let pdfjs = null;
  function loadPdfJs() {
    if (pdfjs) return Promise.resolve(pdfjs);
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js';
      s.onload = () => { pdfjs = window.pdfjsLib; if (!pdfjs) return rej(new Error('no pdfjs')); pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js'; res(pdfjs); };
      s.onerror = () => rej(new Error('pdf.js 載入失敗')); document.head.append(s);
    });
  }
  const readText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(r.error); r.readAsText(f); });
  async function packFiles(files) {
    const out = { text: '', imgs: [], thumbs: [], notes: [] };
    const lim = S.lim?.images; const maxN = lim?.maxCount || 0, maxB = lim?.maxInputBytes || 4e6;
    const addImg = async b => {
      if (out.imgs.length >= maxN) { if (!out.notes.includes('圖太多，只送了前面幾張')) out.notes.push('圖太多，只送了前面幾張'); return; }
      const s = await shrink(b, maxB); if (s) { out.imgs.push(s); if (out.thumbs.length < 4) { const t = await thumb(s); if (t) out.thumbs.push(t); } }
    };
    for (const f of files) {
      if (isText(f)) out.text += `\n\n【${f.name}】\n` + (await readText(f)).slice(0, 60000);
      else if (isImg(f)) await addImg(f);
      else if (isPdf(f)) {
        try {
          const lib = await loadPdfJs();
          const doc = await lib.getDocument({ data: await f.arrayBuffer() }).promise;
          const pages = Math.min(doc.numPages, 30); let txt = '';
          for (let p = 1; p <= pages; p++) {
            const pg = await doc.getPage(p);
            const tc = await pg.getTextContent(); txt += `\n[第 ${p} 頁]\n` + tc.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('');
            if (out.imgs.length < maxN) {
              const vp0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 1400 / vp0.width });
              const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
              await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
              const b = await canvasBlob(c, 0.8); if (b) await addImg(b);
            }
          }
          if (doc.numPages > 30) out.notes.push(`${f.name} 只讀了前 30 頁`);
          out.text += `\n\n【${f.name} 的文字】${txt.slice(0, 80000)}`;
          out.notes.push(`${f.name} 附上了頁面圖，公式以圖為準`);
        } catch (e) {
          if (S.imgTypes.includes('application/pdf') && f.size <= maxB && out.imgs.length < maxN) { out.imgs.push(f); out.notes.push(`${f.name} 以原始 PDF 送出`); }
          else out.notes.push(`${f.name} 讀不出來`);
        }
      }
    }
    if (!S.lim?.images && files.some(f => !isText(f))) out.notes.push('這個帳號不能送圖，只送了文字');
    return out;
  }

  /* ================= 引用一步、拆先備 ================= */
  function setQuote(q) { S.quote = q; $('quoteTxt').textContent = q.label; $('quote').hidden = false; $('chips').hidden = !q.step; box.placeholder = q.step ? '直接送出＝把這一步拆得更細' : '問這個…'; openComposer(); box.focus(); }
  function clearQuote() { S.quote = null; $('quote').hidden = true; $('chips').hidden = true; box.placeholder = '問一題…'; syncReady(); }
  $('quoteX').onclick = () => { clearQuote(); maybeClose(); };
  $('chips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); });
  const stepOf = key => { const [mi, si, n] = key.split(':').map(Number); const m = S.cur.msgs[mi]; const s = parse(m.c)[si]; return { m, s, n }; };
  $('msgs').addEventListener('click', e => {
    const t = e.target.closest('button,[data-ex]'); if (!t) return;
    const d = t.dataset;
    if (d.ex) { box.value = d.ex; grow(); openComposer(); box.focus(); return; }
    if (d.ask) { const { m, s, n } = stepOf(d.ask); return setQuote({ step: true, label: `問步驟 ${n}「${s.title || ''}」`, title: `步驟 ${n}「${s.title || ''}」`, body: s.body, type: s.type, pid: m.pid }); }
    if (d.pre) {
      const { m, s, n } = stepOf(d.pre); recordWeak(s.type, `步驟「${s.title}」的先備`, s.body);
      return send(`請「拆先備」：步驟 ${n}「${s.title}」用到了哪些先備概念？\n\n這一步的內容：\n${s.body.slice(0, 3000)}`, { pid: m.pid, kind: 'pre', show: `拆先備：步驟 ${n}「${s.title}」` });
    }
    if (d.predown) return send(`請「拆先備」：再往下拆「${d.predown}」這個概念，它又建立在哪些更基本的概念上？`, { kind: 'pre', pid: curItem()?.id, show: `往下拆：${d.predown}` });
    if (d.preask) return setQuote({ label: `問「${d.preask}」`, title: `先備概念「${d.preask}」`, body: '' });
    if (d.student) { const m = S.cur.msgs[+d.student]; return send('把這題整理成學生答案：可以直接寫在作業上的關鍵步驟和最終答案。', { pid: m.pid, mode: 'student', show: '學生答案' }); }
    if (d.copy) { const [mi, si] = d.copy.split(':').map(Number); return copyText(parse(S.cur.msgs[mi].c)[si].body, t); }
    if (d.export) return openExport(+d.export);
    if (d.retry) return jobAction(() => api.retryJob({ jobId: +d.retry }));
    if (d.dismiss) return jobAction(() => api.cancelJob({ jobId: +d.dismiss }));
    if (d.unsplit) return jobAction(() => api.convertJob({ jobId: +d.unsplit, to: 'chat' }));
    if (d.resplit) return jobAction(() => api.convertJob({ jobId: +d.resplit, to: 'split' }));
  });

  /* ================= 弱點筆記、複習卡 ================= */
  function recordWeak(type, title, body, chat = S.cur) {
    const ty = TYPES.includes(type) ? type : '定義與概念';
    S.weak.counts[ty] = (S.weak.counts[ty] || 0) + 1;
    S.weak.cards.unshift({ id: Date.now().toString(36), type: ty, title: String(title).slice(0, 120), body: String(body || '').slice(0, 1500), chat: chat.id, t: Date.now() });
    S.weak.cards = S.weak.cards.slice(0, 60);
    saveWeak();
  }
  function weakSummary() {
    const top = Object.entries(S.weak.counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t);
    return top.length ? `\n\n使用者過去最常在這些類型的步驟追問：${top.join('、')}。遇到這些類型時預設多拆一層，每個等號都寫理由。` : '';
  }
  function saveWeak() { enqueue(() => api.saveWeak({ weak: JSON.stringify(S.weak) })); }
  function openReview() {
    openSheet('複習卡', body => {
      const counts = Object.entries(S.weak.counts).sort((a, b) => b[1] - a[1]);
      let h = counts.length ? `<p class="note">你最常追問的步驟類型：</p><div class="counts">${counts.map(([t, n]) => `<span>${esc(t)} × ${n}</span>`).join('')}</div>` : '<p class="note">還沒有卡片。按「問這一步」或「拆先備」時，那一步會自動變成一張複習卡。</p>';
      h += S.weak.cards.map((c, i) => `<div class="item"><div class="hd"><b>${inline(c.title)}</b><span class="note">${esc(c.type)}</span></div>
        <details class="chk"><summary>看內容</summary><div class="txt">${rich(c.body || '（沒有內容）')}</div></details>
        <div class="btns"><button class="tbtn" data-redo="${i}">在新對話重講一次</button><span class="grow"></span><button class="del" data-rmcard="${i}">刪除</button></div></div>`).join('');
      if (S.weak.cards.length || counts.length) h += '<div class="btns"><span class="grow"></span><button class="del" data-reset="1">全部清空</button></div>';
      body.innerHTML = h;
      body.onclick = e => {
        const r = e.target.closest('[data-redo]'), x = e.target.closest('[data-rmcard]'), z = e.target.closest('[data-reset]');
        if (r) { const c = S.weak.cards[+r.dataset.redo]; closeSheet(); startNew(); send(`我之前在這一步卡住，請用不同的方式重新講一次，更慢、更細：\n「${c.title}」\n${c.body}`, { show: `重講：${c.title}` }); }
        if (x) { if (!arm(x)) return; S.weak.cards.splice(+x.dataset.rmcard, 1); saveWeak(); openReview(); }
        if (z) { if (!arm(z)) return; S.weak = { counts: {}, cards: [] }; saveWeak(); openReview(); }
      };
    });
  }
  function arm(b) { if (b.classList.contains('arm')) return true; b.classList.add('arm'); const o = b.textContent; b.textContent = '再按一次確定'; setTimeout(() => { b.classList.remove('arm'); b.textContent = o; }, 4000); return false; }

  /* ================= 課程記號 ================= */
  async function courseNotation(id) {
    if (!id) return '';
    return S.courseCache[id] ?? '';
  }
  const persistCourse = id => enqueue(() => api.saveCourse({ id, name: courseName(id), notation: S.courseCache[id] || '' }));
  function courseName(id) { return (S.metaData.courses || []).find(c => c.id === id)?.name || ''; }
  function updateCrs() { $('crsName').textContent = courseName(S.cur.course) || '一般'; }
  function openCourses() {
    openSheet('講義與記號', async body => {
      const cs = S.metaData.courses || [];
      const cur = S.cur.course || '';
      const note = await courseNotation(cur);
      body.innerHTML = `<p class="note">選一門課，講解就會照那門課講義的記號寫，並在符號表列出其他寫法。</p>
        <label class="f" for="crsSel">這段對話用</label><select id="crsSel"><option value="">一般寫法</option>${cs.map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <div class="btns"><input type="text" id="crsNew" placeholder="新課程名稱，例如 深度學習"><button class="tbtn" id="crsAdd">新增</button></div>
        <div id="crsEdit" ${cur ? '' : 'hidden'}>
          <label class="f" for="crsNote">記號表（可以自己改）</label><textarea id="crsNote" placeholder="每行一個：符號 | 意思 | 講義的寫法">${esc(note)}</textarea>
          <div class="btns"><button class="tbtn pri" id="crsSave">儲存記號表</button><span class="grow"></span><button class="del" id="crsDel">刪除這門課</button></div>
          <label class="f" for="crsSrc">從講義整理記號</label><textarea id="crsSrc" placeholder="貼講義文字，或選下面的檔案"></textarea>
          <div class="btns"><label class="tbtn"><input type="file" id="crsFile" multiple hidden accept="${esc($('file').accept)}">選講義檔案</label><span class="note" id="crsFiles"></span><span class="grow"></span><button class="tbtn pri" id="crsRun">整理記號</button></div>
          <p class="note" id="crsMsg"></p>
        </div>`;
      let srcFiles = [];
      $('crsSel').onchange = () => { S.cur.course = $('crsSel').value; writeMeta(m => { m.lastCourse = S.cur.course; }); S.metaData.lastCourse = S.cur.course; updateCrs(); saveChat(); openCourses(); };
      $('crsAdd').onclick = () => {
        const name = $('crsNew').value.trim().slice(0, 40); if (!name) return;
        const id = 'c' + Date.now().toString(36);
        S.metaData.courses = [...cs, { id, name }]; S.cur.course = id; S.courseCache[id] = '';
        writeMeta(m => { m.lastCourse = id; }); persistCourse(id);
        updateCrs(); openCourses();
      };
      if (!cur) return;
      $('crsSave').onclick = () => { const v = $('crsNote').value.slice(0, 4000); S.courseCache[cur] = v; persistCourse(cur); $('crsMsg').textContent = '存好了。'; };
      $('crsDel').onclick = e => {
        if (!arm(e.target)) return;
        S.metaData.courses = cs.filter(c => c.id !== cur); S.cur.course = ''; delete S.courseCache[cur];
        enqueue(() => api.deleteCourse({ id: cur })); writeMeta(m => { if (m.lastCourse === cur) m.lastCourse = ''; });
        updateCrs(); openCourses();
      };
      $('crsFile').onchange = e => { srcFiles = [...e.target.files]; $('crsFiles').textContent = srcFiles.map(f => f.name).join('、'); };
      const notationActive = () => S.jobs.some(j => j.kind === 'notation' && (j.status === 'queued' || j.status === 'running'));
      if (notationActive()) $('crsMsg').textContent = '記號整理處理中，離開畫面也會繼續，好了會自動存回來。';
      $('crsRun').onclick = async () => {
        if (notationActive()) { $('crsMsg').textContent = '已經在整理了，好了會自動存回來。'; return; }
        const src = $('crsSrc').value.trim(); if (!src && !srcFiles.length) { $('crsMsg').textContent = '先貼講義文字或選檔案。'; return; }
        $('crsRun').disabled = true; $('crsMsg').textContent = '處理檔案中…';
        try {
          const pk = await packFiles(srcFiles);
          const old = $('crsNote').value.trim();
          await api.submitJob({
            kind: 'notation', chat: null, appendMsgs: [],
            prompt: NOTATION_RULES + (old ? `\n\n舊的記號表：\n${old}` : '') + '\n\n＝＝＝ 講義 ＝＝＝\n' + [src, pk.text].filter(Boolean).join('\n\n').slice(0, 150000),
            hard: false, images: await imagesPayload(pk.imgs),
            courseId: cur, courseName: courseName(cur),
          });
          $('crsMsg').textContent = '整理中…離開畫面也會繼續，好了會自動存回來。';
          pollJobs();
        } catch (e) { $('crsMsg').textContent = '送出失敗，講義內容還在，再按一次整理即可。'; }
        finally { $('crsRun').disabled = false; }
      };
    });
  }

  /* ================= 研究方向 ================= */
  function openProfile() {
    openSheet('研究方向', body => {
      body.innerHTML = `<p class="note">上傳題目卷時，會依這個方向判斷每一題值得花多少時間。</p>
        <label class="f" for="profTxt">我的研究方向</label><textarea id="profTxt">${esc(profile())}</textarea>
        <div class="btns"><span class="grow"></span><button class="tbtn pri" id="profSave">儲存</button></div><p class="note" id="profMsg"></p>`;
      $('profSave').onclick = () => { const v = $('profTxt').value.trim().slice(0, 500); S.metaData.profile = v; writeMeta(m => { m.profile = v; }); $('profMsg').textContent = '存好了。'; renderSheetbar(); };
    });
  }

  /* ================= 匯出 ================= */
  function toMarkdown(m, q) {
    let md = '';
    if (q) md += `> ${(q.show ?? q.c).replace(/\n/g, '\n> ')}\n\n`;
    let n = 0;
    parse(m.c).forEach(s => {
      if (s.tag === '步驟') {
        n++; md += `### 步驟 ${n}：${s.title}${s.type ? `（${s.type}）` : ''}\n\n${s.body}\n\n`;
        const vs = stepStatus(s.checks); vs.res.forEach(r => { md += `- 驗算 \`${r.line}\`：${r.st === 'ok' ? '通過' : r.st === 'bad' ? '不符' : '無法驗算'}\n`; }); if (vs.res.length) md += '\n';
      } else if (s.tag === '符號') {
        md += '### 符號\n\n| 符號 | 意思 | 其他寫法 |\n|---|---|---|\n' + symRows(s.body).map(r => `| ${r.sym} | ${r.mean.replace(/\|/g, '\\|')} | ${r.alt || '—'} |`).join('\n') + '\n\n';
      } else if (s.tag === '圖' || s.tag === '互動圖') md += `### ${LABEL[s.tag]}\n\n（圖只在數學講解室頁面裡顯示）\n\n`;
      else if (s.tag === '作答') md += `### 作答\n\n${s.body}\n\n`;
      else if (s.tag === '先備') md += `### 先備：${s.title}\n\n${s.body}\n\n`;
      else md += (LABEL[s.tag] ? `### ${LABEL[s.tag]}\n\n` : '') + s.body + '\n\n';
    });
    return md.trim() + '\n';
  }
  function chatMarkdown() {
    let md = `# ${S.cur.title || '數學講解'}\n\n`;
    S.cur.msgs.forEach((m, i) => { if (m.r === 'a' && m.c.trim() && m.kind !== 'split') md += `## ${(S.cur.msgs[i - 1]?.show || '回答').split('\n')[0].slice(0, 60)}\n\n` + toMarkdown(m) + '\n'; });
    return md;
  }
  async function copyText(t, btn) {
    try { await navigator.clipboard.writeText(t); if (btn) { const o = btn.textContent; btn.textContent = '已複製'; setTimeout(() => { btn.textContent = o; }, 1500); } return true; }
    catch (e) { setStatus('這個瀏覽器不讓頁面直接複製，請在匯出裡選取文字後複製。'); return false; }
  }
  function openExport(mi) {
    const md = mi == null ? chatMarkdown() : `# ${S.cur.title || '數學講解'}\n\n` + toMarkdown(S.cur.msgs[mi], S.cur.msgs[mi - 1]);
    const name = ((S.cur.title || '').replace(/\\[a-zA-Z]+/g, ' ').replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 40) || '數學筆記') + '.md';
    openSheet(mi == null ? '匯出這段對話' : '匯出這題筆記', body => {
      body.innerHTML = `<p class="note">Markdown 格式，數學是 LaTeX，貼到 Notion、Obsidian、GitHub 都能顯示。</p>
        <div class="btns"><button class="tbtn pri" id="exCopy">複製</button>${S.downloads ? '<button class="tbtn" id="exDl">下載 .md</button>' : ''}</div>
        <p class="note" id="exMsg"></p><textarea id="exTxt" readonly>${esc(md)}</textarea>`;
      $('exCopy').onclick = async () => { if (await copyText(md, $('exCopy'))) return; $('exTxt').focus(); $('exTxt').select(); $('exMsg').textContent = '已選取全部文字，用系統的複製即可。'; };
      if ($('exDl')) $('exDl').onclick = async () => {
        try { await S.downloads.save({ filename: name, data: md }); $('exMsg').textContent = '下載好了。'; }
        catch (e) { $('exMsg').textContent = e?.code === 'declined' ? '沒有下載。' : '這次沒辦法下載，可以改用複製。'; }
      };
    });
  }

  /* ================= 面板與選單 ================= */
  function openSheet(title, fill) { $('sheetTitle').textContent = title; const b = $('sheetBody'); b.onclick = null; b.textContent = ''; $('sheet').classList.add('open'); fitSheets(); fill(b); }
  const closeSheet = () => $('sheet').classList.remove('open');
  swipeable($('sheet'), closeSheet); swipeable($('modeSheet'), () => toggleMenu(false));
  const openDrawer = () => { renderList(); $('drawer').classList.add('open'); };
  const closeDrawer = () => $('drawer').classList.remove('open');
  $('menuBtn').onclick = openDrawer;
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]'); if (c) { const k = c.dataset.close; k === 'drawer' ? closeDrawer() : k === 'mode' ? toggleMenu(false) : closeSheet(); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act; closeDrawer(); if (menuOpen()) toggleMenu(false);
    if (act === 'new') startNew();
    else if (act === 'courses') openCourses();
    else if (act === 'review') openReview();
    else if (act === 'profile') openProfile();
    else if (act === 'exportChat') { if (S.cur.msgs.some(m => m.r === 'a' && m.c.trim())) openExport(); else setStatus('這段對話還沒有內容可以匯出。'); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); closeDrawer(); if (menuOpen()) toggleMenu(false); } });
  function startNew() {
    S.cur = newChat(); clearQuote(); S.files = []; renderFiles(); setMode('deep');
    writeMeta(m => { m.lastChat = ''; });
    renderAll(); updateCrs(); updateJobUI();
  }

  /* ================= 保存 ================= */
  let wq = Promise.resolve();
  const enqueue = fn => (wq = wq.then(fn).catch(e => { $('saveNote').textContent = e?.code === 'quota_exceeded' ? '儲存空間滿了，刪掉一些舊對話再試。' : '剛剛這次沒有存成功。'; }));
  function writeMeta(mut) {
    mut(S.metaData);
    const { profile, lastCourse, lastChat } = S.metaData;
    enqueue(() => api.saveMeta({ profile: profile ?? null, lastCourse: lastCourse || '', lastChat: lastChat || '' }));
    renderList();
  }
  function saveChat() {
    const c = S.cur;
    if (!c.saved) return;
    const patch = { id: c.id, title: c.title || '', course: c.course || '', sheetJson: c.sheet ? JSON.stringify(clone(c.sheet)) : null };
    enqueue(async () => { await api.patchChat(patch); $('saveNote').textContent = ''; });
    S.metaData.chats = [{ id: c.id, title: c.title, updated: Date.now() }, ...(S.metaData.chats || []).filter(x => x.id !== c.id)].slice(0, 200);
    renderList();
  }
  const seenJobs = () => { try { return JSON.parse(localStorage.getItem('mathSeenJobs') || '{}'); } catch (e) { return {}; } };
  function chatBadge(chatId) {
    const js = S.jobs.filter(j => j.chatId === chatId);
    if (!js.length) return '';
    if (js.some(j => j.status === 'queued' || j.status === 'running')) return '<span class="jobbadge run">處理中</span>';
    if (js.some(j => j.status === 'error')) return '<span class="jobbadge err">處理失敗</span>';
    const latest = js.reduce((a, b) => (b.id > a.id ? b : a));
    if (latest.status === 'done' && chatId !== S.cur.id && latest.updated > (seenJobs()[chatId] || 0)) return '<span class="jobbadge done">已完成</span>';
    return '';
  }
  function renderList() {
    const L = $('list'), cs = S.metaData.chats || [];
    if (!cs.length) { L.innerHTML = '<p class="note">還沒有保存的對話。</p>'; return; }
    L.innerHTML = cs.map(c => `<div class="chat"><button class="go ${c.id === S.cur.id ? 'cur' : ''}" data-open="${esc(c.id)}">${c.title ? inline(c.title) : '未命名'}${chatBadge(c.id)}<small>${esc(fmtTime(c.updated))}</small></button><button class="del" data-del="${esc(c.id)}">刪除</button></div>`).join('');
  }
  $('list').addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) return openChat(o.dataset.open);
    const d = e.target.closest('[data-del]'); if (!d || !arm(d)) return;
    const id = d.dataset.del;
    enqueue(() => api.deleteChat({ id })); S.metaData.chats = (S.metaData.chats || []).filter(x => x.id !== id); S.jobs = S.jobs.filter(j => j.chatId !== id); renderList();
    if (S.cur.id === id) startNew();
  });
  async function openChat(id) {
    closeDrawer();
    try {
      const { body } = await api.getChat({ id });
      if (!body) { $('saveNote').textContent = '找不到這個對話。'; return; }
      const d = JSON.parse(body);
      S.cur = { id, title: d.title || '', created: d.created || Date.now(), course: d.course || '', sheet: d.sheet || null, saved: true, msgs: (d.msgs || []).map(m => ({ ...m, done: m.done ?? !m.pending })) };
      try { const seen = seenJobs(); seen[id] = Date.now(); localStorage.setItem('mathSeenJobs', JSON.stringify(seen)); } catch (e) { }
      writeMeta(m => { m.lastChat = id; });
      clearQuote(); renderAll(); updateCrs(); toBottom(); updateJobUI();
      pollJobs();
    } catch (e) { $('saveNote').textContent = '這個對話暫時打不開。'; }
  }
  // Re-read the open chat from the server after a background job lands,
  // preserving sheet position/mode choices and scroll stickiness.
  async function reloadCurrentChat() {
    if (!S.cur.saved || S.submitting > 0) return;
    const id = S.cur.id;
    try {
      const { body } = await api.getChat({ id });
      if (!body || S.cur.id !== id) return;
      const d = JSON.parse(body);
      const stick = nearBottom();
      const localSheet = S.cur.sheet;
      S.cur.title = d.title || S.cur.title;
      S.cur.course = d.course || '';
      S.cur.msgs = (d.msgs || []).map(m => ({ ...m, done: m.done ?? !m.pending }));
      S.cur.sheet = d.sheet || null;
      if (S.cur.sheet && localSheet && S.cur.sheet.items.length === localSheet.items.length) {
        S.cur.sheet.cur = localSheet.cur;
        S.cur.sheet.open = localSheet.open;
        S.cur.sheet.items.forEach((it, i) => { if (localSheet.items[i]) it.mode = localSheet.items[i].mode; });
      }
      S.metaData.chats = [{ id, title: S.cur.title, updated: d.updated || Date.now() }, ...(S.metaData.chats || []).filter(x => x.id !== id)].slice(0, 200);
      renderAll(); renderList(); updateCrs(); updateJobUI();
      if (stick) toBottom();
    } catch (e) { }
  }
  async function jobAction(fn) {
    try { await fn(); } catch (e) { setStatus('操作失敗，檢查連線後再試一次。'); return; }
    await pollJobs(true);
    await reloadCurrentChat();
  }
  let pollTimer = 0;
  async function pollJobs(force) {
    try {
      const { jobs } = await api.getJobs({});
      const sig = jobs.map(j => `${j.id}:${j.status}`).join(',');
      const changed = sig !== S.jobSig;
      const prevNotationActive = notationJobs().length > 0;
      S.jobs = jobs;
      if (changed || force) {
        S.jobSig = sig;
        renderList();
        updateJobUI();
        if (changed) await reloadCurrentChat();
        if (prevNotationActive && !notationJobs().length) {
          try {
            const st = await api.getState({});
            st.courses.forEach(c => { S.courseCache[c.id] = c.notation || ''; });
            const noteEl = $('crsNote');
            if (noteEl && S.cur.course) noteEl.value = S.courseCache[S.cur.course] || '';
            const msgEl = $('crsMsg');
            if (msgEl) msgEl.textContent = '整理好也存好了，可以再手動修改。';
          } catch (e) { }
        }
      }
    } catch (e) { }
    clearTimeout(pollTimer);
    const anyActive = S.jobs.some(j => j.status === 'queued' || j.status === 'running');
    pollTimer = setTimeout(() => pollJobs(), anyActive ? 2500 : 10000);
  }

  /* ================= 生成 ================= */
  async function buildRules(m, chat = S.cur) {
    let r = RULES + (MODE_RULES[m] ? '\n\n' + MODE_RULES[m] : '');
    const note = await courseNotation(chat.course);
    if (note) r += `\n\n這門課（${courseName(chat.course)}）講義的記號習慣如下，推導請用講義的寫法，符號表的「其他寫法」列出一般課本的寫法：\n${note.slice(0, 2500)}`;
    const sh = chat.sheet;
    if (sh && sh.items.length) {
      const it = curItem(chat);
      r += `\n\n這是一份題目卷，共 ${sh.items.length} 題${it ? `，現在講第 ${it.id} 題，只講這一題` : ''}。`;
      if (sh.rules?.length) r += `\n作業格式規定：${sh.rules.join('；')}。寫作答時照這些規定。`;
      const prev = sh.items.filter(x => x.done && x.ans && x !== it).slice(-12);
      if (prev.length) r += '\n前面講過的題目和答案（後面的題目可能會用到）：\n' + prev.map(x => `第 ${x.id} 題：${x.ans}`).join('\n');
    }
    return r + weakSummary();
  }
  function buildInput(rules, pid, extra, chat = S.cur) {
    let ms = chat.msgs.filter(m => m.c && m.c.trim() && !m.pending && m.kind !== 'split' && (pid == null || m.pid === pid));
    if (extra && !ms.includes(extra)) ms = [...ms, extra];
    const idx = new Set();
    for (let i = 0; i < Math.min(KEEP_HEAD, ms.length); i++) idx.add(i);
    for (let i = Math.max(0, ms.length - KEEP_TAIL); i < ms.length; i++) idx.add(i);
    const turns = [];
    [...idx].sort((a, b) => a - b).forEach(i => {
      const m = ms[i], role = m.r === 'u' ? 'user' : 'assistant';
      const c = m.c.length > MAX_TURN ? m.c.slice(0, MAX_TURN) + '\n…（以下省略）' : m.c;
      const last = turns[turns.length - 1];
      if (last && last.role === role) last.content += '\n\n' + c; else turns.push({ role, content: c });
    });
    while (turns.length && turns[0].role !== 'user') turns.shift();
    if (turns.length) turns[0].content = rules + '\n\n＝＝＝ 以下是使用者的問題 ＝＝＝\n' + turns[0].content;
    return turns;
  }
  const buildInputWith = (rules, um, chat) => buildInput(rules, undefined, um, chat);
  const turnsToPrompt = turns => turns.map(t => (t.role === 'user' ? '＝＝＝ 使用者 ＝＝＝\n' : '＝＝＝ 講解老師（你之前的回答）＝＝＝\n') + t.content).join('\n\n');
  const ERR = {
    not_granted: '生成服務暫時不能用。', sampling_disabled: '生成服務暫時不能用。', rate_limited: '用量到上限或問得太快了，等一下再試。',
    session_expired: '登入過期了，請重新登入後再試。', image_rejected: '這張圖沒辦法讀，換一張清楚一點的 JPG 或 PNG。', refused: '這次沒有回答，換個問法試試。',
    empty_completion: '這次沒有拿到回答，把問題縮小一點再試。', prompt_too_large: '內容太長了，開新對話或少附一些檔案再試。', upstream_error: '連線中斷了，可以再送一次。',
    images_unavailable: '這個帳號不能送圖，請把題目打成文字。'
  };
  /* ================= 自動判斷：一題，還是一整份題目卷 ================= */
  // 文字：看行首有沒有兩個以上的題號（1. 2.、(a)(b)、第一題、Q1、Problem 2…）
  function looksMulti(t) {
    if (/(^|\s)(分流|整份題目卷)(\s|$)/.test(t)) return true;
    const re = /^\s*(?:第\s*([一二三四五六七八九十\d]+)\s*[題小]|(?:Q|Problem|Exercise|Question|題|問題)\s*\.?\s*(\d+)|(\d{1,2})\s*[.、．)）](?!\d)|[（(]\s*([a-hA-Hivx]{1,3})\s*[)）]|([a-h])[.)]\s)/gm;
    const seen = new Set(); let m;
    while ((m = re.exec(t))) seen.add((m[1] || m[2] || m[3] || m[4] || m[5] || '').toLowerCase());
    return seen.size >= 2;
  }
  const CLASSIFY = '判斷下面這份內容裡，有幾道需要分別作答的題目。同一題底下的 (a)(b) 小題也算不同的題目。只是題目附的說明、提示或作答規定不算題目。只回答兩個字：「多題」或「單題」。';
  // Auto path: pack attachments, then enqueue ONE background job that
  // classifies (one problem vs whole sheet) and answers/triages server-side.
  async function submitAuto(text, files, chat) {
    setStatus('處理檔案中…', true);
    let pk;
    try { pk = await packFiles(files); } catch (e) { pk = { text: '', imgs: [], thumbs: [], notes: [] }; }
    const body = [text, pk.text].filter(Boolean).join('\n\n');
    if (looksMulti(body)) { setStatus(''); return submitSplit(text, files, pk, chat); }
    if (!pk.imgs.length && body.length <= 400) {
      return doSend(text, { files, pk, auto: true, single: true }, chat);
    }
    if (!chat.title) chat.title = (files[0]?.name || text.replace(/\s+/g, ' ').slice(0, 24) || '題目').slice(0, 40);
    const md = mode;
    let content = text || '請講解附上的題目。';
    if (md === 'student') content = '請用「學生答案」模式：' + content;
    if (md === 'concept') content = '請用「觀念＋驗算」模式：' + content;
    if (pk.text) content += '\n\n附上的檔案內容：' + pk.text;
    if (pk.imgs.length) content += '\n（附上題目的圖，請先在 @@題目 把它逐字轉成文字）';
    if (pk.notes.length) content += `\n（${pk.notes.join('；')}）`;
    const jobUid = 'j' + uid();
    const um = { r: 'u', uid: jobUid + '-u', c: content, show: text || `上傳檔案：${files.map(f => f.name).join('、')}`, ...(pk.imgs.length ? { img: true, thumbs: pk.thumbs, imgCount: pk.imgs.length } : {}), ...(md !== 'deep' ? { mode: md } : {}) };
    const am = { r: 'a', c: '', pending: true, done: false, auto: true, jobUid, ...(md !== 'deep' ? { mode: md } : {}) };
    chat.msgs.push(um, am);
    if (S.cur.id === chat.id) { renderAll(); toBottom(); } setStatus('');
    const chatPrompt = turnsToPrompt(buildInput(await buildRules(md, chat), undefined, undefined, chat));
    await submitJobOrRestore({
      kind: 'decide', chat: chatMetaOf(chat), appendMsgs: [um, am],
      classifyPrompt: CLASSIFY + '\n\n＝＝＝ 內容 ＝＝＝\n' + body.slice(0, 60000),
      splitPrompt: splitPromptOf(text, pk).slice(0, (S.lim?.maxPromptBytes || 400000) - 2000),
      chatPrompt, hard: $('hard').checked,
      images: await imagesPayload(pk.imgs), msgUid: jobUid, mode: md,
      metaJson: JSON.stringify({ text, fileNames: files.map(f => f.name), thumbs: pk.thumbs, imgCount: pk.imgs.length }),
    }, () => {
      chat.msgs = chat.msgs.filter(m => m !== um && m !== am);
      if (files.length && S.cur.id === chat.id) { S.files = files; renderFiles(); }
      if (text && S.cur.id === chat.id) { box.value = text; grow(); }
      if (S.cur.id === chat.id) renderAll();
    }, chat);
    updateJobUI();
  }

  async function doSend(text, opt, chat) {
    const q = opt.quote, files = opt.files || [];
    if (!text && q) text = q.step ? DEFAULT_STEP_Q : `請講解「${q.title}」。`;
    if (!text && files.length) text = '請講解附上的題目。';
    const md = opt.mode || (q || opt.kind ? 'deep' : mode);
    const pid = opt.pid ?? q?.pid ?? (chat.sheet && chat.sheet.cur >= 0 ? curItem(chat)?.id : undefined);
    if (q?.step) recordWeak(q.type, q.title, q.body, chat);
    let content = (q ? `關於${q.title}：\n${(q.body || '').slice(0, 3000)}\n\n我的問題：` : '') + text;
    const typed = opt.typed;
    if (md === 'student' && typed) content = '請用「學生答案」模式：' + content;
    if (md === 'concept' && typed) content = '請用「觀念＋驗算」模式：' + content;
    let pk = opt.pk || { text: '', imgs: [], thumbs: [], notes: [] };
    if (!opt.pk && files.length) {
      setStatus('處理檔案中…', true);
      try { pk = await packFiles(files); } catch (e) { }
      setStatus('');
    }
    if (files.length) { if (pk.text) content += '\n\n附上的檔案內容：' + pk.text; if (pk.imgs.length) content += '\n（附上題目的圖，請先在 @@題目 把它逐字轉成文字）'; if (pk.notes.length) content += `\n（${pk.notes.join('；')}）`; }
    const jobUid = 'j' + uid();
    const um = { r: 'u', uid: jobUid + '-u', c: content, show: opt.show ?? text, ...(q ? { qt: q.label.replace(/^問/, '關於') } : {}), ...(pk.imgs.length ? { img: true, thumbs: pk.thumbs, imgCount: pk.imgs.length } : {}), ...(pid ? { pid } : {}), ...(md !== 'deep' ? { mode: md } : {}), ...(opt.kind ? { kind: opt.kind } : {}) };
    if (!chat.title) chat.title = (opt.show ?? text).replace(/\s+/g, ' ').slice(0, 40);
    const am = { r: 'a', c: '', pending: true, done: false, jobUid, ...(opt.auto ? { auto: true } : {}), ...(pid ? { pid } : {}), ...(md !== 'deep' ? { mode: md } : {}), ...(opt.kind ? { kind: opt.kind } : {}) };
    chat.msgs.push(um, am);
    if (S.cur.id === chat.id) { renderAll(); toBottom(); }
    const chatPrompt = turnsToPrompt(buildInput(await buildRules(md, chat), pid, undefined, chat));
    const splitPrompt = files.length || opt.auto
      ? splitPromptOf(text, pk).slice(0, (S.lim?.maxPromptBytes || 400000) - 2000)
      : undefined;
    await submitJobOrRestore({
      kind: 'chat', chat: chatMetaOf(chat), appendMsgs: [um, am],
      chatPrompt, splitPrompt, hard: $('hard').checked,
      images: await imagesPayload(pk.imgs), msgUid: jobUid,
      ...(pid ? { pid } : {}), mode: md,
      metaJson: JSON.stringify({ text, fileNames: files.map(f => f.name), thumbs: pk.thumbs, imgCount: pk.imgs.length }),
    }, () => {
      chat.msgs = chat.msgs.filter(m => m !== um && m !== am);
      if (files.length && S.cur.id === chat.id) { S.files = files; renderFiles(); }
      if (opt.typed && text && S.cur.id === chat.id) { box.value = text; grow(); }
      if (S.cur.id === chat.id) renderAll();
    }, chat);
    updateJobUI();
  }

  // Capture input immediately; serialize submits per chat so packing order
  // can never scramble message order. Generation itself queues server-side.
  function send(override, opt = {}) {
    let text = (override ?? box.value).trim();
    const q = S.quote, files = opt.files || (override == null ? S.files.slice() : []);
    if (!text && !q && !files.length) return Promise.resolve();
    const typed = override == null || !!opt.files;
    if (override == null) { box.value = ''; grow(); }
    S.files = []; renderFiles(); clearQuote(); maybeClose();
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) box.blur();
    const chat = S.cur;
    const chatId = chat.id;
    const work = async () => {
      const autoDecide = override == null && !q && !opt.single && !(chat.sheet && chat.sheet.cur >= 0) && (files.length || looksMulti(text));
      if (autoDecide) {
        if (!files.length) return submitSplit(text, files, null, chat);
        return submitAuto(text, files, chat);
      }
      return doSend(text, { ...opt, files, quote: q, typed }, chat);
    };
    const prev = S.submitChains[chatId] || Promise.resolve();
    const next = prev.then(work, work);
    S.submitChains[chatId] = next.catch(() => {});
    return next;
  }
  $('sendBtn').onclick = () => send();
  $('stopBtn').onclick = () => { if (S.stopJobId) jobAction(() => api.cancelJob({ jobId: S.stopJobId })); };
  $('lightbox').addEventListener('click', () => { $('lightbox').hidden = true; $('lightboxImg').removeAttribute('src'); });

  /* ================= 畫整段對話 ================= */
  const emptyEl = $('empty');
  function renderAll() {
    const col = $('msgs');
    col.replaceChildren();
    renderSheetbar();
    $('title').innerHTML = S.cur.title ? inline(S.cur.title) : '數學講解室';
    $('title').classList.toggle('brand', !S.cur.title);
    main.classList.toggle('empty', !S.cur.msgs.length && !S.cur.sheet);
    if (!S.cur.msgs.length) { col.append(emptyEl); return; }
    let lastPid;
    S.cur.msgs.forEach((m, i) => {
      if (m.pid && m.pid !== lastPid && m.r === 'u') { const d = document.createElement('div'); d.className = 'pdiv'; d.textContent = `第 ${m.pid} 題`; col.append(d); }
      if (m.r === 'u') lastPid = m.pid;
      if (m.r === 'u') { const u = renderUser(m); u.id = 'm' + i; col.append(u); }
      else { const d = document.createElement('div'); d.className = 'msg a'; d.id = 'm' + i; fillAssistant(d, m, i); col.append(d); }
    });
  }

  /* ================= 啟動 ================= */
  // 生成一律走背景工作（submitJob → 伺服器端 runJob），不綁畫面。
  S.lim = { maxPromptBytes: 380000, images: { maxCount: 6, maxInputBytes: 1800000 } };
  S.imgTypes = ['image/jpeg', 'image/png'];
  $('file').accept = [...S.imgTypes, 'application/pdf', '.pdf', '.txt', '.md', '.tex', '.csv', '.json'].join(',');
  S.downloads = {
    save: async ({ filename, data }) => {
      const url = URL.createObjectURL(new Blob([data], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = filename;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  };
  // math.js 照原版從 CDN 載入，載好後補上驗算與互動圖。
  const mathScript = document.createElement('script');
  mathScript.src = 'https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.js';
  mathScript.onload = () => { initMath(); renderAll(); };
  document.head.append(mathScript);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollJobs(); });
  window.addEventListener('focus', () => pollJobs());
  renderAll(); updateCrs();
  (async () => {
    try {
      const st = await api.getState({});
      S.metaData = { chats: st.chats, courses: st.courses.map(c => ({ id: c.id, name: c.name })), profile: st.profile ?? undefined, lastCourse: st.lastCourse, lastChat: st.lastChat || '' };
      S.jobs = st.jobs || [];
      S.jobSig = S.jobs.map(j => `${j.id}:${j.status}`).join(',');
      st.courses.forEach(c => { S.courseCache[c.id] = c.notation || ''; });
      if (st.weak) { try { const w = JSON.parse(st.weak); S.weak = { counts: w.counts || {}, cards: w.cards || [] }; } catch (e) { } }
      if (!S.cur.msgs.length) S.cur.course = S.metaData.lastCourse || '';
      renderList(); updateCrs(); updateJobUI();
      // 回到離開前那場對話（處理中或已完成都看得到），不要變回空白首頁。
      const activeChat = S.jobs.find(j => (j.status === 'queued' || j.status === 'running') && j.chatId)?.chatId;
      const restoreId = (st.lastChat && st.chats.some(c => c.id === st.lastChat)) ? st.lastChat : activeChat;
      if (restoreId && !S.cur.msgs.length) await openChat(restoreId);
      pollJobs();
    } catch (e) { $('saveNote').textContent = '對話紀錄暫時讀不到。'; pollJobs(); }
  })();
}
