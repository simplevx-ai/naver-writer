'use strict';
/* 네이버 글쓰기 도우미 — 클로드는 자료 조사·기획·초안, 사람은 사실 입력·승인·검수·발행 */
const APP_VERSION = '1.1.0';
const LS_KEY = 'ngw_state_v1';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const thisMonth = () => today().slice(0, 7);

/* ───────── 기본값 ───────── */
const DEFAULT_BANNED = [
  '최고의', '최저가', '100%', '무조건', '업계 최초', '국내 1위', '완벽한', '완벽하게', '경력 10년', 'A/S 1년',
  '알아보겠습니다', '알아보도록 하겠습니다', '살펴보겠습니다', '결론적으로', '다양한', '효과적인', '효과적으로',
  '함으로써', '도움이 되셨길 바랍니다', '도움이 되셨으면 좋겠습니다', '놓치지 마세요', '꿀팁 대방출'
].join('\n');

const NUM_RULE = `[숫자 검증 규칙 — 예외 없음]
1. 기억이나 학습 데이터만으로 수치를 작성하지 않는다.
2. 작업 시간, 가격, 제품 규격은 반드시 제공된 자료(현장 정보·숫자 창고)를 확인한다.
3. 공식 자료가 필요한 숫자는 숫자 창고에 있는 것만 쓴다.
4. 공공 통계는 출처와 기준일을 함께 표시한다.
5. 확인할 수 없는 수치는 임의로 추정하지 않는다.
6. 정보가 부족하면 그 자리에 '확인 필요'라고 적는다.
7. 실제 작업하지 않은 내용을 경험한 것처럼 작성하지 않는다.`;

const HUMAN_CHECKS = [
  ['real', '실제 작업과 다른 내용이 없다'],
  ['nums', '확인 안 된 숫자가 없다 (한글로 쓴 숫자 "두 시간" 같은 것도 봤다)'],
  ['kw', '키워드를 억지로 반복하지 않았다'],
  ['sim', '이전 글과 지나치게 비슷하지 않다'],
  ['tone', '일반 AI 말투를 내 말투로 고쳤다'],
  ['help', '고객에게 실제로 도움이 되는 내용이다'],
  ['photo', '사진과 설명이 맞다'],
  ['contact', '전화번호·지역·아파트 이름이 맞다']
];
const NAVER_CHECKS = [
  ['login', '네이버 로그인은 내가 직접 했다'],
  ['paste', '글을 네이버 글쓰기 화면에 내가 직접 붙여넣었다'],
  ['photos', '사진을 표시된 자리에 직접 넣고, 주황색 표시 줄은 지웠다'],
  ['tmp', '임시저장을 눌렀다'],
  ['preview', '모바일 미리보기로 한 번 더 봤다'],
  ['pub', '발행 버튼은 내가 직접 눌렀다']
];
const STAGES = ['작업 전', '작업 중', '작업 후', '기타'];

function defaultState() {
  return {
    v: 1,
    biz: [
      { id: 'tv', name: '엔오원TV', blogId: 'no1-tv', phone: '010-2199-3262', area: '대구·경북',
        servicesText: '벽걸이 TV 설치\n무타공 TV 설치\nTV 이전 설치\nTV 선정리\n대형 TV 설치', customers: '', intro: '', banned: '' },
      { id: 'sys', name: '엔오원시스템', blogId: '', phone: '010-2199-3262', area: '대구·경북',
        servicesText: '미세방충망\n블랙스텐 방충망\n방충망 교체\n타일 복원\n기타 복원 시공', customers: '', intro: '', banned: '' }
    ],
    originals: { tv: [{}, {}, {}], sys: [{}, {}, {}] },
    guide: { tv: '', sys: '' },
    skills: [],
    facts: [],
    posts: [],
    stats: {},
    settings: { banned: DEFAULT_BANNED, aiNote: false,
      aiNoteText: '이 글은 직접 찍은 현장 사진과 작업 기록을 바탕으로, 글 정리에 AI의 도움을 받았습니다.',
      goals: { tv: 2, screen: 2, tile: 1, info: 1 } }
  };
}

/* ───────── 저장 ───────── */
let S = load();
function load() {
  try {
    const t = localStorage.getItem(LS_KEY);
    if (t) return migrate(JSON.parse(t));
  } catch (e) { console.warn(e); }
  return defaultState();
}
function migrate(s) {
  const d = defaultState();
  for (const k in d) if (s[k] === undefined) s[k] = d[k];
  for (const k in d.settings) if (s.settings[k] === undefined) s.settings[k] = d.settings[k];
  for (const b of d.biz) {
    if (!s.originals[b.id]) s.originals[b.id] = [{}, {}, {}];
    if (s.guide[b.id] === undefined) s.guide[b.id] = '';
  }
  return s;
}
let saveTimer;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 350); }
function saveNow() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(S));
    $('#saved').textContent = '저장됨 ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    toast('저장 실패 — 저장 공간이 꽉 찼을 수 있어요. 백업한 뒤 오래된 글을 지워 주세요.', true);
  }
}

/* 사진은 용량이 커서 브라우저 안 데이터베이스(IndexedDB)에 따로 저장 */
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (this.db) return res(this.db);
      const r = indexedDB.open('ngw_photos', 1);
      r.onupgradeneeded = () => { const st = r.result.createObjectStore('photos', { keyPath: 'id' }); st.createIndex('postId', 'postId'); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async store(mode) { return (await this.open()).transaction('photos', mode).objectStore('photos'); },
  async put(p) { return reqP((await this.store('readwrite')).put(p)); },
  async del(id) { return reqP((await this.store('readwrite')).delete(id)); },
  async byPost(pid) { const a = await reqP((await this.store('readonly')).index('postId').getAll(pid)); return a.sort((x, y) => x.order - y.order); },
  async all() { return reqP((await this.store('readonly')).getAll()); },
  async clear() { return reqP((await this.store('readwrite')).clear()); }
};

/* ───────── 작은 도구 ───────── */
function getPath(o, p) { return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
function setPath(o, p, v) {
  const ks = p.split('.'); let a = o;
  for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = {}; a = a[ks[i]]; }
  a[ks[ks.length - 1]] = v;
}
let toastT;
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), bad ? 4500 : 2200);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}
async function copyHtml(html, plain) {
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([plain], { type: 'text/plain' })
    })]);
    return true;
  } catch (e) {
    const d = document.createElement('div'); d.contentEditable = 'true'; d.innerHTML = html;
    d.style.position = 'fixed'; d.style.left = '-9999px'; document.body.appendChild(d);
    const r = document.createRange(); r.selectNodeContents(d); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    const ok = document.execCommand('copy'); s.removeAllRanges(); d.remove(); return ok;
  }
}
function download(name, content, type = 'text/markdown;charset=utf-8') {
  const a = document.createElement('a');
  a.href = typeof content === 'string' && content.startsWith('data:') ? content : URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
const lines = t => (t ? String(t).split('\n').length : 0);
const charsNoSpace = t => String(t || '').replace(/\s/g, '').length;
const bizOf = id => S.biz.find(b => b.id === id) || S.biz[0];
const services = b => String(b.servicesText || '').split('\n').map(x => x.trim()).filter(Boolean);
const bannedList = b => (S.settings.banned + '\n' + (b?.banned || '')).split('\n').map(x => x.trim()).filter(Boolean);

/* ───────── 화면 상태 ───────── */
let view = 'home';
let curBiz = 'tv';
let curSkill = null;
let curPost = null;
let curPhotos = [];
let postStep = 1;
let statsMonth = thisMonth();
let postFilter = '전체';

/* ───────── 입력 칸 만들기 ───────── */
function fld(label, path, o = {}) {
  const v = getPath(S, path) ?? '';
  const lab = `<span>${label}${o.req ? ' <em>*</em>' : ''}</span>`;
  const help = o.help ? `<small class="help">${o.help}</small>` : '';
  const rr = o.rr ? ' data-rr' : '';
  if (o.type === 'area') {
    return `<label class="fld">${lab}<textarea data-b="${path}" rows="${o.rows || 4}" class="${o.cls || ''}" placeholder="${esc(o.ph || '')}"${rr}>${esc(v)}</textarea>${o.count ? `<small class="cnt" data-cnt="${path}"></small>` : ''}${help}</label>`;
  }
  if (o.type === 'check') return `<label class="chk"><input type="checkbox" data-b="${path}" ${v ? 'checked' : ''}${rr}> <span>${label}</span></label>`;
  if (o.type === 'select') {
    return `<label class="fld">${lab}<select data-b="${path}"${rr}>${o.options.map(x => {
      const [val, txt] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(txt)}</option>`;
    }).join('')}</select>${help}</label>`;
  }
  return `<label class="fld">${lab}<input type="${o.type || 'text'}" data-b="${path}" value="${esc(v)}" placeholder="${esc(o.ph || '')}"${rr}>${help}</label>`;
}
function bizTabs() {
  return `<div class="sub-tabs">${S.biz.map(b => `<button data-a="setBiz" data-x="${b.id}" class="${curBiz === b.id ? 'on' : ''}">${esc(b.name)}</button>`).join('')}</div>`;
}
function aiBox(key, title, desc, resultPath, o = {}) {
  return `<div class="ai-box">
    <div class="who ai">🤖 클로드가 할 일 — ${title}</div>
    <div class="muted">${desc}</div>
    <div class="row">
      <button class="b ai" data-a="copyPrompt" data-k="${key}" ${o.disabled ? 'disabled' : ''}>① 요청문 복사</button>
      <button class="b" data-a="openClaude">② 클로드 열기</button>
      <button class="b sm" data-a="showPrompt" data-k="${key}">요청문 미리 보기</button>
    </div>
    ${o.disabled ? `<div class="note bad">${o.disabled}</div>` : ''}
    <div class="me-box" style="margin-bottom:0">
      <div class="who me">✍️ 내가 할 일 — 클로드 답을 아래에 붙여넣기</div>
      <textarea data-b="${resultPath}" rows="${o.rows || 10}" class="${o.big ? 'big' : ''}" placeholder="클로드가 준 답을 그대로 붙여넣으세요">${esc(getPath(S, resultPath) || '')}</textarea>
      <small class="cnt" data-cnt="${resultPath}"></small>
      ${o.after || ''}
    </div>
  </div>`;
}

/* ───────── 그리기 ───────── */
function render() {
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view || (view === 'post' && b.dataset.v === 'posts')));
  const V = { home: vHome, posts: vPosts, post: vPost, biz: vBiz, orig: vOrig, skills: vSkills, facts: vFacts, stats: vStats, rules: vRules };
  $('#main').innerHTML = (V[view] || vHome)();
  updCounts();
  if (view === 'post' && postStep === 2) drawPhotos();
  if (view === 'stats') statsTotals();
}
function updCounts() {
  $$('[data-cnt]').forEach(el => {
    const t = getPath(S, el.dataset.cnt) || '';
    el.textContent = `${lines(t)}줄 · 공백 빼고 ${charsNoSpace(t).toLocaleString()}자`;
  });
}

/* 홈 */
function buildStatus() {
  const mineN = id => (S.originals[id] || []).filter(o => o.mine && (o.text || '').trim()).length;
  const refsN = S.skills.reduce((n, s) => n + (s.refs || []).filter(r => (r.title || r.text || '').trim()).length, 0);
  const bizOk = S.biz.every(b => b.name && b.phone && services(b).length);
  const pub = S.posts.filter(p => p.status === '발행완료').length;
  return [
    ['사업체 정보 입력', bizOk, '두 업체 이름·전화·서비스', 'biz'],
    ['내가 직접 쓴 글 3개씩 넣기', S.biz.every(b => mineN(b.id) >= 3), S.biz.map(b => `${b.name} ${mineN(b.id)}/3`).join(' · '), 'orig'],
    ['220줄 글쓰기 안내서 만들기', S.biz.every(b => lines(S.guide[b.id]) >= 150), S.biz.map(b => `${b.name} ${lines(S.guide[b.id])}줄`).join(' · '), 'orig'],
    ['나만의 글쓰기 스킬 만들기', S.skills.some(s => (s.result || '').trim()), `스킬 ${S.skills.filter(s => (s.result || '').trim()).length}개`, 'skills'],
    ['경쟁 인기 글 30개 분석', refsN >= 30, `${refsN}/30편`, 'skills'],
    ['숫자 창고 채우기', S.facts.filter(f => f.value && (f.source || f.kind === '작업 기록')).length >= 5, `${S.facts.length}개`, 'facts'],
    ['첫 글 초안 쓰기', S.posts.some(p => (p.body || '').trim()), `글 ${S.posts.length}편`, 'posts'],
    ['검수 통과', S.posts.some(p => p.status !== '작성중'), '', 'posts'],
    ['네이버에 직접 발행', pub > 0, `발행 ${pub}편`, 'posts'],
    ['성과 기록 시작', Object.keys(S.stats).length > 0, '', 'stats']
  ];
}
function weekStart() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
function goalBucket(p) {
  if (p.kind === '정보') return 'info';
  if (p.bizId === 'tv') return 'tv';
  if (/타일|복원/.test(p.service || '')) return 'tile';
  return 'screen';
}
function vHome() {
  const st = buildStatus(); const done = st.filter(x => x[1]).length;
  const ws = ymd(weekStart());
  const wk = { tv: 0, screen: 0, tile: 0, info: 0 };
  S.posts.filter(p => p.status === '발행완료' && (p.publishedAt || '') >= ws).forEach(p => wk[goalBucket(p)]++);
  const G = S.settings.goals; const names = { tv: '벽걸이 TV 설치', screen: '방충망', tile: '타일 복원', info: '정보성 글' };
  const recent = [...S.posts].sort((a, b) => (b.updated || '').localeCompare(a.updated || '')).slice(0, 5);
  return `
  <div class="card">
    <h2 style="margin-top:0">오늘 할 일</h2>
    <div class="row"><button class="b pri big-btn" data-a="newPost">＋ 새 글 쓰기</button>
    <span class="muted">현장 정보·사진만 넣으면, 클로드에게 줄 요청문은 프로그램이 만들어 줘요.</span></div>
    <div class="legend"><span class="tag ai">🤖 클로드가 하는 일</span><span class="tag me">✍️ 내가 하는 일</span><span class="tag">⚙️ 프로그램이 자동으로</span></div>
  </div>
  <div class="grid2">
    <div class="card">
      <h3>구축 순서 (${done}/10)</h3>
      <div class="prog"><i style="width:${done * 10}%"></i></div>
      ${st.map((x, i) => `<div class="bstep ${x[1] ? 'done' : ''}"><div class="n">${x[1] ? '✓' : i + 1}</div><div class="t"><b>${x[0]}</b><div class="muted">${esc(x[2])}</div></div><button class="b sm" data-a="go" data-x="${x[3]}">열기</button></div>`).join('')}
    </div>
    <div>
      <div class="card">
        <h3>이번 주 발행 목표 (월요일부터)</h3>
        ${Object.keys(names).map(k => `<div style="margin:8px 0"><div class="row" style="margin:0;justify-content:space-between"><span>${names[k]}</span><b>${wk[k]} / ${G[k]}편</b></div><div class="prog"><i style="width:${Math.min(100, (wk[k] / (G[k] || 1)) * 100)}%"></i></div></div>`).join('')}
        <div class="muted">실제 작업 사례가 있을 때만 쓰세요. 하루 1~2편까지.</div>
      </div>
      <div class="card">
        <h3>최근 글</h3>
        <div class="list">${recent.length ? recent.map(postItem).join('') : '<div class="muted">아직 글이 없어요.</div>'}</div>
      </div>
    </div>
  </div>`;
}
function statusTag(s) { return `<span class="tag ${s === '발행완료' ? 'ok' : s === '검수완료' ? 'ai' : 'warn'}">${s}</span>`; }
function postItem(p) {
  const b = bizOf(p.bizId);
  const t = p.title || [p.site?.region, p.site?.apt, p.service].filter(Boolean).join(' ') || '(제목 없음)';
  return `<div class="item"><div class="t"><b>${esc(t)}</b><span class="muted">${esc(b.name)} · ${esc(p.kind)} · ${esc(p.service || '')} · ${esc((p.updated || '').slice(0, 10))}</span></div>${statusTag(p.status)}<button class="b sm" data-a="openPost" data-x="${p.id}">열기</button></div>`;
}

/* 글 목록 */
function vPosts() {
  const F = ['전체', '작성중', '검수완료', '발행완료'];
  const list = [...S.posts].filter(p => postFilter === '전체' || p.status === postFilter).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  return `<h2>글 목록</h2>
  <div class="row"><button class="b pri" data-a="newPost">＋ 새 글</button>
  <div class="sub-tabs" style="margin:0">${F.map(f => `<button data-a="filter" data-x="${f}" class="${postFilter === f ? 'on' : ''}">${f} (${f === '전체' ? S.posts.length : S.posts.filter(p => p.status === f).length})</button>`).join('')}</div></div>
  <div class="card list">${list.length ? list.map(p => postItem(p).replace('</div><', `</div><button class="b sm bad" data-a="delPost" data-x="${p.id}">지우기</button><`)).join('') : '<div class="muted">글이 없어요.</div>'}</div>`;
}

/* 사업체 */
function vBiz() {
  return `<h2>사업체 정보</h2>
  <div class="note">두 업체는 고객과 검색어가 달라서 <b>글쓰기 안내서·스킬·키워드를 따로</b> 관리해요. 여기에는 <b>확인된 사실만</b> 적으세요. 클로드는 여기 없는 경력·A/S 기간을 지어내지 않게 되어 있어요.</div>
  <div class="grid2">${S.biz.map((b, i) => `<div class="card">
    <h3>${esc(b.name)}</h3>
    ${fld('업체 이름', `biz.${i}.name`, { req: 1 })}
    ${fld('네이버 블로그 아이디', `biz.${i}.blogId`, { ph: '예: no1-tv', help: 'blog.naver.com/<b>여기</b> 부분' })}
    ${fld('전화번호', `biz.${i}.phone`, { req: 1 })}
    ${fld('지역', `biz.${i}.area`)}
    ${fld('주요 서비스 (한 줄에 하나)', `biz.${i}.servicesText`, { type: 'area', rows: 5, req: 1 })}
    ${fld('주요 고객층', `biz.${i}.customers`, { ph: '예: 신축 입주 아파트, 이사하는 집, 상가' })}
    ${fld('사업 소개 (확인된 사실만)', `biz.${i}.intro`, { type: 'area', rows: 3, ph: '예: 국내산 자재 사용, 시공 기사가 직접 시공' })}
    ${fld('이 업체만의 금지 표현 (한 줄에 하나)', `biz.${i}.banned`, { type: 'area', rows: 3 })}
  </div>`).join('')}</div>`;
}

/* 내 원문 + 220줄 안내서 */
function vOrig() {
  const b = bizOf(curBiz); const arr = S.originals[b.id];
  const mineN = arr.filter(o => o.mine && (o.text || '').trim()).length;
  return `<h2>내 원문·글쓰기 안내서</h2>
  ${bizTabs()}
  <div class="note"><b>기준 글은 반드시 내가 직접 쓴 글</b>이어야 해요. AI가 쓴 글을 기준으로 주면 AI 말투가 계속 복사돼요. 직접 작업하고, 실제 사진이 있고, 과정을 자세히 쓴 글을 고르세요.</div>
  <div class="me-box"><div class="who me">✍️ 1단계 — 내가 직접 쓴 글 3편 붙여넣기 (${mineN}/3)</div>
  <div class="muted">네이버 블로그에서 글 본문을 전체 선택(Ctrl+A)해 복사한 뒤 붙여넣으세요. 예: ① 벽걸이 TV 설치 후기 ② 방충망 교체 후기 ③ 타일 복원 등 기타 후기</div></div>
  ${arr.map((o, i) => `<div class="card">
    <h3>원문 ${i + 1}</h3>
    <div class="grid2">${fld('제목', `originals.${b.id}.${i}.title`)}${fld('글 주소', `originals.${b.id}.${i}.url`, { type: 'url', ph: 'https://blog.naver.com/...' })}</div>
    ${fld('본문', `originals.${b.id}.${i}.text`, { type: 'area', rows: 8, count: 1 })}
    ${fld('<b>내가 직접 쓴 글이 맞습니다</b> (AI가 쓴 글 아님)', `originals.${b.id}.${i}.mine`, { type: 'check' })}
  </div>`).join('')}
  ${aiBox('guide', '말투 분석 + 220줄 글쓰기 안내서 만들기',
    '내 글 3편의 말투·문장 길이·도입부·전개·마무리 습관 10가지를 분석하고, 15개 항목으로 된 약 220줄 안내서를 만들어요. 이 안내서와 원문 3편은 앞으로 모든 글 요청문에 같이 들어가요.',
    `guide.${b.id}`, { rows: 16, big: 1, disabled: mineN === 0 ? '"내가 직접 쓴 글" 체크가 된 원문이 아직 없어요.' : '',
      after: `<div class="row"><button class="b sm" data-a="dlGuide">안내서 파일로 저장(.md)</button><span class="muted">목표 약 220줄 (150줄 넘으면 완료로 봐요)</span></div>` })}`;
}

/* 인기 글 분석 → 글쓰기 스킬 */
function vSkills() {
  const b = bizOf(curBiz);
  const list = S.skills.filter(s => s.bizId === b.id);
  const sk = S.skills.find(s => s.id === curSkill && s.bizId === b.id);
  let ed = '';
  if (sk) {
    const i = S.skills.indexOf(sk);
    const q = encodeURIComponent(((sk.keyword || sk.service || '') + ' 후기').trim());
    ed = `<div class="card">
      <div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(sk.service)} — ${esc(sk.keyword || '키워드 없음')}</h3>
      <button class="b sm bad" data-a="delSkill">이 분석 지우기</button></div>
      <div class="grid2">${fld('서비스', `skills.${i}.service`, { type: 'select', options: services(b) })}${fld('검색 키워드', `skills.${i}.keyword`, { ph: '예: 무타공 TV 설치 후기' })}</div>
      <div class="me-box"><div class="who me">✍️ 내가 할 일 — 공감·댓글 많은 후기 5편 찾아서 넣기</div>
        <div class="row"><a class="btn" target="_blank" rel="noopener" href="https://search.naver.com/search.naver?ssc=tab.blog.all&query=${q}">네이버에서 "${esc(decodeURIComponent(q))}" 찾기 ↗</a></div>
        <div class="note bad" style="margin:6px 0">다른 업체 글에서 가져와도 되는 건 <b>구조와 정보 전달 방식</b>뿐이에요. 문장·사진·고객 후기를 내 글에 쓰면 안 돼요. 본문은 분석용으로만 쓰고, 내 글에 비슷한 문장이 나오면 검수에서 막아요.</div>
        <div class="muted">공감·댓글이 많다고 검색 상위는 아니에요. 검색 결과 위쪽 글인지, 사진 구성과 실제 작업 정보가 좋은지도 같이 보세요.</div>
      </div>
      ${sk.refs.map((r, j) => `<div class="card" style="background:var(--bg)">
        <b>인기 글 ${j + 1}</b>
        <div class="grid2">${fld('제목', `skills.${i}.refs.${j}.title`)}${fld('주소', `skills.${i}.refs.${j}.url`, { type: 'url' })}</div>
        <div class="grid2">${fld('공감 수', `skills.${i}.refs.${j}.likes`, { type: 'number' })}${fld('댓글 수', `skills.${i}.refs.${j}.comments`, { type: 'number' })}</div>
        ${fld('본문 (분석용 — 내 글에 쓰지 않음)', `skills.${i}.refs.${j}.text`, { type: 'area', rows: 4 })}
        ${fld('내가 본 점 (선택)', `skills.${i}.refs.${j}.memo`, { type: 'area', rows: 2, ph: '제목 검색어 / 첫 문단 / 사진 전후 / 작업 설명 / 마무리 / 댓글 질문 / 공감 받은 부분' })}
      </div>`).join('')}
      ${aiBox('skill', '공통점을 뽑아 "글쓰기 스킬" 만들기', '5편의 제목·첫 문단·사진·본문 흐름·정보·마무리·댓글 질문의 공통점을 구조만 뽑아, 다음 글에서도 꺼내 쓰는 내 규칙으로 만들어요.', `skills.${i}.result`, { rows: 12,
        after: `<div class="row"><button class="b sm" data-a="dlSkill">스킬 파일로 저장(.md)</button></div>` })}
    </div>`;
  }
  return `<h2>인기 글 분석 → 글쓰기 스킬</h2>
  ${bizTabs()}
  <div class="card">
    <div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(b.name)} 분석 묶음 (${list.length})</h3><button class="b pri" data-a="newSkill">＋ 새 분석 묶음</button></div>
    <div class="muted">서비스마다 따로 만드세요. 예: 벽걸이 TV 설치 후기 5편 · 무타공 TV 설치 후기 5편 · TV 선정리 후기 5편</div>
    <div class="list">${list.map(s => `<div class="item"><div class="t"><b>${esc(s.service)} — ${esc(s.keyword || '키워드 없음')}</b><span class="muted">글 ${s.refs.filter(r => (r.title || r.text || '').trim()).length}/5 · ${(s.result || '').trim() ? '스킬 완성' : '스킬 아직'}</span></div>${(s.result || '').trim() ? '<span class="tag ok">스킬</span>' : ''}<button class="b sm" data-a="openSkill" data-x="${s.id}">열기</button></div>`).join('')}</div>
  </div>${ed}`;
}

/* 숫자 창고 */
function vFacts() {
  const old = d => d && (Date.now() - new Date(d).getTime()) > 365 * 864e5;
  return `<h2>숫자 창고</h2>
  <div class="note">AI가 <b>기억으로 쓴 숫자는 쓰지 않아요.</b> 글에는 ① 새 글의 현장 정보에 적은 숫자 ② 여기 적은 숫자만 들어갈 수 있어요. 그 밖의 숫자는 검수 단계에서 프로그램이 찾아서 막아요.</div>
  <div class="card">
    <div class="row" style="justify-content:space-between"><h3 style="margin:0">확인한 숫자 (${S.facts.length})</h3><button class="b pri" data-a="addFact">＋ 숫자 추가</button></div>
    <div class="tbl-wrap"><table>
      <tr><th>무엇</th><th>값</th><th>단위</th><th>종류</th><th>출처 (기관·제조사·주소)</th><th>기준일</th><th></th></tr>
      ${S.facts.map((f, i) => `<tr>
        <td><input type="text" data-b="facts.${i}.label" value="${esc(f.label)}" placeholder="예: 미세방충망 메시 수"></td>
        <td style="width:90px"><input type="text" data-b="facts.${i}.value" value="${esc(f.value)}"></td>
        <td style="width:70px"><input type="text" data-b="facts.${i}.unit" value="${esc(f.unit)}"></td>
        <td style="width:120px"><select data-b="facts.${i}.kind">${['작업 기록', '제조사 자료', '공공기관', '시장 통계'].map(k => `<option ${k === f.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></td>
        <td><input type="text" data-b="facts.${i}.source" value="${esc(f.source)}" placeholder="예: 질병관리청 보도자료"></td>
        <td style="width:140px"><input type="date" data-b="facts.${i}.date" value="${esc(f.date)}"></td>
        <td><button class="b sm bad" data-a="delFact" data-x="${i}">지우기</button>
        ${(!f.source && f.kind !== '작업 기록') ? '<div class="tag bad">출처 없음</div>' : ''}${old(f.date) ? '<div class="tag warn">1년 넘음</div>' : ''}</td>
      </tr>`).join('')}
    </table></div>
    <div class="muted" style="margin-top:8px">숫자 관리 규칙 — 실제 작업 시간: 작업 기록 / 제품 규격: 제조사 자료 / 법적 기준: 정부·공공기관 / 시장 통계: 출처와 기준일 표시 / 확인 못 한 숫자: 쓰지 않음</div>
  </div>`;
}

/* 성과 */
function vStats() {
  const pubs = S.posts.filter(p => p.status === '발행완료');
  const M = S.stats[statsMonth] || {};
  return `<h2>성과 기록</h2>
  <div class="card">
    <div class="row">${'<label class="fld" style="margin:0"><span>달</span><input type="month" id="statsMonth" value="' + statsMonth + '"></label>'}</div>
    <div class="me-box"><div class="who me">✍️ 내가 할 일 — 네이버 블로그 통계에서 보고 적기</div><div class="muted">블로그 관리 → 통계에서 글별 조회수·유입 검색어를 보고, 그 글을 보고 온 전화·문자 수를 적어요.</div></div>
    <div id="statsTotal"></div>
    <div class="tbl-wrap"><table>
      <tr><th>글</th><th>조회수</th><th>유입 검색어</th><th>문의 수</th></tr>
      ${pubs.map(p => `<tr><td><b>${esc(p.title || '(제목 없음)')}</b><div class="muted">${esc(bizOf(p.bizId).name)} · ${esc(p.publishedAt || '')}${p.naverUrl ? ` · <a href="${esc(p.naverUrl)}" target="_blank" rel="noopener">글 보기</a>` : ''}</div></td>
        <td style="width:90px"><input type="number" data-b="stats.${statsMonth}.${p.id}.views" value="${esc(M[p.id]?.views || '')}"></td>
        <td><input type="text" data-b="stats.${statsMonth}.${p.id}.keywords" value="${esc(M[p.id]?.keywords || '')}" placeholder="예: 수성구 벽걸이tv"></td>
        <td style="width:80px"><input type="number" data-b="stats.${statsMonth}.${p.id}.calls" value="${esc(M[p.id]?.calls || '')}"></td></tr>`).join('') || '<tr><td colspan="4" class="muted">발행한 글이 아직 없어요.</td></tr>'}
    </table></div>
  </div>
  ${aiBox('stats', `${statsMonth} 성과 분석`, '어떤 글·서비스·검색어가 조회수와 문의로 이어졌는지 보고, 다음 달 글 계획을 받아요. 숫자는 위 표에 적은 것만 써요.', `stats.${statsMonth}._analysis`, { rows: 8 })}`;
}
function statsTotals() {
  const M = S.stats[statsMonth] || {}; let v = 0, c = 0, n = 0;
  for (const k in M) { if (k === '_analysis') continue; v += +M[k].views || 0; c += +M[k].calls || 0; if (M[k].views) n++; }
  const el = $('#statsTotal'); if (el) el.innerHTML = `<div class="kpi"><div>조회수 합계<b>${v.toLocaleString()}</b></div><div>문의 합계<b>${c}</b></div><div>기록한 글<b>${n}</b></div><div>문의 1건당 조회<b>${c ? Math.round(v / c).toLocaleString() : '-'}</b></div></div>`;
}

/* 규칙·백업 */
function vRules() {
  const G = S.settings.goals;
  return `<h2>규칙·설정·백업</h2>
  <div class="card">
    <h3>네이버 규칙 — 이 프로그램이 지키는 방식</h3>
    <div class="res ok">✅ <b>글은 사람이 직접 붙여넣고 직접 발행</b>해요. 이 프로그램은 네이버에 로그인하거나 글쓰기 화면에 자동으로 입력하지 않아요.</div>
    <div class="res warn">⚠️ 네이버 게시물 운영정책은 <b>사전 허락 없이 매크로·봇 같은 자동화 수단으로 게재한 게시물</b>과 자동화 수단을 이용한 서비스 이용을 제한해요. 브라우저 AI(이고라이트 등)가 편집기에 입력·임시저장하는 방식도 "임시저장이라 괜찮다"는 공식 확인이 없어서 쓰지 않아요. <a href="https://policy.naver.com/policy/service_group.html" target="_blank" rel="noopener">운영정책 보기 ↗</a></div>
    <div class="res ok">✅ 네이버 검색은 <b>AI 사용 여부와 상관없이 도움이 되는 좋은 문서</b>를 중요하게 보고, AI를 썼다면 그 사실을 밝히기를 권해요(2024-02-28 공지). 남의 글 복사·짜깁기, 같은·비슷한 글 대량 생산, 키워드 반복은 어뷰징으로 봐요. <a href="https://blog.naver.com/naver_search/223367781299" target="_blank" rel="noopener">공지 보기 ↗</a></div>
    <div class="res">네이버 고객센터의 'AI 활용 표시'는 AI로 만든 <b>이미지·동영상·오디오</b>에 붙이는 표시예요. 이 프로그램은 AI 그림을 쓰지 않고 직접 찍은 사진만 써요.</div>
  </div>
  <div class="card">
    <h3>공통 금지 표현 (한 줄에 하나)</h3>
    <div class="muted">검수 단계에서 글에 들어 있으면 노란색으로 알려 줘요.</div>
    ${fld('', 'settings.banned', { type: 'area', rows: 8 })}
    ${fld('AI 활용 문구를 글 끝에 붙이기 (네이버 권장, 선택)', 'settings.aiNote', { type: 'check' })}
    ${fld('붙일 문구', 'settings.aiNoteText')}
  </div>
  <div class="card">
    <h3>주간 발행 목표</h3>
    <div class="grid">${fld('벽걸이 TV 설치', 'settings.goals.tv', { type: 'number' })}${fld('방충망', 'settings.goals.screen', { type: 'number' })}${fld('타일 복원', 'settings.goals.tile', { type: 'number' })}${fld('정보성 글', 'settings.goals.info', { type: 'number' })}</div>
    <div class="muted">합계 ${(+G.tv || 0) + (+G.screen || 0) + (+G.tile || 0) + (+G.info || 0)}편/주. 실제 작업 사례가 있을 때만 쓰세요.</div>
  </div>
  <div class="card">
    <h3>백업·옮기기</h3>
    <div class="muted">자료는 <b>이 컴퓨터의 이 브라우저 안</b>에만 저장돼요. 다른 PC(사무실↔집)로 옮기거나 브라우저 기록을 지우기 전에 꼭 백업하세요.</div>
    <div class="row"><button class="b pri" data-a="backup">백업 파일 저장 (사진 포함)</button>
    <label class="btn">백업 파일 불러오기<input type="file" id="restoreFile" accept=".json" hidden></label>
    <button class="b bad" data-a="resetAll">전부 지우기</button></div>
    <div class="muted">자료는 PC와 폰에 따로 저장돼요. PC에서 쓴 글을 폰에서 보려면 백업 파일을 폰으로 보내서 [백업 파일 불러오기]를 누르세요.</div>
    <div class="muted">버전 ${APP_VERSION}</div>
    ${window.updButton ? updButton(APP_VERSION) : ''}
  </div>`;
}

/* ───────── 새 글 / 글 편집 ───────── */
function newPost() {
  const b = bizOf(curBiz);
  const p = { id: uid(), bizId: b.id, kind: '시공후기', service: services(b)[0] || '', status: '작성중',
    created: new Date().toISOString(), updated: new Date().toISOString(),
    site: { date: today() }, research: '', plan: '', planOk: false, raw: '', title: '', body: '', tags: '', needs: '', review: '',
    human: {}, naver: {}, okNums: [], naverUrl: '', publishedAt: '', photoCount: 0 };
  S.posts.push(p); saveNow();
  openPost(p.id, 1);
}
async function openPost(id, step) {
  curPost = S.posts.find(p => p.id === id); if (!curPost) return;
  curBiz = curPost.bizId;
  try { curPhotos = await DB.byPost(id); } catch (e) { curPhotos = []; toast('사진을 불러오지 못했어요.', true); }
  postStep = step || curPost.step || 1; view = 'post'; render(); scrollTo(0, 0);
}
const pIdx = () => S.posts.indexOf(curPost);
function stepDone(p, n) {
  const s = p.site || {};
  return [null,
    !!(s.region && s.keyword && (s.work || s.detail)),
    curPhotos.length > 0 || p.kind === '정보',
    !!(p.research || '').trim(),
    !!p.planOk,
    !!(p.body || '').trim(),
    p.status !== '작성중',
    p.status === '발행완료'][n];
}
function vPost() {
  const p = curPost; if (!p) return '<div class="card">글을 찾지 못했어요.</div>';
  const N = ['', '① 현장 정보', '② 사진', '③ 자료 조사', '④ 기획', '⑤ 본문', '⑥ 검수', '⑦ 네이버에 올리기'];
  const who = ['', 'me', 'me', 'ai', 'ai', 'ai', 'me', 'me'];
  const steps = N.slice(1).map((t, i) => `<button data-a="step" data-x="${i + 1}" class="${postStep === i + 1 ? 'on' : ''} ${stepDone(p, i + 1) ? 'done' : ''}">${t} ${who[i + 1] === 'ai' ? '🤖' : '✍️'}</button>`).join('');
  const F = { 1: sSite, 2: sPhotos, 3: sResearch, 4: sPlan, 5: sDraft, 6: sCheck, 7: sNaver }[postStep];
  const nav = `<div class="row" style="justify-content:space-between;margin-top:14px">
    <button class="b" data-a="step" data-x="${postStep - 1}" ${postStep === 1 ? 'disabled' : ''}>← 이전</button>
    <button class="b pri" data-a="step" data-x="${postStep + 1}" ${postStep === 7 ? 'disabled' : ''}>다음 →</button></div>`;
  return `<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(p.title || '새 글')}</h2>${statusTag(p.status)}</div>
  <div class="steps">${steps}</div>${F(p)}${nav}`;
}
function sSite(p) {
  const i = pIdx(); const b = bizOf(p.bizId); const P = `posts.${i}`;
  return `<div class="me-box"><div class="who me">✍️ 내가 할 일 — 실제 작업 사실만 적기</div>
  <div class="muted">클로드가 현장 상황을 <b>상상해서 채우지 못하게</b>, 실제로 한 것만 적으세요. 빈칸은 글에 안 들어가요. 여기 적은 숫자(인치·시간·개수)는 글에 써도 되는 숫자가 돼요.</div></div>
  <div class="card">
    <div class="grid">
      ${fld('업체', `${P}.bizId`, { type: 'select', options: S.biz.map(x => [x.id, x.name]), rr: 1 })}
      ${fld('글 종류', `${P}.kind`, { type: 'select', options: [['시공후기', '시공 후기 (지역·현장)'], ['정보', '정보성 글 (원인·기준·비교)']], rr: 1 })}
      ${fld('서비스', `${P}.service`, { type: 'select', options: services(b) })}
      ${fld('메인 키워드', `${P}.site.keyword`, { req: 1, ph: '예: 수성구 벽걸이 TV 설치' })}
    </div>
    <div class="grid">
      ${fld('작업 날짜', `${P}.site.date`, { type: 'date' })}
      ${fld('지역 (구·동)', `${P}.site.region`, { req: 1, ph: '예: 대구 수성구 범어동' })}
      ${fld('아파트·건물 이름', `${P}.site.apt`, { ph: '실제 이름' })}
      ${fld('작업 종류', `${P}.site.work`, { req: 1, ph: '예: 벽걸이 설치 + 선정리' })}
      ${fld('크기·규격', `${P}.site.size`, { ph: '예: 65인치 / 창 3개' })}
      ${fld('벽면·설치 환경', `${P}.site.wall`, { ph: '예: 타일 벽, 석고보드' })}
      ${fld('작업 시간 (실제)', `${P}.site.duration`, { ph: '예: 1시간 30분' })}
    </div>
    ${fld('한 작업 (순서대로)', `${P}.site.detail`, { type: 'area', rows: 4, ph: '예: 벽 안 전선 위치 확인 → 브라켓 수평 맞춰 고정 → TV 걸기 → 선 몰딩 정리' })}
    ${fld('특이사항 (실제 있었던 일)', `${P}.site.note`, { type: 'area', rows: 3, ph: '예: 타일이 두꺼워 앵커를 바꿈' })}
    ${fld('고객이 한 말·고민 (실제)', `${P}.site.customer`, { type: 'area', rows: 2, ph: '예: 아이가 있어서 선이 안 보였으면 좋겠다고 함' })}
  </div>`;
}
function sPhotos(p) {
  return `<div class="me-box"><div class="who me">✍️ 내가 할 일 — 직접 찍은 현장 사진 넣기</div>
  <div class="muted">찍은 시간 순서로 자동 정렬돼요. 단계(작업 전·중·후)와 한 줄 설명을 고르세요. 사진은 이 컴퓨터 안에만 저장되고, 긴 변 1600px로 줄여서 보관해요. 인터넷 사진·AI 그림은 넣지 마세요.</div>
  <div class="row"><label class="btn b pri">사진 고르기 (여러 장)<input type="file" id="photoInput" accept="image/*" multiple hidden></label>
  ${curPhotos.length ? `<button class="b" data-a="dlPhotos">사진 전부 저장 (이름 순서대로)</button>` : ''}
  <span class="muted">${curPhotos.length}장</span></div></div>
  ${p.kind === '정보' ? '<div class="note">정보성 글은 실물 사진·비교 사진 5~8장이면 좋아요. 없으면 비워도 돼요.</div>' : '<div class="note">시공 후기는 작업 전 → 작업 중 → 완료 순서로, 사진이 많을수록 좋아요(상위 글은 보통 12장 이상).</div>'}
  <div class="photos" id="photoGrid"></div>`;
}
function photoName(ph, i) {
  const s = curPost.site || {};
  return `${pad(i + 1)}_${(s.date || today()).replace(/-/g, '')}_${(s.region || '지역').replace(/\s+/g, '')}_${(curPost.service || '').replace(/\s+/g, '')}_${ph.stage.replace(/\s/g, '')}.jpg`;
}
function drawPhotos() {
  const g = $('#photoGrid'); if (!g) return;
  g.innerHTML = curPhotos.map((ph, i) => `<div class="ph">
    <img src="${ph.data}" alt="${esc(ph.caption || ph.stage)}">
    <div class="in"><div class="row" style="margin:0;justify-content:space-between"><span class="num">사진${i + 1}</span>
      <span><button class="b sm" data-a="phMove" data-x="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="b sm" data-a="phMove" data-x="${i}" data-d="1" ${i === curPhotos.length - 1 ? 'disabled' : ''}>↓</button><button class="b sm bad" data-a="phDel" data-x="${i}">✕</button></span></div>
      <select data-ph="${i}" data-f="stage">${STAGES.map(s => `<option ${s === ph.stage ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <input type="text" data-ph="${i}" data-f="caption" value="${esc(ph.caption)}" placeholder="한 줄 설명 (예: 기존 선이 늘어진 모습)">
      <small class="muted">${esc(photoName(ph, i))}</small></div></div>`).join('');
}
async function addPhotos(files) {
  const arr = [...files].filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)).sort((a, b) => a.lastModified - b.lastModified);
  if (!arr.length) return;
  toast(`사진 ${arr.length}장 줄이는 중…`);
  const base = curPhotos.length; let fail = 0;
  for (let k = 0; k < arr.length; k++) {
    try {
      const data = await resizeImg(arr[k], 1600, 0.86);
      const pos = (base + k) / Math.max(1, base + arr.length - 1);
      const ph = { id: uid(), postId: curPost.id, order: base + k, stage: pos < 0.25 ? '작업 전' : pos > 0.75 ? '작업 후' : '작업 중', caption: '', data, name: arr[k].name, taken: arr[k].lastModified };
      await DB.put(ph); curPhotos.push(ph);
    } catch (e) { fail++; }
  }
  curPost.photoCount = curPhotos.length; touchPost(); save();
  render();
  if (fail) toast(`${fail}장은 못 읽었어요. 아이폰 HEIC 사진이면 JPG로 바꿔서 넣어 주세요.`, true); else toast(`사진 ${arr.length}장 넣었어요.`);
}
async function resizeImg(file, max, q) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight; const s = Math.min(1, max / Math.max(w, h));
    w = Math.round(w * s); h = Math.round(h * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(url); }
}
async function savePhotoOrder() {
  curPhotos.forEach((ph, i) => (ph.order = i));
  for (const ph of curPhotos) await DB.put(ph);
  curPost.photoCount = curPhotos.length; touchPost(); save();
}
function sResearch(p) {
  return aiBox('research', '자료 조사', '관련 검색 키워드, 고객이 자주 묻는 질문, 주의사항, 다른 글과 차별화할 정보를 조사해요. 본문은 아직 쓰지 않아요. 숫자가 나오면 출처를 확인해 <b>숫자 창고</b>에 직접 넣으세요.', `posts.${pIdx()}.research`, { rows: 12,
    disabled: stepDone(p, 1) ? '' : '먼저 ① 현장 정보의 지역·메인 키워드·작업 종류를 적어 주세요.' });
}
function sPlan(p) {
  const i = pIdx();
  return aiBox('plan', '포스팅 기획', '메인·연관 키워드, 제목 5개, 도입부 방향, 소제목 목차, 사진 배치 순서, 핵심 정보 3개를 만들어요. 본문은 아직 쓰지 않아요.', `posts.${i}.plan`, { rows: 14,
    disabled: (p.research || '').trim() ? '' : '③ 자료 조사 답을 먼저 붙여넣어 주세요. (건너뛰려면 자료 조사 칸에 "생략"이라고 적으세요)' }) +
  `<div class="me-box"><div class="who me">✍️ 내가 할 일 — 기획 확인하고 승인</div>
    <div class="muted">제목·목차·사진 순서가 실제 현장과 맞는지 보세요. 고칠 곳이 있으면 위 칸에서 직접 고친 뒤 승인하세요.</div>
    ${fld('<b>기획을 확인했고, 이대로 본문을 쓰게 합니다</b>', `posts.${i}.planOk`, { type: 'check', rr: 1 })}</div>`;
}
function sDraft(p) {
  const i = pIdx();
  const g = (S.guide[p.bizId] || '').trim();
  const warn = !g ? '<div class="note">아직 이 업체의 220줄 안내서가 없어요. 내 원문만으로 말투를 맞추게 돼요. <button class="b sm" data-a="go" data-x="orig">안내서 만들러 가기</button></div>' : '';
  return warn + aiBox('draft', '본문 초안 쓰기', '안내서 + 내 원문 3편(말투만) + 글쓰기 스킬 + 현장 정보 + 사진 목록 + 숫자 창고 + 승인한 기획을 한 번에 넣어요. 사진 자리는 [사진1]처럼 표시돼요.', `posts.${i}.raw`, { rows: 12,
    disabled: p.planOk ? '' : '④ 기획을 승인해야 본문을 쓸 수 있어요.',
    after: `<div class="row"><button class="b pri" data-a="splitDraft">⚙️ 제목·본문·태그 나누기</button><span class="muted">붙여넣은 뒤 누르면 아래 칸에 나눠 들어가요.</span></div>` }) +
  `<div class="card">${fld('제목', `posts.${i}.title`)}
   ${fld('본문 (## 는 소제목, [사진1]은 사진 자리)', `posts.${i}.body`, { type: 'area', cls: 'big', count: 1 })}
   ${fld('태그', `posts.${i}.tags`)}
   ${fld('클로드가 적은 "확인 필요"', `posts.${i}.needs`, { type: 'area', rows: 3 })}</div>`;
}

/* ───────── ⚙️ 프로그램 검사 ───────── */
const normNum = n => n.replace(/,/g, '').replace(/^0+(?=\d)/, '');
function allowedNums(p) {
  const set = new Set();
  const add = t => (String(t || '').match(/\d+(?:[.,]\d+)*/g) || []).forEach(n => { set.add(normNum(n)); n.split(/[.,]/).forEach(x => set.add(normNum(x))); });
  Object.values(p.site || {}).forEach(add);
  add(p.service);
  S.facts.forEach(f => { add(f.value); add(f.label); add(f.date); });
  add(bizOf(p.bizId).phone);
  (p.okNums || []).forEach(n => set.add(n));
  return set;
}
function shingles(t, n = 5) { const s = String(t || '').replace(/\s+/g, '').replace(/\[사진\d+\]/g, ''); const set = new Set(); for (let i = 0; i + n <= s.length; i++) set.add(s.slice(i, i + n)); return set; }
function jaccard(a, b) { if (!a.size || !b.size) return 0; let x = 0; for (const v of a) if (b.has(v)) x++; return x / (a.size + b.size - x); }
const normTxt = t => String(t || '').replace(/[\s.,!?~·"'“”‘’()\[\]<>\-–—:;]/g, '');
function runChecks(p) {
  const body = p.body || '', title = p.title || '', b = bizOf(p.bizId);
  const R = { block: [], warn: [], ok: [], nums: [] };
  if (!body.trim()) { R.block.push('본문이 비어 있어요. ⑤ 본문 단계에서 붙여넣고 나누기를 누르세요.'); return R; }
  if (!title.trim()) R.block.push('제목이 비어 있어요.');
  // 1) 숫자
  const allow = allowedNums(p);
  let scan = body.replace(/\[사진\s*\d+\]/g, ' ').replace(/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/g, ' ').replace(/^\s*\d+[.)]\s/gm, ' ').replace(/^#+\s*\d+[.)]?\s/gm, ' ');
  const seen = new Set(); let m; const re = /\d+(?:[.,]\d+)*/g;
  while ((m = re.exec(scan))) {
    const n = normNum(m[0]); if (allow.has(n) || seen.has(n)) continue;
    seen.add(n); R.nums.push({ n, ctx: scan.slice(Math.max(0, m.index - 14), m.index + m[0].length + 10).replace(/\n/g, ' ') });
  }
  (title.match(/\d+(?:[.,]\d+)*/g) || []).forEach(x => { const n = normNum(x); if (!allow.has(n) && !seen.has(n)) { seen.add(n); R.nums.push({ n, ctx: '제목: ' + title }); } });
  if (R.nums.length) R.block.push(`출처가 확인 안 된 숫자 ${R.nums.length}개 — 아래에서 하나씩 확인하세요.`);
  else R.ok.push('숫자: 모두 현장 정보·숫자 창고에 있는 숫자예요.');
  // 2) 확인 필요
  const need = (body.match(/확인\s*필요/g) || []).length;
  if (need) R.block.push(`본문에 "확인 필요"가 ${need}곳 남아 있어요. 사실을 확인해 고치거나 그 문장을 지우세요.`);
  // 3) 복사 검사 (내 원문·인기 글 본문과 같은 문장)
  const src = normTxt([...(S.originals[p.bizId] || []).map(o => o.text), ...S.skills.flatMap(s => (s.refs || []).map(r => r.text))].join('\n'));
  if (src.length >= 20) {
    const copied = [];
    body.split(/[.!?。\n]+/).forEach(sen => {
      const t = normTxt(sen); if (t.length < 20) return;
      for (let k = 0; k + 20 <= t.length; k += 5) if (src.includes(t.slice(k, k + 20))) { copied.push(sen.trim()); break; }
    });
    if (copied.length) R.block.push(`내 원문·인기 글과 거의 같은 문장 ${copied.length}개 — 새로 쓰세요:<br>${copied.slice(0, 5).map(c => `<code>${esc(c.slice(0, 60))}</code>`).join('<br>')}`);
    else R.ok.push('복사: 원문·인기 글과 같은 문장이 없어요.');
  }
  // 4) 키워드
  const kw = (p.site?.keyword || '').trim();
  if (kw) {
    const cnt = body.split(kw).length - 1;
    const first3 = body.split('\n').filter(x => x.trim()).slice(0, 3).join(' ');
    const tcnt = title.split(kw).length - 1;
    if (!title.startsWith(kw) && !title.slice(0, kw.length + 6).includes(kw)) R.warn.push(`제목 앞쪽에 메인 키워드 "${esc(kw)}"가 없어요.`);
    if (tcnt > 1) R.warn.push('제목에 같은 키워드가 두 번 이상 있어요.');
    if (!first3.includes(kw)) R.warn.push('첫 3줄 안에 메인 키워드가 없어요.');
    if (cnt > 5) R.warn.push(`본문에 메인 키워드가 ${cnt}번 — 5번 이하로 줄이세요 (도배 위험).`);
    else if (cnt < 2) R.warn.push(`본문에 메인 키워드가 ${cnt}번 — 2~5번이 좋아요.`);
    else R.ok.push(`키워드: 본문 ${cnt}번 (2~5번 적당).`);
  } else R.warn.push('메인 키워드가 비어 있어요 (① 현장 정보).');
  // 5) 금지 표현
  const bad = bannedList(b).filter(w => body.includes(w) || title.includes(w));
  if (bad.length) R.warn.push(`금지·AI 말투 표현: ${bad.map(w => `<code>${esc(w)}</code>`).join(' ')}`);
  else R.ok.push('금지 표현: 없음.');
  // 6) 사진 자리
  const used = [...body.matchAll(/\[사진\s*(\d+)\]/g)].map(x => +x[1]);
  const missing = curPhotos.map((_, k) => k + 1).filter(k => !used.includes(k));
  const extra = used.filter(k => k > curPhotos.length);
  if (extra.length) R.block.push(`없는 사진 번호를 썼어요: ${[...new Set(extra)].map(k => '[사진' + k + ']').join(' ')}`);
  if (missing.length) R.warn.push(`본문에 안 들어간 사진: ${missing.map(k => '사진' + k).join(', ')}`);
  if (curPhotos.length && !missing.length && !extra.length) R.ok.push(`사진: ${curPhotos.length}장 모두 자리가 있어요.`);
  // 7) 다른 글과 비슷한지
  const me = shingles(body);
  let top = { v: 0, t: '' };
  S.posts.filter(x => x.id !== p.id && (x.body || '').trim()).forEach(x => { const v = jaccard(me, shingles(x.body)); if (v > top.v) top = { v, t: x.title || '(제목 없음)' }; });
  if (top.v >= 0.35) R.block.push(`예전 글 "${esc(top.t)}"과 ${Math.round(top.v * 100)}% 비슷해요. 같은 틀에 지역만 바꾼 글로 보일 수 있어요.`);
  else if (top.v >= 0.2) R.warn.push(`예전 글 "${esc(top.t)}"과 ${Math.round(top.v * 100)}% 비슷해요. 표현을 더 바꿔 주세요.`);
  else R.ok.push(`비슷한 글: 가장 비슷한 글도 ${Math.round(top.v * 100)}% (괜찮음).`);
  // 8) 지역·길이·이모지·전화
  const reg = (p.site?.region || '').split(/\s+/).filter(x => x && x !== '대구');
  if (reg.length && !reg.some(r => body.includes(r))) R.warn.push('본문에 실제 지역 이름이 없어요.');
  const len = charsNoSpace(body.replace(/\[사진\s*\d+\]/g, '').replace(/^#+/gm, ''));
  const [lo, hi] = p.kind === '정보' ? [1500, 2500] : [600, 1700];
  if (len < lo) R.warn.push(`본문 ${len.toLocaleString()}자 — ${p.kind === '정보' ? '정보성 글' : '시공 후기'}는 ${lo.toLocaleString()}~${hi.toLocaleString()}자가 좋아요.`);
  else if (len > hi + 500) R.warn.push(`본문 ${len.toLocaleString()}자 — 조금 길어요.`);
  else R.ok.push(`길이: ${len.toLocaleString()}자.`);
  const emo = (body.match(/\p{Extended_Pictographic}/gu) || []).length;
  if (emo > 5) R.warn.push(`이모지 ${emo}개 — 줄이세요.`);
  const phoneIn = body.replace(/\D/g, '').includes((b.phone || '').replace(/\D/g, '') || 'x');
  if (p.kind === '정보' && phoneIn) R.warn.push('정보성 글에는 전화번호·홍보 문구를 넣지 않는 게 좋아요.');
  if (p.kind === '시공후기' && b.phone && !phoneIn) R.warn.push('시공 후기 끝에 문의 전화가 없어요.');
  if (/^\s*\|.*\|\s*$/m.test(body) && p.kind !== '정보') R.ok.push('표가 있어요 (네이버에서 표로 다시 만들어야 할 수 있어요).');
  if (p.kind === '정보' && !/^\s*\|.*\|\s*$/m.test(body)) R.warn.push('정보성 글은 판단 기준 표가 1개 이상 있으면 좋아요.');
  return R;
}
function sCheck(p) {
  const i = pIdx(); const R = runChecks(p);
  const humanAll = HUMAN_CHECKS.every(([k]) => p.human?.[k]);
  const pass = !R.block.length && humanAll;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">⚙️ 프로그램 검사</h3><button class="b sm" data-a="recheck">다시 검사</button></div>
    ${R.block.map(x => `<div class="res bad">⛔ ${x}</div>`).join('')}
    ${R.nums.length ? `<div class="card" style="background:var(--bg);margin:8px 0"><b>확인할 숫자</b><div class="muted">현장 정보·숫자 창고에 없는 숫자예요. 실제로 맞는 숫자면 [맞음]을 누르고, 아니면 본문에서 고치세요. 공식 자료 숫자는 숫자 창고에 출처와 함께 넣으세요.</div>
      ${R.nums.map(x => `<div class="row" style="margin:4px 0"><code>${esc(x.n)}</code><span class="muted" style="flex:1">…${esc(x.ctx)}…</span><button class="b sm" data-a="okNum" data-x="${esc(x.n)}">현장에서 확인한 숫자라 맞음</button></div>`).join('')}</div>` : ''}
    ${R.warn.map(x => `<div class="res warn">⚠️ ${x}</div>`).join('')}
    ${R.ok.map(x => `<div class="res ok">✅ ${x}</div>`).join('')}
    <div class="muted">한글로 쓴 숫자("두 시간", "세 군데")는 프로그램이 못 찾아요. 사람이 꼭 보세요.</div>
  </div>
  <details class="card"><summary><b>본문 바로 고치기</b> (고친 뒤 [다시 검사])</summary>
    ${fld('제목', `posts.${i}.title`)}${fld('본문', `posts.${i}.body`, { type: 'area', cls: 'big', count: 1 })}</details>
  ${aiBox('review', 'AI 검수 (선택)', '실제 작업과 다른 내용, 확인 안 된 숫자, 키워드 반복, AI 문체, 고객 도움 여부, 사진과 설명이 맞는지를 표로 받아요. 고칠 곳은 위 본문에서 직접 고치세요.', `posts.${i}.review`, { rows: 8 })}
  <div class="me-box"><div class="who me">✍️ 내가 할 일 — 마지막 사람 검수 (${HUMAN_CHECKS.filter(([k]) => p.human?.[k]).length}/${HUMAN_CHECKS.length})</div>
    ${HUMAN_CHECKS.map(([k, t]) => fld(t, `posts.${i}.human.${k}`, { type: 'check', rr: 1 })).join('')}
    <div class="row"><button class="b pri" data-a="markChecked" ${pass ? '' : 'disabled'}>검수 완료로 표시</button>
    ${p.status !== '작성중' ? '<span class="tag ok">검수 완료됨</span>' : pass ? '' : `<span class="muted">${R.block.length ? `⛔ ${R.block.length}개를 먼저 해결하세요. ` : ''}${humanAll ? '' : '체크를 모두 하세요.'}</span>`}</div>
  </div>`;
}

/* ───────── ⑦ 네이버에 올리기 (사람이 직접) ───────── */
function bodyWithNote(p) { return (p.body || '').trim() + (S.settings.aiNote && S.settings.aiNoteText ? '\n\n' + S.settings.aiNoteText : ''); }
function inlineMd(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
function toNaverHtml(p) {
  const L = bodyWithNote(p).split('\n'); const out = []; let tbl = [];
  const flush = () => {
    if (!tbl.length) return;
    const rows = tbl.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    out.push('<table border="1" cellpadding="6" style="border-collapse:collapse">' + rows.map((r, k) => '<tr>' + r.map(c => k === 0 ? `<th>${inlineMd(c)}</th>` : `<td>${inlineMd(c)}</td>`).join('') + '</tr>').join('') + '</table>');
    tbl = [];
  };
  for (const l of L) {
    if (/^\s*\|.*\|\s*$/.test(l)) { tbl.push(l); continue; } flush();
    const ph = l.match(/^\s*\[사진\s*(\d+)\]\s*$/);
    if (ph) { const k = +ph[1]; const x = curPhotos[k - 1]; out.push(`<p class="phmark" style="color:#e8590c;font-weight:bold">▶ 사진${k} 넣는 자리${x ? ` — ${esc(x.stage)}${x.caption ? ': ' + esc(x.caption) : ''}` : ''} (사진 넣고 이 줄은 지우기)</p>`); continue; }
    const h = l.match(/^\s*#{1,4}\s*(.+)$/);
    if (h) { out.push(`<blockquote><p><b>${inlineMd(h[1])}</b></p></blockquote>`); continue; }
    out.push(l.trim() ? `<p>${inlineMd(l)}</p>` : '<p><br></p>');
  }
  flush();
  return out.join('');
}
function toPlain(p) { return bodyWithNote(p).replace(/^\s*#{1,4}\s*/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[사진\s*(\d+)\]/g, '▶ 사진$1 넣는 자리'); }
function sNaver(p) {
  const i = pIdx(); const b = bizOf(p.bizId);
  if (p.status === '작성중') return `<div class="note bad">⑥ 검수를 통과해야 올릴 수 있어요. <button class="b sm" data-a="step" data-x="6">검수로 가기</button></div>`;
  const todayN = S.posts.filter(x => x.status === '발행완료' && x.publishedAt === today() && x.id !== p.id).length;
  const writeUrl = b.blogId ? `https://blog.naver.com/${encodeURIComponent(b.blogId)}?Redirect=Write` : 'https://blog.naver.com/GoBlogWrite.naver';
  return `${todayN >= 2 ? `<div class="note bad">오늘 이미 ${todayN}편을 발행했어요. 하루 1~2편을 넘기지 않는 게 안전해요.</div>` : ''}
  <div class="me-box"><div class="who me">✍️ 내가 할 일 — 네이버에 직접 올리기</div>
    <ol style="margin:6px 0 0 18px;padding:0">
      <li>[네이버 글쓰기 열기]를 누르고 <b>직접 로그인</b>하세요.</li>
      <li>[제목 복사] → 제목 칸에 붙여넣기.</li>
      <li>[본문 복사] → 본문 칸에 붙여넣기. 소제목은 인용구로, 사진 자리는 주황색 줄로 들어가요.</li>
      <li>주황색 줄마다 그 번호 사진을 넣고, 주황색 줄은 지우세요. (아래 [사진 전부 저장]으로 번호 순서 파일을 받을 수 있어요)</li>
      <li>[태그 복사] → 태그 칸에 붙여넣기.</li>
      <li><b>임시저장</b> → 모바일 미리보기 → 이상 없으면 <b>직접 발행</b>.</li>
    </ol></div>
  <div class="card">
    <div class="row">
      <a class="btn b pri" href="${writeUrl}" target="_blank" rel="noopener">네이버 글쓰기 열기 ↗</a>
      <button class="b" data-a="cpTitle">제목 복사</button>
      <button class="b" data-a="cpBody">본문 복사 (서식 포함)</button>
      <button class="b sm" data-a="cpPlain">본문 복사 (글자만)</button>
      <button class="b" data-a="cpTags">태그 복사</button>
      ${curPhotos.length ? '<button class="b" data-a="dlPhotos">사진 전부 저장</button>' : ''}
    </div>
    ${S.settings.aiNote ? '<div class="muted">글 끝에 AI 활용 문구가 붙어요 (규칙·백업에서 끄기).</div>' : ''}
    <h3 style="margin-top:12px">미리 보기</h3>
    <div class="preview"><h2 style="margin-top:0">${esc(p.title)}</h2>${toNaverHtml(p)}<p class="muted">${esc(p.tags)}</p></div>
  </div>
  ${curPhotos.length ? `<div class="card"><h3>사진 순서</h3><div class="photos">${curPhotos.map((ph, k) => `<div class="ph"><img src="${ph.data}" alt=""><div class="in"><b>사진${k + 1}</b><span class="muted">${esc(ph.stage)} ${esc(ph.caption)}</span><button class="b sm" data-a="dlPhoto" data-x="${k}">이 사진 저장</button></div></div>`).join('')}</div></div>` : ''}
  <div class="me-box"><div class="who me">✍️ 발행 확인</div>
    ${NAVER_CHECKS.map(([k, t]) => fld(t, `posts.${i}.naver.${k}`, { type: 'check' })).join('')}
    <div class="grid2">${fld('발행한 글 주소', `posts.${i}.naverUrl`, { type: 'url', ph: 'https://blog.naver.com/...' })}${fld('발행일', `posts.${i}.publishedAt`, { type: 'date' })}</div>
    <div class="row"><button class="b pri" data-a="markPublished">발행 완료로 기록</button>${p.status === '발행완료' ? '<span class="tag ok">발행 완료</span>' : ''}</div>
  </div>`;
}

/* ───────── 🤖 클로드 요청문 ───────── */
function bizBlock(b) {
  return `[사업체 정보]\n- 이름: ${b.name}\n- 지역: ${b.area || '-'}\n- 전화: ${b.phone || '-'}\n- 주요 서비스: ${services(b).join(', ')}\n- 주요 고객층: ${b.customers || '(안 적음)'}\n- 소개(확인된 사실만): ${b.intro || '(안 적음 — 경력·A/S 기간·시공 건수는 쓰지 말 것)'}`;
}
const mineOrig = id => (S.originals[id] || []).filter(o => o.mine && (o.text || '').trim());
function origBlock(id) {
  const a = mineOrig(id);
  return a.length ? a.map((o, k) => `[내가 직접 쓴 글 ${k + 1}] ${o.title || ''}\n${o.text.trim()}`).join('\n\n') : '[내가 직접 쓴 글]\n(아직 없음)';
}
function guideBlock(id) { const g = (S.guide[id] || '').trim(); return '[나만의 글쓰기 안내서]\n' + (g || '(아직 없음 — 아래 내 원문의 말투를 직접 따라 쓸 것)'); }
function skillBlock(id, service) {
  const a = S.skills.filter(s => s.bizId === id && (s.result || '').trim());
  const pick = a.filter(s => s.service === service); const use = pick.length ? pick : a;
  return use.length ? use.map(s => `[글쓰기 스킬: ${s.service} / ${s.keyword || ''}]\n${s.result.trim()}`).join('\n\n') : '[글쓰기 스킬]\n(아직 없음)';
}
function factsBlock() {
  const f = S.facts.filter(x => x.value);
  return f.length ? '[숫자 창고 — 이 목록과 현장 정보에 있는 숫자만 쓸 수 있음]\n' + f.map(x => `- ${x.label}: ${x.value}${x.unit || ''} (출처: ${x.source || x.kind}, 기준일: ${x.date || '-'})`).join('\n')
    : '[숫자 창고]\n(비어 있음 — 이 글에는 현장 정보에 적힌 숫자만 쓸 수 있음)';
}
function siteBlock(p) {
  const s = p.site || {};
  const L = [['작업 날짜', s.date], ['지역', s.region], ['아파트·건물', s.apt], ['서비스', p.service], ['작업 종류', s.work], ['크기·규격', s.size], ['벽면·설치 환경', s.wall], ['한 작업', s.detail], ['작업 시간(실제)', s.duration], ['특이사항', s.note], ['고객이 한 말(실제)', s.customer], ['메인 키워드', s.keyword], ['글 종류', p.kind === '정보' ? '정보성 글(원인·기준·비교)' : '시공 후기']];
  return '[현장 정보 — 실제 사실. 여기 없는 내용은 지어내지 말 것]\n' + L.filter(x => x[1] && String(x[1]).trim()).map(x => `- ${x[0]}: ${String(x[1]).trim()}`).join('\n');
}
function photoBlock() {
  return curPhotos.length ? '[사진 목록 — 내가 직접 찍은 현장 사진]\n' + curPhotos.map((x, k) => `- 사진${k + 1}: ${x.stage}${x.caption ? ' — ' + x.caption : ''}`).join('\n') : '[사진 목록]\n(사진 없음 — 사진 자리를 만들지 말 것)';
}
function rulesBlock(b, p) {
  return `[공통 규칙]
- 실제로 하지 않은 작업·경험을 지어내지 않는다. 현장 정보에 없는 내용은 쓰지 않는다.
- 다른 블로그의 문장·사진·후기를 가져오지 않는다. 구조와 정보 전달 방식만 참고한다.
- 내 원문은 말투만 참고하고, 문장을 그대로 옮기지 않는다.
- 같은 틀에 지역명만 바꾼 글처럼 쓰지 않는다. 이 현장에서만 나오는 내용을 중심에 둔다.
- 메인 키워드는 제목 맨 앞쪽에 1번, 첫 3줄 안에 1번, 본문 전체 2~5번. 억지로 반복하지 않는다.
- 과장 광고 표현을 쓰지 않는다. 일반적인 AI 문체(딱딱한 문어체, 뻔한 마무리 인사)를 쓰지 않는다.
- 문단은 짧게, 한 줄에 한두 문장. 모바일에서 읽기 쉽게.
- 사진과 본문 내용이 맞아야 한다.
- 금지 표현: ${bannedList(b).join(', ')}
${p ? (p.kind === '정보' ? '- 정보성 글: 결론을 첫 1~2문장에, 판단 기준 표(마크다운 표) 1개 이상, 전화번호·홍보 문구는 넣지 않는다.' : `- 시공 후기: 현장 소개 → 기존 문제 → 작업 과정 → 쓴 자재·방법과 이유 → 완료 → 문의 안내(전화 ${b.phone}) 한 번.`) : ''}

${NUM_RULE}`;
}
const PROMPTS = {
  guide() {
    const b = bizOf(curBiz); const n = mineOrig(b.id).length;
    return `너는 내 네이버 블로그 글쓰기 코치다.
아래 [내가 직접 쓴 글] ${n}편은 내가 직접 쓴 실제 시공 후기다. AI가 쓴 글이 아니다.

할 일: 이 글들을 분석해서 앞으로 모든 블로그 글에 쓸 「나만의 글쓰기 안내서」를 약 220줄 마크다운으로 만들어 줘.

먼저 다음 10가지를 자세히 분석해서 안내서 안에 녹여라.
1. 전체적인 문체와 말투
2. 문장 길이와 표현 방식
3. 도입부 작성 방식
4. 본문 전개 방식
5. 작업 과정 설명 방식
6. 고객에게 정보를 전달하는 방법
7. 전문성을 표현하는 방식
8. 문단 길이와 줄바꿈 습관
9. 제목을 작성하는 방식
10. 마무리 및 문의 유도 방식

안내서 목차(이 15개 장을 이 순서로):
1 블로그 운영 목적 / 2 사업체 소개 / 3 주요 서비스 / 4 주요 고객층 / 5 글쓰기 말투 / 6 제목 작성 규칙 / 7 도입부 작성 규칙 / 8 본문 구성 규칙 / 9 사진 배치 규칙 / 10 검색 키워드 사용 규칙 / 11 지역명 활용 규칙 / 12 금지 표현 / 13 사실 확인 규칙 / 14 마무리 작성 규칙 / 15 발행 전 검수 규칙

조건:
- 일반적인 AI 문체로 바꾸지 말고, 내가 현장에서 설명하는 듯한 자연스러운 말투를 그대로 살려라.
- 과장된 광고 표현을 넣지 마라.
- 원문 문장을 그대로 옮기지 말고 특징만 뽑아라. 예시 문장이 필요하면 새로 만들어라.
- 원문과 사업체 정보에 없는 경력·숫자·서비스는 지어내지 마라. 모르는 칸은 '확인 필요'라고 적어라.
- 13장(사실 확인 규칙)에는 아래 [숫자 검증 규칙]을 그대로 넣어라.
- 답은 안내서 본문만 줘라. 앞뒤 인사말 없이.

${bizBlock(b)}

${NUM_RULE}

${origBlock(b.id)}`;
  },
  skill() {
    const b = bizOf(curBiz); const sk = S.skills.find(s => s.id === curSkill); if (!sk) return '';
    const refs = sk.refs.filter(r => (r.title || r.text || r.memo || '').trim());
    return `아래는 네이버 블로그에서 "${sk.keyword || sk.service}"로 찾은, 공감·댓글이 많은 후기 ${refs.length}편이다. 내 글이 아니라 다른 업체의 글이다.
이 글들의 공통점을 뽑아 「글쓰기 스킬」(내가 다음 글에서도 꺼내 쓰는 규칙)을 만들어 줘.

살펴볼 것: 제목에 쓴 검색어 / 첫 문단에서 제시하는 문제 / 사진 구성(시공 전후) / 작업 과정 설명 방식 / 고객에게 주는 정보 / 마무리에서 문의를 이끄는 방식 / 댓글에서 고객이 묻는 질문 / 공감이 나온 부분

조건:
- 구조와 정보 전달 방식만 뽑는다. 원문 문장·표현을 그대로 옮기지 않는다(인용 금지).
- 다른 업체의 작업 사례·고객 후기·사진을 내 경험처럼 쓰라는 규칙은 만들지 않는다.
- 공감·댓글이 많다고 검색 상위 글은 아니다. 주제 적합성·사진 구성·실제 작업 정보도 함께 판단한다.
- 숫자·가격 규칙은 만들지 않는다(숫자는 내 숫자 창고만 쓴다).
- 답은 아래 형식의 마크다운만, 60~100줄.

# 글쓰기 스킬: ${sk.service} (${sk.keyword || ''})
## 언제 쓰나
## 제목 규칙
## 첫 문단
## 사진 배치
## 본문 흐름
## 꼭 넣을 정보
## 마무리·문의
## 고객이 자주 묻는 질문 (글 안에 답을 넣을 것)
## 하지 말 것

[내 업체] ${b.name} — ${services(b).join(', ')}

${refs.map((r, k) => `[인기 글 ${k + 1}] ${r.title || ''}${r.url ? ' (' + r.url + ')' : ''}
공감 ${r.likes || '?'} · 댓글 ${r.comments || '?'}
${r.memo ? '내가 본 점: ' + r.memo + '\n' : ''}${(r.text || '').trim() ? '본문:\n' + r.text.trim() : ''}`).join('\n\n')}`;
  },
  research() {
    const p = curPost; const b = bizOf(p.bizId);
    return `아래 현장 작업으로 네이버 블로그 글을 준비한다. 지금은 자료 조사만 해 줘. 본문은 쓰지 마라.

조사할 것:
1. 관련 검색 키워드 — 메인 키워드 추천 1개 + 연관 키워드 5~10개 (검색량 숫자는 쓰지 마라)
2. 고객이 이 작업에서 자주 궁금해하는 질문 5~8개
3. 이 작업의 주의사항 (현장 정보와 맞는 것만)
4. 다른 블로그 글과 차별화할 수 있는 정보 — 이 현장 정보에서만 나오는 것 위주
5. 공식 자료가 필요한 숫자: 어떤 숫자인지, 어느 기관·제조사 자료를 봐야 하는지만 적어라. 웹에서 직접 확인했다면 숫자와 함께 출처 주소·기준일을 적고, 기억으로 쓴 숫자는 적지 마라.

조건: 현장 정보와 다른 작업 조건의 정보는 넣지 않는다. 짧게 번호 목록으로.

${bizBlock(b)}

${siteBlock(p)}

${photoBlock()}`;
  },
  plan() {
    const p = curPost; const b = bizOf(p.bizId);
    return `아래 자료로 네이버 블로그 글을 기획해 줘. 본문은 아직 쓰지 마라.

만들 것 (이 순서, 이 제목으로):
1. 메인 키워드 1개
2. 연관 키워드 3~6개
3. 제목 5개 — 메인 키워드를 맨 앞에, 25~40자, 키워드는 제목에 한 번만, 이 현장만의 구체 정보(아파트명·크기·소재 등) 포함
4. 도입부 방향 (2~3줄)
5. 본문 목차 — 소제목 4~7개 (질문형 소제목 1~2개 포함)
6. 사진 배치 순서 — "사진1 → 몇 번 소제목" 식으로, 사진 목록의 모든 사진을 순서대로
7. 고객에게 전달할 핵심 정보 3개

${rulesBlock(b, p)}

${skillBlock(b.id, p.service)}

${siteBlock(p)}

${photoBlock()}

[자료 조사 결과]
${(p.research || '').trim()}`;
  },
  draft() {
    const p = curPost; const b = bizOf(p.bizId);
    return `너는 아래 [나만의 글쓰기 안내서]와 [내가 직접 쓴 글]의 말투로 내 네이버 블로그 글을 대신 쓴다.
내가 현장에서 직접 설명하는 것처럼 써라. 일반적인 AI 블로그 말투는 쓰지 마라.

반드시 아래 형식 그대로 답하라 (형식 밖의 인사말·설명 금지):
제목: (승인한 기획의 제목 중 하나, 필요하면 다듬기)
본문:
(소제목 줄은 ## 로 시작. 사진 자리는 [사진1]처럼 한 줄에 하나만. 사진 목록의 모든 사진을 순서대로 한 번씩 사용. 강조는 **굵게**)
태그: #태그 6~10개 (본문과 관계있는 것만)
확인 필요: (사실 확인이 필요한 부분 목록, 없으면 '없음')

${rulesBlock(b, p)}

${guideBlock(b.id)}

${skillBlock(b.id, p.service)}

${bizBlock(b)}

${siteBlock(p)}

${photoBlock()}

${factsBlock()}

[승인한 기획]
${(p.plan || '').trim()}

[말투 참고용 — 내가 직접 쓴 글. 문장 복사 금지]
${origBlock(b.id)}`;
  },
  review() {
    const p = curPost; const b = bizOf(p.bizId);
    return `아래 블로그 글을 검수해 줘. 글을 다시 쓰지 말고, 문제만 표로 알려 줘.

검수 항목:
1. 현장 정보와 다른 내용(실제 작업과 다른 내용)이 있는가?
2. 현장 정보·숫자 창고에 없는 숫자가 있는가? (한글로 쓴 숫자 포함)
3. 키워드가 과도하게 반복되는가?
4. 일반적인 AI 문체가 강하게 나타나는 문장은?
5. 고객에게 실질적인 도움이 되는가? 빠진 정보는?
6. 사진 자리와 설명이 사진 목록과 맞는가?
7. 과장 광고 표현, 금지 표현이 있는가? (금지 표현: ${bannedList(b).join(', ')})

출력: | 항목 | 문제 문장 | 이유 | 고칠 방향 | 표 하나.
마지막 줄: 종합 판단 — 발행 가능 / 고친 뒤 발행 / 다시 쓰기 중 하나.

${siteBlock(p)}

${photoBlock()}

${factsBlock()}

[검수할 글]
제목: ${p.title}
${p.body}`;
  },
  stats() {
    const M = S.stats[statsMonth] || {};
    const rows = S.posts.filter(p => p.status === '발행완료').map(p => {
      const r = M[p.id] || {};
      return `| ${p.title} | ${bizOf(p.bizId).name} | ${p.service} | ${p.kind} | ${p.publishedAt || ''} | ${r.views || ''} | ${r.keywords || ''} | ${r.calls || ''} |`;
    });
    return `아래는 내 네이버 블로그 ${statsMonth} 성과 기록이다.
어떤 글·서비스·검색어가 조회수와 문의로 이어졌는지 분석하고, 다음 달에 쓸 글 6편(서비스·글 종류·메인 키워드)을 제안해 줘.
숫자는 아래 표에 있는 것만 쓰고 추측하지 마라. 빈칸은 기록이 없는 것이다. 짧게 정리해 줘.

| 제목 | 업체 | 서비스 | 종류 | 발행일 | 조회수 | 유입 검색어 | 문의 수 |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}`;
  }
};

/* ───────── 본문 나누기 ───────── */
function splitDraft(t) {
  const out = { title: '', body: '', tags: '', needs: '' };
  const tm = t.match(/^\s*\**\s*제목\s*\**\s*[:：]\s*(.+)$/m); if (tm) out.title = tm[1].replace(/\*+/g, '').trim();
  const tg = t.match(/^\s*\**\s*태그\s*\**\s*[:：]\s*(.+)$/m); if (tg) out.tags = tg[1].trim();
  const nd = t.match(/^\s*\**\s*확인\s*필요\s*\**\s*[:：]\s*([\s\S]*)$/m); if (nd) out.needs = nd[1].trim();
  let body = t;
  const bm = t.match(/^\s*\**\s*본문\s*\**\s*[:：]?\s*$/m);
  if (bm) body = t.slice(bm.index + bm[0].length);
  else if (tm) body = t.slice(tm.index + tm[0].length);
  const cut = body.search(/^\s*\**\s*(태그|확인\s*필요)\s*\**\s*[:：]/m);
  if (cut >= 0) body = body.slice(0, cut);
  out.body = body.replace(/^\s*---+\s*$/gm, '').trim();
  return out;
}

/* ───────── 이벤트 ───────── */
function touchPost() { if (curPost) curPost.updated = new Date().toISOString(); }
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.ph !== undefined) { // 사진 설명·단계
    const ph = curPhotos[+el.dataset.ph]; if (!ph) return; ph[el.dataset.f] = el.value;
    clearTimeout(ph._t); ph._t = setTimeout(() => { const { _t, ...rest } = ph; DB.put(rest); }, 400);
    if (el.dataset.f === 'stage') drawPhotos();
    return;
  }
  const p = el.dataset.b; if (!p) return;
  setPath(S, p, el.type === 'checkbox' ? el.checked : el.value);
  if (p.startsWith('posts.')) touchPost();
  save(); updCounts();
  if (view === 'stats') statsTotals();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'photoInput') { addPhotos(el.files); el.value = ''; return; }
  if (el.id === 'restoreFile') { restore(el.files[0]); el.value = ''; return; }
  if (el.id === 'statsMonth') { statsMonth = el.value || thisMonth(); render(); return; }
  if (el.dataset.rr !== undefined) {
    if (curPost && el.dataset.b === `posts.${pIdx()}.bizId`) { curBiz = curPost.bizId; curPost.service = services(bizOf(curBiz))[0] || ''; save(); }
    const y = scrollY; render(); scrollTo(0, y);
  }
});
$('#nav').addEventListener('click', e => {
  const v = e.target.closest('button')?.dataset.v; if (!v) return;
  if (v === 'newpost') return newPost();
  view = v; render(); scrollTo(0, 0);
});
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const a = el.dataset.a, x = el.dataset.x; const y = scrollY;
  const A = {
    go() { view = x; render(); scrollTo(0, 0); },
    setBiz() { curBiz = x; curSkill = null; render(); },
    newPost,
    openPost() { openPost(x); },
    filter() { postFilter = x; render(); },
    delPost: async () => {
      const p = S.posts.find(q => q.id === x); if (!p) return;
      if (!confirm(`"${p.title || '제목 없는 글'}"을(를) 지울까요? 사진도 같이 지워지고 되돌릴 수 없어요.`)) return;
      try { for (const ph of await DB.byPost(x)) await DB.del(ph.id); } catch (err) { }
      S.posts = S.posts.filter(q => q.id !== x); saveNow(); render(); toast('지웠어요.');
    },
    step() { const n = +x; if (n < 1 || n > 7) return; postStep = n; curPost.step = n; save(); render(); scrollTo(0, 0); },
    async copyPrompt() {
      const t = PROMPTS[el.dataset.k]?.(); if (!t) return toast('요청문을 만들 수 없어요.', true);
      const ok = await copyText(t);
      toast(ok ? `요청문을 복사했어요 (${t.length.toLocaleString()}자). 클로드에 붙여넣으세요.` : '복사 실패 — [요청문 미리 보기]에서 직접 복사하세요.', !ok);
    },
    openClaude() { window.open('https://claude.ai/new', '_blank', 'noopener'); },
    showPrompt() {
      const t = PROMPTS[el.dataset.k]?.() || '';
      $('#modal').innerHTML = `<div class="modal" data-a="bgClose"><div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">요청문 미리 보기 (${t.length.toLocaleString()}자)</h3><button class="b" data-a="closeModal">닫기</button></div><textarea readonly rows="24">${esc(t)}</textarea></div></div>`;
    },
    closeModal() { $('#modal').innerHTML = ''; },
    bgClose() { if (e.target === el) $('#modal').innerHTML = ''; },
    dlGuide() { const b = bizOf(curBiz); download(`${b.name}_글쓰기안내서.md`, S.guide[b.id] || ''); },
    newSkill() {
      const b = bizOf(curBiz);
      const sk = { id: uid(), bizId: b.id, service: services(b)[0] || '', keyword: '', refs: [{}, {}, {}, {}, {}], result: '' };
      S.skills.push(sk); curSkill = sk.id; saveNow(); render();
    },
    openSkill() { curSkill = x; render(); },
    delSkill() { if (!confirm('이 분석 묶음을 지울까요?')) return; S.skills = S.skills.filter(s => s.id !== curSkill); curSkill = null; saveNow(); render(); },
    dlSkill() { const sk = S.skills.find(s => s.id === curSkill); if (sk) download(`글쓰기스킬_${sk.service}_${sk.keyword || ''}.md`.replace(/\s+/g, ''), sk.result || ''); },
    addFact() { S.facts.push({ id: uid(), label: '', value: '', unit: '', kind: '작업 기록', source: '', date: today() }); saveNow(); render(); },
    delFact() { if (!confirm('이 숫자를 지울까요?')) return; S.facts.splice(+x, 1); saveNow(); render(); },
    splitDraft() {
      const r = splitDraft(curPost.raw || ''); if (!r.body) return toast('붙여넣은 답이 없어요.', true);
      if ((curPost.body || '').trim() && !confirm('아래 제목·본문 칸을 새 답으로 바꿀까요?')) return;
      Object.assign(curPost, r); touchPost(); saveNow(); render(); scrollTo(0, y); toast('제목·본문·태그를 나눴어요.');
    },
    recheck() { render(); scrollTo(0, y); toast('다시 검사했어요.'); },
    okNum() { curPost.okNums = [...new Set([...(curPost.okNums || []), x])]; saveNow(); render(); scrollTo(0, y); },
    markChecked() { curPost.status = '검수완료'; touchPost(); saveNow(); postStep = 7; curPost.step = 7; render(); scrollTo(0, 0); toast('검수 완료 — 이제 네이버에 직접 올리세요.'); },
    async cpTitle() { toast((await copyText(curPost.title || '')) ? '제목을 복사했어요.' : '복사 실패', false); },
    async cpBody() { toast((await copyHtml(toNaverHtml(curPost), toPlain(curPost))) ? '본문을 복사했어요. 네이버 본문 칸에 붙여넣으세요.' : '복사 실패 — [본문 복사(글자만)]을 써 보세요.'); },
    async cpPlain() { toast((await copyText(toPlain(curPost))) ? '글자만 복사했어요.' : '복사 실패'); },
    async cpTags() {
      const t = (curPost.tags || '').split(/[\s,]+/).filter(Boolean).map(w => w.startsWith('#') ? w : '#' + w).join(' ');
      toast((await copyText(t)) ? '태그를 복사했어요.' : '복사 실패');
    },
    dlPhoto() { const k = +x; download(photoName(curPhotos[k], k), curPhotos[k].data); },
    async dlPhotos() { for (let k = 0; k < curPhotos.length; k++) { download(photoName(curPhotos[k], k), curPhotos[k].data); await new Promise(r => setTimeout(r, 350)); } toast(`사진 ${curPhotos.length}장 저장. 브라우저가 "여러 파일 다운로드"를 물으면 허용하세요.`); },
    async phMove() { const k = +x, d = +el.dataset.d; [curPhotos[k], curPhotos[k + d]] = [curPhotos[k + d], curPhotos[k]]; await savePhotoOrder(); drawPhotos(); },
    async phDel() { if (!confirm(`사진${+x + 1}을 지울까요?`)) return; const ph = curPhotos.splice(+x, 1)[0]; await DB.del(ph.id); await savePhotoOrder(); render(); },
    markPublished() {
      const p = curPost;
      const miss = NAVER_CHECKS.filter(([k]) => !p.naver?.[k]);
      if (miss.length) return toast('발행 확인 체크를 모두 해 주세요.', true);
      if (!/^https?:\/\/(m\.)?blog\.naver\.com\//.test(p.naverUrl || '')) return toast('발행한 네이버 글 주소를 넣어 주세요.', true);
      p.status = '발행완료'; if (!p.publishedAt) p.publishedAt = today(); touchPost(); saveNow(); render(); toast('발행 완료로 기록했어요.');
    },
    backup: async () => {
      let photos = []; try { photos = await DB.all(); } catch (err) { }
      download(`네이버글쓰기도우미_백업_${today()}.json`, JSON.stringify({ app: 'ngw', version: APP_VERSION, saved: new Date().toISOString(), state: S, photos }), 'application/json');
      toast(`백업 저장 (글 ${S.posts.length}편, 사진 ${photos.length}장)`);
    },
    resetAll: async () => {
      if (!confirm('모든 글·원문·안내서·스킬·숫자·사진을 지웁니다. 백업했나요? 되돌릴 수 없어요.')) return;
      if (!confirm('정말 전부 지울까요?')) return;
      S = defaultState(); saveNow(); try { await DB.clear(); } catch (err) { } curPost = null; curPhotos = []; view = 'home'; render(); toast('전부 지웠어요.');
    }
  };
  if (A[a]) await A[a]();
});
async function restore(file) {
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'ngw' || !d.state) return toast('이 프로그램의 백업 파일이 아니에요.', true);
    if (!confirm(`${d.saved?.slice(0, 10) || ''} 백업(글 ${d.state.posts?.length || 0}편, 사진 ${d.photos?.length || 0}장)으로 지금 자료를 바꿀까요? 지금 자료는 없어져요.`)) return;
    S = migrate(d.state); saveNow();
    await DB.clear(); for (const ph of d.photos || []) await DB.put(ph);
    curPost = null; curPhotos = []; view = 'home'; render(); toast('불러왔어요.');
  } catch (e) { toast('백업 파일을 읽지 못했어요.', true); }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#modal').innerHTML = ''; });

/* 시작 */
$('#ver').textContent = 'v' + APP_VERSION;
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
