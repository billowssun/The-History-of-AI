// 一个真的字符级语言模型：在语料里找到相同的上文，数一数后面跟过哪些字。
const $ = (id) => document.getElementById(id);
const TITLE = '它每次只写下一个字';
const STARTS = ['时间', '机器', '模型', '学习', '一个', '科学', '能量', '光'];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cols = () => +getComputedStyle(document.documentElement).getPropertyValue('--n');
let text = '';
const memo = new Map();

const split = (s) => s.match(/[A-Za-z0-9]+|[\s\S]/g) || [];
let toks = [];
let index = new Map(); // 每个字出现的位置

function learn(raw) {
  text = raw;
  toks = split(raw);
  toks.forEach((t, i) => { if (!index.has(t)) index.set(t, []); index.get(t).push(i); });
}

function counts(ctx, k) {
  for (let n = Math.min(k, ctx.length); n > 0; n--) {
    const tail = ctx.slice(-n);
    const key = tail.join('\u0001');
    let hit = memo.get(key);
    if (!hit) {
      hit = new Map();
      for (const p of index.get(tail[n - 1]) || []) {
        let ok = true;
        for (let j = 1; j < n; j++) if (toks[p - j] !== tail[n - 1 - j]) { ok = false; break; }
        const nx = toks[p + 1];
        if (ok && nx && nx !== '\n') hit.set(nx, (hit.get(nx) || 0) + 1);
      }
      memo.set(key, hit);
    }
    if (hit.size) return hit;
  }
  return null;
}

function dist(ctx, k, temp = 1) {
  const c = counts(ctx, k);
  if (!c) return [];
  const list = [...c].map(([t, n]) => [t, n ** (1 / temp)]);
  const sum = list.reduce((a, b) => a + b[1], 0);
  return list.map(([t, n]) => [t, n / sum]).sort((a, b) => b[1] - a[1]);
}

function draw(d) {
  let r = Math.random();
  for (const x of d) { r -= x[1]; if (r <= 0) return x; }
  return d[0];
}

// 稿纸
const ROWS = 4;
let ctx = [], n = 0, timer = 0, running = true, seen = false;

function cell(t, cls, p) {
  const e = document.createElement('div');
  e.className = `c ${cls}${t.length > 1 ? ' sm' : ''}`;
  if (p != null) { const i = document.createElement('i'); i.textContent = Math.round(p * 100); e.append(i); }
  const b = document.createElement('b'); b.textContent = t; e.append(b);
  return e;
}

function blankRow(tag = 'div') {
  const r = document.createElement(tag); r.className = 'row';
  for (let i = 0; i < cols(); i++) { const c = document.createElement('div'); c.className = 'c'; r.append(c); }
  return r;
}

function title() {
  const h = $('t'); h.replaceChildren(); h.setAttribute('aria-label', TITLE);
  const pad = cols() > 10 ? 2 : 0;
  for (let i = 0; i < cols(); i++) h.append(cell(TITLE[i - pad] || '', ''));
}

const at = (i) => $('lines').children[Math.floor(i / cols())]?.children[i % cols()];

function put(t, cls, p) { at(n)?.replaceWith(cell(t, cls, p)); n++; ctx.push(t); }

function sheet() {
  clearTimeout(timer);
  $('lines').replaceChildren(...Array.from({ length: ROWS }, () => blankRow()));
  n = 2; ctx = [];
  const s = STARTS[Math.floor(Math.random() * STARTS.length)];
  split(s).join('').split('').forEach((t) => put(t, 'seed'));
  offer();
}

function offer() {
  const full = n >= ROWS * cols();
  const d = full ? [] : dist(ctx, 2);
  $('cands').replaceChildren(...d.slice(0, 5).map(([t, p]) => {
    const b = document.createElement('button'); b.type = 'button';
    b.style.setProperty('--p', `${Math.max(3, p * 100)}%`);
    b.innerHTML = '<b></b><span></span>';
    b.firstChild.textContent = t; b.lastChild.textContent = `${Math.round(p * 100)}%`;
    b.setAttribute('aria-label', `选“${t}”，把握 ${Math.round(p * 100)}%`);
    b.onclick = () => { stop(); write(t, p, true); };
    return b;
  }));
  $('hint').textContent = full ? '这张纸写满了，换一张再写。' : running
    ? '下一个字，它在这几个里面挑。你也可以替它选。' : '笔在你手里。选一个字，看它接下来想写什么。';
  $('pause').disabled = full;
  if (!full) at(n)?.classList.add('next');
  if (running && !full && seen) timer = setTimeout(() => { const x = draw(d); if (x) write(...x); }, wait());
}

function wait() {
  const last = ctx.at(-1);
  return '。？！'.includes(last) ? 1500 : '，、：'.includes(last) ? 900 : 520;
}

function write(t, p, you) {
  put(t, you ? 'ai you' : 'ai', p);
  if ('。？！'.includes(t) && n < ROWS * cols()) {
    // 句号后另起一句，从读过的句子开头里挑一个字
    const starts = toks.filter((x, i) => toks[i - 1] === '\n' && x.length === 1);
    put(starts[Math.floor(Math.random() * starts.length)], 'seed');
  }
  offer();
}

function stop() { running = false; clearTimeout(timer); $('pause').textContent = '接着写'; }
$('pause').onclick = () => {
  if (running) { stop(); offer(); } else { running = true; $('pause').textContent = '停笔'; offer(); }
};
$('again').onclick = () => { running = !still; $('pause').textContent = running ? '停笔' : '接着写'; sheet(); };

// 看多远
function copied(list) {
  const on = new Array(list.length).fill(false);
  for (let i = 0; i + 8 <= list.length; i++)
    if (text.includes(list.slice(i, i + 8).join(''))) for (let j = i; j < i + 8; j++) on[j] = true;
  return on;
}
function ladder() {
  const s = '时间';
  $('ladder').replaceChildren(...[1, 2, 3, 4].map((k) => {
    const out = split(s);
    while (out.length < 44) {
      const d = dist(out, k); if (!d.length) break;
      const t = draw(d)[0]; out.push(t);
      if ('。？！'.includes(t)) break;
    }
    const on = copied(out);
    const row = document.createElement('div'); row.className = 'step';
    const lab = document.createElement('span'); lab.textContent = `回看 ${k} 个字`;
    const p = document.createElement('p');
    out.forEach((t, i) => {
      const e = document.createElement(i < 2 ? 'em' : on[i] ? 'mark' : 'span');
      if (e.tagName === 'SPAN') { p.append(t); return; }
      if (e.tagName === 'MARK' && p.lastChild?.nodeName === 'MARK') { p.lastChild.append(t); return; }
      e.textContent = t; p.append(e);
    });
    row.append(lab, p); return row;
  }));
}
$('rewrite').onclick = ladder;

// 温度
const LEAD = '它不';
function bars() {
  const d = dist(split(LEAD), 1, +$('temp').value).slice(0, 7);
  const box = $('bars');
  if (!box.children.length) {
    const l = document.createElement('p'); l.className = 'lead'; l.append(LEAD, document.createElement('u')); box.append(l);
    d.forEach(() => { const r = document.createElement('div'); r.className = 'bar'; r.innerHTML = '<b></b><div></div><span></span>'; box.append(r); });
  }
  d.forEach(([t, p], i) => {
    const r = box.children[i + 1];
    r.children[0].textContent = t;
    r.children[1].style.setProperty('--p', `${p * 100}%`);
    r.children[2].textContent = `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
  });
}
$('temp').oninput = bars;

// 来路
const EVENTS = [
  ['1951', '香农请人猜下一个字母', '信息论的创始人用英文做了一个实验：给人看前文，让他猜下一个字母，借此估算语言有多少是可以预料的。', '论文：Prediction and Entropy of Printed English', 'https://www.nokia.com/bell-labs/publications-and-media/publications/prediction-and-entropy-of-printed-english/'],
  ['1966', 'ELIZA 学会了接话', '它靠人写好的规则，把你的话换个说法问回来，并不预测什么，却让不少人觉得被理解了。', '回顾：ELIZA Reinterpreted', 'https://arxiv.org/html/2406.17650v1'],
  ['2013', '词变成了一串数字', 'word2vec 从大量文字里算出每个词的位置，意思相近的词会靠在一起。', '论文：word2vec', 'https://arxiv.org/abs/1301.3781'],
  ['2017', 'Transformer 让它同时看全文', '过去的模型要从左到右一个个读。新结构只用“注意力”，每个词都能直接看到别的词，训练也快得多。', '论文：Attention Is All You Need', 'https://arxiv.org/abs/1706.03762'],
  ['2020', 'GPT-3 把规模推到 1750 亿参数', '同样是猜下一个词，规模大了以后，只要在开头给几个例子，它就能照着做新任务。', '论文：Language Models are Few-Shot Learners', 'https://arxiv.org/pdf/2005.14165'],
  ['2022', 'ChatGPT 开放给所有人', '11 月 30 日上线。模型被训练成按对话的方式回答，普通人第一次能直接和它聊天。', 'OpenAI：Introducing ChatGPT', 'https://openai.com/index/chatgpt/'],
  ['2024', '诺贝尔物理学奖颁给神经网络', '霍普菲尔德和辛顿获奖，理由是他们为人工神经网络的机器学习打下了基础。', '诺贝尔奖官网', 'https://www.nobelprize.org/prizes/physics/2024/press-release/'],
  ['2025', 'DeepSeek-R1 先想再答', '论文说明，只用奖励答对的方式训练，模型也会自己学着写出一步步的推理。', '论文：DeepSeek-R1', 'https://arxiv.org/abs/2501.12948'],
];
$('events').replaceChildren(...EVENTS.map(([y, h, d, s, u]) => {
  const li = document.createElement('li');
  li.innerHTML = '<div class="yr"></div><div><h3></h3><p></p><a rel="noopener"></a></div>';
  const yr = li.firstChild; yr.setAttribute('role', 'img'); yr.setAttribute('aria-label', y);
  [...y].forEach((c) => { const b = document.createElement('b'); b.textContent = c; yr.append(b); });
  const [h3, p, a] = li.lastChild.children;
  h3.textContent = h; p.textContent = d; a.textContent = s; a.href = u;
  return li;
}));

title();
$('lines').replaceChildren(...Array.from({ length: ROWS }, () => blankRow()));
fetch('./corpus.txt').then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((raw) => {
  learn(raw);
  $('count').textContent = `${(raw.match(/[\u4e00-\u9fff]/g).length / 10000).toFixed(1)} 万`;
  if (still) stop();
  ladder(); bars();
  let w = cols();
  new IntersectionObserver(([e]) => {
    const was = seen; seen = e.isIntersecting;
    if (!was && seen) { if (n) offer(); else sheet(); } else if (!seen) clearTimeout(timer);
  }).observe($('sheet'));
  addEventListener('resize', () => { if (cols() !== w) { w = cols(); title(); sheet(); } });
}).catch(() => { $('hint').textContent = '语料没有加载出来，刷新一下再试。'; });
