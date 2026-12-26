'use strict';
/* 네이버 글쓰기 도우미 — 클로드는 자료 조사·기획·초안, 사람은 사실 입력·승인·검수·발행 */
const APP_VERSION = '1.7.2';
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
  ['real', '실제 작업·지역·전화번호와 다른 내용이 없다'],
  ['nums', '숫자가 맞다 (한글로 쓴 숫자 "두 시간"도 봤다)'],
  ['photo', '사진과 설명이 맞다'],
  ['tone', '내 말투로 읽힌다 (AI 말투·키워드 반복 없음)']
];
const NAVER_CHECKS = [
  ['self', '로그인·붙여넣기·발행 버튼은 내가 직접 했다'],
  ['photos', '사진을 다 넣고 주황색 표시 줄을 지웠다']
];
const STAGES = ['작업 전', '작업 중', '작업 후', '기타'];
// 글 성격 5가지 (정보 글은 후기·홍보를 못 고름 — 겪지 않은 후기·정보 글 속 홍보 막기)
const STYLES = {
  정보형: ['원인·방법·기준', '결론을 첫 1~2문장에 쓰고, 원인 → 방법 → 판단 기준 → 주의사항 순서로. 판단 기준 표(마크다운 표) 1개 이상.'],
  정리형: ['체크리스트·실수 피하기', '체크리스트(□ 항목)와 "이런 실수는 피하세요" 목록 중심. 소제목마다 짧은 목록 3~5개, 마지막에 한눈에 보는 정리.'],
  호기심형: ['궁금증으로 시작', '고객이 실제로 궁금해하는 질문(또는 현장에서 실제로 있었던 상황)으로 시작해, 답을 하나씩 풀어 가는 이야기 흐름. 첫 문단 안에 답의 방향을 보여 주고, 낚시·과장 표현은 쓰지 않는다.'],
  후기형: ['작업 순서대로', '현장 소개 → 기존 문제 → 작업 과정 → 쓴 자재·방법과 이유 → 완료 → 문의 안내 한 번.'],
  홍보형: ['사례로 서비스 소개', '이 현장 사례를 근거로 업체의 시공 방법·장점을 자연스럽게 소개. 최고·1등·완벽 같은 과장 금지, 현장 정보에 있는 사실만. 끝에 문의 안내 한 번.']
};
const styleOpts = p => p.kind === '정보' ? ['정보형', '정리형', '호기심형'] : ['후기형', '홍보형', '호기심형', '정리형'];
const styleOf = p => styleOpts(p).includes(p.style) ? p.style : styleOpts(p)[0];
const SHORTS_URL = 'http://localhost:8791/';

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
    kw: { seed: '', bizId: 'tv', ai: '', tool: '', docs: {} },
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
  for (const k in d.kw) if (s.kw[k] === undefined) s.kw[k] = d.kw[k];
  // v1.2.0: 7단계 → 4단계
  (s.posts || []).forEach(p => { if (!p.v2) { p.step = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 4 }[p.step || 1] || 1; p.v2 = true; } });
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
let cpSeq = 0;
let factsOpen = false;
let splitT;
const openBoxes = new Set();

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
      <button class="b ai" data-a="claudeRun" data-k="${key}" data-p="${resultPath}" ${o.disabled ? 'disabled' : ''}>⚡ 클로드로 바로 받기</button>
      <button class="b" data-a="copyPrompt" data-k="${key}" ${o.disabled ? 'disabled' : ''}>① 요청문 복사</button>
      <button class="b" data-a="openClaude">② 클로드 열기</button>
      <button class="b sm" data-a="showPrompt" data-k="${key}">요청문 미리 보기</button>
      <button class="b sm" data-a="clConnect">🔗 연결하기</button>
    </div>
    <div class="muted" data-cst="${key}" style="font-size:13px">⚡ 바로 받기: 집 PC 클로드(내 계정)가 요청문대로 써서 아래 칸에 넣어 줘요. 처음 쓰는 기기는 🔗 연결하기 한 번. 집 PC가 꺼져 있으면 ①·② 예전 방식으로.</div>
    ${o.disabled ? `<div class="note bad">${o.disabled}</div>` : ''}
    <div class="me-box" style="margin-bottom:0">
      <div class="who me">✍️ 내가 할 일 — 클로드 답을 아래에 붙여넣기</div>
      <textarea data-b="${resultPath}" rows="${o.rows || 10}" class="${o.big ? 'big' : ''}" placeholder="클로드가 준 답을 그대로 붙여넣으세요">${esc(getPath(S, resultPath) || '')}</textarea>
      <small class="cnt" data-cnt="${resultPath}"></small>
      ${o.after || ''}
    </div>
  </div>`;
}

/* ───────── ⚡ 집 PC 클로드로 바로 받기 (v1.5.0, 2026-12-08 사장님: "기본 내용만 적고 클릭만 하면 프롬프트로 글 작성. 클로드는 내 계정으로") ─────────
 * ONE LIFE 앱과 같은 시트 스크립트('통화후문자전송' v39 claudeAsk·claudeGet)를 쓴다. 시트 주소·비밀 키는 같은 폰의 ONE LIFE 설정에서 읽는다
 * (같은 주소 simplevx-ai.github.io라 브라우저 저장소를 같이 씀). 집 PC 처리기(클로드글처리기/claude_queue.py)가 사장님 계정 Claude Code로 쓴다. */
const claudeJob = { busy: null, stop: false };
// v1.6.0: 연결 링크(ONE LIFE ⚙️ 설정 → 🔗 연결 링크 만들기)를 한 번 열면 이 기기가 기억한다(localStorage 'claudeLink', 글쓰기 전용 코드)
function clSaveLink(text) {
  const m = String(text || '').trim().match(/(?:#cl=)?([A-Za-z0-9_-]{20,})\s*$/); if (!m) return false;
  try {
    let b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    const o = JSON.parse(atob(b));
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(o.u) || !/^[a-f0-9]{20,}$/.test(o.t)) return false;
    localStorage.setItem('claudeLink', JSON.stringify({ u: o.u, t: o.t, at: Date.now() })); return true;
  } catch { return false; }
}
if (/^#cl=/.test(location.hash)) {
  const okLink = clSaveLink(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => toast(okLink ? '✅ 클로드 연결됨 — 이 기기에서 ⚡ 바로 받기를 쓸 수 있어요.' : '연결 링크가 잘못됐어요. ONE LIFE 설정에서 다시 만들어 주세요.', !okLink), 800);
}
async function claudeConn() {
  let l = null; try { l = JSON.parse(localStorage.getItem('claudeLink') || 'null'); } catch { }
  if (l && l.u && l.t) return { url: l.u, ct: l.t };
  return oneLifeSheet();
}
async function oneLifeSheet() {
  const none = '이 기기는 아직 클로드 연결이 안 돼 있어요. [🔗 연결하기]를 눌러 연결 링크를 넣어 주세요(한 번만).';
  if (indexedDB.databases) { const l = await indexedDB.databases(); if (!l.some(d => d.name === 'onelife')) throw new Error(none); }
  const db = await new Promise((res, rej) => { const r = indexedDB.open('onelife'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  try {
    if (!db.objectStoreNames.contains('settings')) throw new Error(none);
    const v = await new Promise((res, rej) => { const q = db.transaction('settings').objectStore('settings').get('sheet'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const c = v && v.value; if (!c || !c.url || !c.key) throw new Error(none);
    return c;
  } finally { db.close(); }
}
async function sheetCall(cfg, action, extra) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 40000);
  let t;
  const body = cfg.ct ? { ct: cfg.ct, action, ...extra } : { key: cfg.key, kind: '연결 테스트', action, ...extra };
  try { t = await (await fetch(cfg.url, { method: 'POST', body: JSON.stringify(body), signal: ac.signal })).text(); }
  catch (e) { throw new Error(e && e.name === 'AbortError' ? '시트 연결이 너무 느려요(40초). 잠시 뒤 다시 눌러 주세요.' : '인터넷 연결을 확인해 주세요.'); }
  finally { clearTimeout(timer); }
  if (t.trim() === 'denied') throw new Error(cfg.ct ? '연결 코드가 맞지 않아요. 새 연결 링크를 넣어 주세요.' : 'ONE LIFE 시트 비밀 키가 달라요.');
  let d; try { d = JSON.parse(t); } catch { throw new Error('시트 응답을 읽지 못했어요.'); }
  if (!d.ok) throw new Error(d.error === 'denied' ? 'ONE LIFE 시트 비밀 키가 달라요.' : d.error || '시트 오류');
  return d;
}
async function claudeAskWait(cfg, prompt, app, say, ms = 20 * 60000) {
  say('집 PC 클로드에 맡기는 중…');
  const a = await sheetCall(cfg, 'claudeAsk', { prompt, app });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await new Promise(r => setTimeout(r, 6000));
    if (claudeJob.stop) { try { await sheetCall(cfg, 'claudeGet', { id: a.id, cancel: true }); } catch { } throw new Error('멈췄어요'); }
    const sec = Math.round((Date.now() - t0) / 1000);
    let g; try { g = await sheetCall(cfg, 'claudeGet', { id: a.id }); } catch (e) { if (/연결 코드|비밀 키/.test(e.message)) throw e; say(`⚠️ 인터넷이 약해서 답을 확인하지 못했어요. 그대로 두면 이어서 받아요… ${sec}초`); continue; }
    if (g.status === '완료' && g.text) return g.text;
    if (g.status === '실패') throw new Error('집 PC 클로드가 못 썼어요: ' + (g.why || '이유 모름'));
    if (g.status === '취소') throw new Error('멈췄어요');
    say(g.status === '대기' ? `집 PC가 가져가길 기다리는 중… ${sec}초` : `집 PC 클로드가 쓰는 중… ${sec}초 (보통 1~3분, 이 화면을 떠나도 돼요)`);
  }
  try { await sheetCall(cfg, 'claudeGet', { id: a.id, cancel: true }); } catch { }
  throw new Error('20분 안에 답이 안 와서 멈췄어요');
}

/* ───────── 그리기 ───────── */
function render() {
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view || (view === 'post' && b.dataset.v === 'posts')));
  const V = { home: vHome, posts: vPosts, post: vPost, biz: vBiz, orig: vOrig, skills: vSkills, facts: vRules, kw: vKw, stats: vStats, rules: vRules };
  $('#main').innerHTML = (V[view] || vHome)();
  updCounts();
  if (view === 'post' && postStep === 1) drawPhotos();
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
    <div class="row"><button class="b pri big-btn" data-a="newPost">＋ 현장 후기 쓰기</button>
    <button class="b big-btn" data-a="newInfo">＋ 주제로 정보 글 쓰기</button>
    <button class="b big-btn" data-a="go" data-x="kw">🔎 키워드 찾기</button></div>
    <div class="muted">현장 정보나 주제만 넣으면, 클로드에게 줄 요청문은 프로그램이 만들어 줘요. 클로드 한 번에 <b>제목 5개·키워드 분석·글 구성·원고·해시태그</b>가 다 나와요.</div>
    <div class="legend"><span class="tag ai">🤖 클로드가 하는 일</span><span class="tag me">✍️ 내가 하는 일</span><span class="tag">⚙️ 프로그램이 자동으로</span></div>
  </div>
  <div class="grid2">
    <div class="card">
      <h3>처음 준비 (${done}/${st.length})</h3>
      <div class="prog"><i style="width:${Math.round(done / st.length * 100)}%"></i></div>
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
  return `<details class="card" ${factsOpen ? 'open' : ''}><summary><b>숫자 창고 (자동 — 평소엔 안 열어도 돼요)</b> · ${S.facts.length}개</summary>
  <div class="muted" style="margin:8px 0">검수에서 숫자 검사는 저절로 돌아가요. 글에 쓸 수 있는 숫자는 ① 현장 정보에 적은 숫자 ② 검수에서 [맞음]을 누른 숫자 ③ 여기 적은 공식 자료 숫자뿐이에요. 제조사·공공기관 숫자를 여러 글에 쓸 때만 여기 적으세요.</div>
  <div>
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
  </div></details>`;
}

/* 🔎 키워드 찾기 — 클로드는 후보만, 검색량은 네이버 키워드도구 숫자, 점수·등급은 프로그램 계산 */
const kwKey = t => String(t || '').replace(/\s+/g, '').toLowerCase();
const toNum = t => { t = String(t || '').trim(); if (/^<\s*10$/.test(t)) return 5; const n = +t.replace(/[,\s]/g, ''); return isFinite(n) && t !== '' ? n : null; };
function parseTool(text) {
  const out = [];
  String(text || '').replace(/\r/g, '').split('\n').forEach(line => {
    if (!line.trim()) return;
    let c = line.split('\t'); if (c.length < 2) c = line.trim().split(/\s{2,}|\s*\|\s*/);
    if (c.length < 2) { const m = line.trim().match(/^(.+?)\s+([<\d][\d,<\s]*)$/); if (m) c = [m[1], m[2]]; }
    const word = (c[0] || '').trim(); if (!word || toNum(word) !== null || /연관\s*키워드|키워드$/.test(word)) return;
    const nums = c.slice(1).map(toNum);
    const n = nums.filter(x => x !== null);
    if (!n.length) return;
    const comp = c.map(x => x.trim()).find(x => /^(높음|중간|낮음)$/.test(x)) || '';
    const vol = nums[0] !== null && nums[1] !== null && nums[1] !== undefined ? nums[0] + nums[1] : n[0];
    out.push({ word, vol, pc: nums[0], mo: nums[1], comp });
  });
  return out;
}
function parseAiKw(text) {
  const out = [];
  String(text || '').split('\n').forEach(line => {
    const m = line.match(/^\s*(?:\d+[.)]|[-*•])\s*(.+)$/); if (!m) return;
    const [w, t] = m[1].replace(/\*\*/g, '').split(/\s*[|｜]\s*/);
    if (w && w.trim().length >= 2 && w.trim().length <= 40) out.push({ word: w.trim(), type: (t || '').trim() });
  });
  return out;
}
function kwRows() {
  const K = S.kw; const map = new Map();
  parseAiKw(K.ai).forEach(r => map.set(kwKey(r.word), { word: r.word, type: r.type, vol: null, comp: '' }));
  parseTool(K.tool).forEach(r => { const k = kwKey(r.word); const o = map.get(k) || { word: r.word, type: '키워드도구' }; Object.assign(o, { vol: r.vol, comp: r.comp }); map.set(k, o); });
  const area = (bizOf(K.bizId).area || '') + ' 대구 경북 경산 구미 포항 수성 달서 북구 동구 서구 남구 중구 달성';
  const regions = area.split(/[\s·,]+/).filter(x => x.length >= 2);
  return [...map.values()].map(r => {
    const docs = toNum(K.docs[kwKey(r.word)]);
    const v = r.vol;
    let vs = v == null ? 0 : v < 10 ? 5 : v < 100 ? 15 : v < 500 ? 25 : v < 2000 ? 35 : v < 10000 ? 45 : 50;
    let cs, ratio = null;
    if (docs != null && v) { ratio = docs / v; cs = ratio <= 0.5 ? 50 : ratio <= 1 ? 42 : ratio <= 3 ? 32 : ratio <= 10 ? 20 : 10; }
    else cs = { 낮음: 40, 중간: 28, 높음: 16 }[r.comp] ?? 25;
    const local = regions.some(x => r.word.includes(x));
    const score = v == null ? null : Math.min(100, vs + cs + (local ? 5 : 0));
    const grade = score == null ? '-' : score >= 80 ? 'S' : score >= 65 ? 'A' : score >= 50 ? 'B' : score >= 35 ? 'C' : 'D';
    const long = (r.word.trim().split(/\s+/).length >= 3 || /방법|비용|가격|주의|차이|후기|추천|얼마|기간|순서|체크/.test(r.word)) && v != null && v >= 10 && v <= 2000;
    return { ...r, docs, ratio, score, grade, local, long };
  });
}
function kwTable(rows, o = {}) {
  if (!rows.length) return '<div class="muted">아직 없어요.</div>';
  return `<div class="tbl-wrap"><table><tr><th>키워드</th><th>분류</th><th>월간 검색수</th><th>광고 경쟁</th><th>블로그 문서 수 (선택)</th><th>점수</th><th>등급</th><th></th></tr>
  ${rows.map(r => `<tr><td><b>${esc(r.word)}</b>${r.local ? ' <span class="tag">지역</span>' : ''}</td><td class="muted">${esc(r.type || '')}</td>
    <td>${r.vol == null ? '<span class="tag warn">검색량 없음</span>' : r.vol.toLocaleString()}</td><td>${esc(r.comp || '-')}</td>
    <td style="width:120px"><input type="number" data-kwdoc="${esc(kwKey(r.word))}" value="${r.docs ?? ''}" placeholder="몰라도 됨"></td>
    <td>${r.score ?? '-'}</td><td class="kw-grade">${r.grade}</td>
    <td style="white-space:nowrap"><button class="b sm pri" data-a="kwWrite" data-x="${esc(r.word)}" data-k="정보">정보 글</button> <button class="b sm" data-a="kwWrite" data-x="${esc(r.word)}" data-k="시공후기">현장 후기</button></td></tr>`).join('')}</table></div>`;
}
function vKw() {
  const K = S.kw; const rows = kwRows();
  const scored = rows.filter(r => r.score != null).sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 10);
  const longs = scored.filter(r => r.long && !top.includes(r)).slice(0, 10);
  const noVol = rows.filter(r => r.vol == null);
  const q = encodeURIComponent(K.seed || '');
  return `<h2>🔎 키워드 찾기</h2>
  <div class="note">유튜브 '키워드 마법사' 방식(후보 50개 → 수요·경쟁 점수 → 상위 10개·장기 키워드)을 넣었어요. 다만 <b>검색량은 AI가 지어내지 못하게</b> 네이버 키워드도구 숫자만 쓰고, 점수·등급은 프로그램이 계산해요.</div>
  <div class="card"><div class="grid">
    ${fld('업체', 'kw.bizId', { type: 'select', options: S.biz.map(x => [x.id, x.name]), rr: 1 })}
    ${fld('씨앗 단어', 'kw.seed', { ph: '예: 티비 이전설치', rr: 1 })}
  </div></div>
  ${aiBox('kwgen', '① 키워드 후보 50개 받기 (분류별)', '지역·비용·방법·비교·문제 해결·질문형으로 나눠 50개를 받아요. 검색량 숫자는 받지 않아요.', 'kw.ai', { rows: 6,
    disabled: (K.seed || '').trim() ? '' : '씨앗 단어를 먼저 넣어 주세요.',
    after: `<div class="row"><button class="b sm" data-a="kwCopyTool">후보를 키워드도구용으로 복사 (5개씩)</button><span class="muted">키워드도구는 한 번에 5개까지 조회돼요.</span></div>` })}
  <div class="me-box"><div class="who me">✍️ ② 네이버 키워드도구 검색량 붙여넣기</div>
    <div class="muted">네이버 광고 → 도구 → 키워드 도구에서 조회하고, 결과 표를 <b>드래그해서 복사</b>해 그대로 붙여넣으세요. 키워드 칸 + 월간 검색수(PC·모바일)만 있으면 돼요. 여러 번 조회한 걸 이어 붙여도 돼요.</div>
    <div class="row"><a class="btn" href="https://manage.searchad.naver.com/" target="_blank" rel="noopener">네이버 광고 열기 ↗</a>${q ? `<a class="btn" href="https://search.naver.com/search.naver?ssc=tab.blog.all&query=${q}" target="_blank" rel="noopener">"${esc(K.seed)}" 블로그 검색 ↗</a>` : ''}</div>
    <textarea data-b="kw.tool" rows="6" placeholder="예)&#10;티비 이전설치	320	1,450	...	중간&#10;벽걸이tv 이전설치	90	610	...	낮음">${esc(K.tool || '')}</textarea>
    <div class="row"><button class="b pri" data-a="kwCalc">⚙️ 점수 계산</button><span class="muted">키워드 ${rows.length}개 · 검색량 있는 것 ${scored.length}개</span></div>
  </div>
  <div class="card"><h3>🏆 상위 키워드 10개</h3><div class="muted">점수 = 검색 수요(최대 50) + 경쟁 여유(최대 50, 문서 수를 넣으면 문서 수÷검색수로, 없으면 광고 경쟁으로) + 지역 키워드 5. S 80↑ · A 65↑ · B 50↑ · C 35↑</div>${kwTable(top)}</div>
  <div class="card"><h3>🌱 장기 키워드 (세 단어 이상·질문형, 월 10~2,000회)</h3><div class="muted">경쟁이 적어 새 블로그도 노출되기 쉬운 키워드예요. 꾸준히 하나씩 쓰기 좋아요.</div>${kwTable(longs)}</div>
  <details class="card"><summary><b>전체 키워드 (${rows.length})</b>${noVol.length ? ` · 검색량 없는 것 ${noVol.length}개` : ''}</summary>${kwTable([...scored, ...noVol])}</details>
  <div class="row"><button class="b sm bad" data-a="kwClear">키워드 자료 비우기</button></div>`;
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
  ${vFacts()}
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
function newPost(kind, keyword) {
  const b = bizOf(curBiz);
  const isInfo = kind === '정보';
  const p = { id: uid(), v2: true, bizId: b.id, kind: isInfo ? '정보' : '시공후기', service: services(b)[0] || '', status: '작성중',
    created: new Date().toISOString(), updated: new Date().toISOString(),
    site: { date: today(), keyword: keyword || '' }, raw: '', title: '', titles: [], kwText: '', outline: '', body: '', tags: '', needs: '', review: '',
    human: {}, naver: {}, okNums: [], naverUrl: '', publishedAt: '', photoCount: 0,
    style: isInfo ? '정보형' : '후기형', srcUrl: '', srcText: '', srcRaw: '', cards: '', thumbText: '', thumbPhoto: '0', shortTopic: '', shortExtra: '' };
  // 키워드에 서비스 이름이 들어 있으면 그 서비스로 맞춤
  if (keyword) {
    const nz = t => t.toLowerCase().replace(/티비/g, 'tv').replace(/\s/g, '');
    const sv = services(b).find(x => nz(keyword).includes(nz(x).replace(/설치$/, ''))); if (sv) p.service = sv;
  }
  S.posts.push(p); saveNow();
  openPost(p.id, 1);
}
async function openPost(id, step) {
  curPost = S.posts.find(p => p.id === id); if (!curPost) return;
  curBiz = curPost.bizId;
  try { curPhotos = await DB.byPost(id); } catch (e) { curPhotos = []; toast('사진을 불러오지 못했어요.', true); }
  postStep = Math.min(4, step || curPost.step || 1); view = 'post'; cpSeq = 0; cardImgs = []; render(); scrollTo(0, 0);
}
const pIdx = () => S.posts.indexOf(curPost);
function siteOk(p) {
  const s = p.site || {};
  return p.kind === '정보' ? !!(s.keyword || '').trim() : !!(s.region && s.keyword && (s.work || s.detail));
}
function stepDone(p, n) {
  return [null, siteOk(p), !!(p.body || '').trim(), p.status !== '작성중', p.status === '발행완료'][n];
}
function vPost() {
  const p = curPost; if (!p) return '<div class="card">글을 찾지 못했어요.</div>';
  const N = ['', p.kind === '정보' ? '① 주제·사진' : '① 현장·사진', '② 클로드 글 받기', '③ 검수', '④ 네이버에 올리기'];
  const who = ['', 'me', 'ai', 'me', 'me'];
  const steps = N.slice(1).map((t, i) => `<button data-a="step" data-x="${i + 1}" class="${postStep === i + 1 ? 'on' : ''} ${stepDone(p, i + 1) ? 'done' : ''}">${t} ${who[i + 1] === 'ai' ? '🤖' : '✍️'}</button>`).join('');
  const F = { 1: p => sSite(p) + sPhotos(p), 2: sWrite, 3: sCheck, 4: sNaver }[postStep];
  const nav = `<div class="row" style="justify-content:space-between;margin-top:14px">
    <button class="b" data-a="step" data-x="${postStep - 1}" ${postStep === 1 ? 'disabled' : ''}>← 이전</button>
    <button class="b pri" data-a="step" data-x="${postStep + 1}" ${postStep === 4 ? 'disabled' : ''}>다음 →</button></div>`;
  return `<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(p.title || (p.kind === '정보' ? '새 정보 글' : '새 현장 후기'))}</h2>${statusTag(p.status)}</div>
  <div class="steps">${steps}</div>${F(p)}${nav}`;
}
function sSite(p) {
  const i = pIdx(); const b = bizOf(p.bizId); const P = `posts.${i}`;
  const head = `<div class="grid">
      ${fld('업체', `${P}.bizId`, { type: 'select', options: S.biz.map(x => [x.id, x.name]), rr: 1 })}
      ${fld('글 종류', `${P}.kind`, { type: 'select', options: [['시공후기', '현장 후기 (지역·현장)'], ['정보', '정보 글 (주제만으로)']], rr: 1 })}
      ${fld('글 성격', `${P}.style`, { type: 'select', options: styleOpts(p).map(s => [s, `${s} — ${STYLES[s][0]}`]), help: p.kind === '정보' ? '정보 글은 후기형·홍보형을 고를 수 없어요 (겪지 않은 후기·정보 글 속 광고 막기).' : '' })}
      ${fld('서비스', `${P}.service`, { type: 'select', options: services(b) })}
      ${fld(p.kind === '정보' ? '주제 키워드' : '메인 키워드', `${P}.site.keyword`, { req: 1, ph: p.kind === '정보' ? '예: 티비 이전설치' : '예: 수성구 벽걸이 TV 설치' })}
    </div>`;
  if (p.kind === '정보') {
    return `<div class="me-box"><div class="who me">✍️ 내가 할 일 — 주제 키워드만 넣으면 돼요</div>
    <div class="muted">아래 칸은 <b>아는 것만</b> 적으세요. 비워도 글은 나와요. 다만 <b>가격·시간 같은 숫자</b>는 여기 적은 것만 글에 들어가요 (지어낸 비용 금지).</div></div>
    <div class="card">${head}
      <div class="grid">
        ${fld('지역 (선택)', `${P}.site.region`, { ph: '예: 대구·경북' })}
        ${fld('내 비용 기준 (확인된 것만, 선택)', `${P}.site.size`, { ph: '예: 기본 이전설치 ○○만 원부터' })}
      </div>
      ${fld('내가 현장에서 아는 사실·팁 (선택)', `${P}.site.detail`, { type: 'area', rows: 4, ph: '예: 이사 전날 브라켓 위치를 미리 정하면 당일이 빨라요 / 벽 속 전선 위치를 먼저 확인해요' })}
      ${fld('고객이 자주 묻는 것 (선택)', `${P}.site.customer`, { type: 'area', rows: 2, ph: '예: 기존 브라켓 다시 써도 되나요? 이사 업체가 떼어 주나요?' })}
    </div>${srcBox(p)}`;
  }
  return `<div class="me-box"><div class="who me">✍️ 내가 할 일 — 실제 작업 사실만 적기</div>
  <div class="muted">클로드가 현장 상황을 <b>상상해서 채우지 못하게</b>, 실제로 한 것만 적으세요. 빈칸은 글에 안 들어가요. 여기 적은 숫자(인치·시간·개수)는 글에 써도 되는 숫자가 돼요.</div></div>
  <div class="card">${head}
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
  </div>${srcBox(p)}`;
}
/* 🔗 내 홈페이지·플레이스 주소로 사실 채우기 — 클로드가 페이지를 읽고, 프로그램이 칸에 나눠 넣음 */
function srcBox(p) {
  const i = pIdx(); const P = `posts.${i}`; const has = (p.site?.ref || '').trim();
  return `<details class="card" data-box="src" ${has || (p.srcRaw || '').trim() || openBoxes.has('src') ? 'open' : ''}><summary><b>🔗 내 홈페이지·플레이스 주소로 채우기</b> <span class="muted">(선택)</span></summary>
    <div class="note">내 업체 페이지(홈페이지·네이버 플레이스·내 예전 글)만 넣으세요. <b>남의 블로그 주소는 넣지 마세요</b> — 남의 글을 옮긴 글이 되고, 비슷한 글로 걸릴 수 있어요.</div>
    ${fld('주소', `${P}.srcUrl`, { type: 'url', ph: 'https://dandi1027.mycafe24.com/ 또는 플레이스 주소' })}
    ${fld('페이지 글 직접 붙여넣기 (클로드가 주소를 못 읽을 때만)', `${P}.srcText`, { type: 'area', rows: 3, ph: '페이지를 열어 글을 전부 복사해 붙여넣기' })}
    ${aiBox('fromUrl', '페이지에 적힌 사실만 뽑기', '요청문을 클로드에 붙여넣으면 페이지를 읽고 사실만 정리해 줘요. 답을 아래에 붙여넣고 [칸에 채우기]를 누르세요.', `${P}.srcRaw`, {
      rows: 6, disabled: (p.srcUrl || '').trim() || (p.srcText || '').trim() ? '' : '주소나 페이지 글을 먼저 넣어 주세요.',
      after: '<div class="row"><button class="b pri" data-a="srcApply">칸에 채우기</button></div>' })}
    ${has ? fld('주소에서 가져온 사실 (글 재료로 들어가요 — 틀린 건 고치거나 지우세요)', `${P}.site.ref`, { type: 'area', rows: 5 }) : ''}
  </details>`;
}
function parseSrc(t) {
  t = String(t || '').replace(/\r/g, '').replace(/\*\*/g, '');
  if (/^\s*못\s*읽음/.test(t.trim())) return { fail: true };
  const part = {}; let cur = null;
  for (const l of t.split('\n')) {
    const h = l.match(/^\s*#*\s*\[\s*(업체|비용|사실\s*·?\s*팁|자주\s*묻는\s*것)\s*\]\s*$/);
    if (h) { cur = h[1].replace(/\s/g, ''); part[cur] = []; continue; }
    if (cur && l.trim()) part[cur].push(l.trim());
  }
  const get = (sec, key) => ((part[sec] || []).find(l => l.startsWith(key)) || '').replace(new RegExp('^' + key + '\\s*[:：]\\s*'), '').trim();
  const list = sec => (part[sec] || []).map(l => l.replace(/^[-*•]\s*/, '').trim()).filter(l => l && !/^없음\.?$/.test(l));
  return { name: get('업체', '이름'), region: get('업체', '지역'), svc: get('업체', '서비스'), cost: list('비용'), facts: list('사실·팁').concat(list('사실팁')), faq: list('자주묻는것') };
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
function sWrite(p) {
  const i = pIdx();
  const g = (S.guide[p.bizId] || '').trim();
  const warn = !g ? '<div class="note">아직 이 업체의 글쓰기 안내서가 없어요. 내 원문 말투로만 맞추게 돼요. <button class="b sm" data-a="go" data-x="orig">안내서 만들러 가기</button></div>' : '';
  return warn + aiBox('write', '한 번에 5가지 — ① SEO 제목 5개 ② 핵심·연관 키워드 분석 ③ 검색 노출용 글 구성 ④ 도입부~결론 원고 ⑤ 해시태그',
    '요청문을 복사해 클로드에 붙여넣고, 받은 답을 <b>통째로</b> 아래 칸에 붙여넣으세요. 프로그램이 제목·키워드·구성·본문·태그로 <b>저절로</b> 나눠요.', `posts.${i}.raw`, { rows: 8,
    disabled: siteOk(p) ? '' : (p.kind === '정보' ? '① 에서 주제 키워드를 먼저 넣어 주세요.' : '① 현장 정보의 지역·메인 키워드·작업 종류를 먼저 적어 주세요.') }) +
  `<div id="writeResult">${writeResult(p)}</div>`;
}
function writeResult(p) {
  const i = pIdx();
  if (!(p.body || '').trim() && !(p.raw || '').trim()) return '';
  const T = p.titles || [];
  return `<div class="card">
    <div class="row" style="justify-content:space-between"><h3 style="margin:0">받은 결과</h3><button class="b sm" data-a="splitDraft">답 다시 나누기</button></div>
    ${T.length ? `<div class="fld"><span>① 제목 고르기 (누르면 아래 제목 칸에 들어가요)</span><div class="row">${T.map((t, k) => `<button class="b sm ${t === p.title ? 'pri' : ''}" data-a="pickTitle" data-x="${k}">${esc(t)}</button>`).join('')}</div></div>` : ''}
    ${fld('제목', `posts.${i}.title`)}
    ${(p.kwText || '').trim() ? `<details class="fld" open><summary><b>② 키워드 분석</b></summary><pre class="pre">${esc(p.kwText)}</pre></details>` : ''}
    ${(p.outline || '').trim() ? `<details class="fld"><summary><b>③ 글 구성</b></summary><pre class="pre">${esc(p.outline)}</pre></details>` : ''}
    ${fld('④ 본문 (## 는 소제목, [사진1]은 사진 자리)', `posts.${i}.body`, { type: 'area', cls: 'big', count: 1 })}
    ${fld('⑤ 해시태그', `posts.${i}.tags`)}
    ${fld('클로드가 적은 "확인 필요"', `posts.${i}.needs`, { type: 'area', rows: 2 })}
    <div class="row"><button class="b pri" data-a="step" data-x="3">검수로 →</button></div>
  </div>`;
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
  if (!body.trim()) { R.block.push('본문이 비어 있어요. ② 클로드 글 받기에서 답을 붙여넣으세요.'); return R; }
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
  // 2-1) 고객 후기·Q&A (필수 — 사장님 규칙 12-08)
  if (/\[고객\s*후기\s*[:：]/.test(body)) R.block.push('본문에 [고객 후기: …] 자리가 남아 있어요. 실제로 들은 말 1~2줄로 바꾸세요(지어내지 않기).');
  const qa = (body.match(/^\s*(?:\*\*)?Q\s*\d*\s*[.:：)]/gim) || []).length;
  if (qa < 2) R.block.push(`글 마지막에 Q&A가 ${qa}개예요. 2개를 넣으세요(Q. … / A. …).`);
  else R.ok.push(`Q&A: ${qa}개.`);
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
  if (len < lo) R.warn.push(`본문 ${len.toLocaleString()}자 — ${p.kind === '정보' ? '정보 글은' : '시공 후기는'} ${lo.toLocaleString()}~${hi.toLocaleString()}자가 좋아요.`);
  else if (len > hi + 500) R.warn.push(`본문 ${len.toLocaleString()}자 — 조금 길어요.`);
  else R.ok.push(`길이: ${len.toLocaleString()}자.`);
  const emo = (body.match(/\p{Extended_Pictographic}/gu) || []).length;
  if (emo > 5) R.warn.push(`이모지 ${emo}개 — 줄이세요.`);
  const phoneIn = body.replace(/\D/g, '').includes((b.phone || '').replace(/\D/g, '') || 'x');
  if (p.kind === '정보' && phoneIn) R.warn.push('정보성 글에는 전화번호·홍보 문구를 넣지 않는 게 좋아요.');
  if (p.kind === '시공후기' && b.phone && !phoneIn) R.warn.push('시공 후기 끝에 문의 전화가 없어요.');
  if (/^\s*\|.*\|\s*$/m.test(body) && p.kind !== '정보') R.ok.push('표가 있어요 (네이버에서 표로 다시 만들어야 할 수 있어요).');
  if (styleOf(p) === '정보형' && !/^\s*\|.*\|\s*$/m.test(body)) R.warn.push('정보형 글은 판단 기준 표가 1개 이상 있으면 좋아요.');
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
const EM = { key: 'font-size:19px;line-height:1.7;color:#C2410C;font-weight:bold', word: 'color:#C2410C;font-weight:bold', h2: 'font-size:24px;line-height:1.4;color:#1F3864;font-weight:bold;border-bottom:3px solid #E8590C;padding-bottom:4px;margin-top:28px', tip: 'font-size:16px;line-height:1.7;color:#1B5E20;font-weight:bold;background:#E8F5E9;border-left:5px solid #2E7D32;padding:12px 14px;margin:14px 0', warn: 'font-size:16px;line-height:1.7;color:#B71C1C;font-weight:bold;background:#FDECEA;border-left:5px solid #C62828;padding:12px 14px;margin:14px 0', q: 'font-size:16px;color:#1565C0;font-weight:bold' }; // 강조 모양 — 모든 블로그 공통(2026-12-23)
function inlineMd(t, st) { return esc(t).replace(/\*\*(.+?)\*\*/g, st === '' ? '<b>$1</b>' : `<b><span style="${st || EM.word}">$1</span></b>`); }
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
    if (h) { out.push(`<blockquote><p><b><span style="${EM.h2}">${inlineMd(h[1].replace(/\*\*/g, ''))}</span></b></p></blockquote>`); continue; }
    if (/^\s*(?:💡|⚠|✅|📌)/.test(l)) { const st = /^\s*⚠/.test(l) ? EM.warn : EM.tip; out.push(`<p style="${st}"><b><span style="${st.match(/color:#\w+/)[0]}">${inlineMd(l, '')}</span></b></p>`); continue; }
    if (/^\s*(?:\*\*)?\s*Q\s*\d*\s*[.:：)]/.test(l)) { out.push(`<p><b><span style="${EM.q}">${inlineMd(l.replace(/\*\*/g, ''))}</span></b></p>`); continue; }
    out.push(l.trim() ? `<p>${inlineMd(l, /^\s*(?:[-*•□☐✔]|\d+[.)])\s/.test(l) ? EM.word : EM.key)}</p>` : '<p><br></p>');
  }
  flush();
  return out.join('');
}
function toPlain(p) { return bodyWithNote(p).replace(/^\s*#{1,4}\s*/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[사진\s*(\d+)\]/g, '▶ 사진$1 넣는 자리'); }
function sNaver(p) {
  const i = pIdx(); const b = bizOf(p.bizId);
  if (p.status === '작성중') return `<div class="note bad">③ 검수를 통과해야 올릴 수 있어요. <button class="b sm" data-a="step" data-x="3">검수로 가기</button></div>`;
  const todayN = S.posts.filter(x => x.status === '발행완료' && x.publishedAt === today() && x.id !== p.id).length;
  const writeUrl = b.blogId ? `https://blog.naver.com/${encodeURIComponent(b.blogId)}?Redirect=Write` : 'https://blog.naver.com/GoBlogWrite.naver';
  return `${todayN >= 2 ? `<div class="note bad">오늘 이미 ${todayN}편을 발행했어요. 하루 1~2편을 넘기지 않는 게 안전해요.</div>` : ''}
  <div class="me-box"><div class="who me">✍️ 내가 할 일 — 네이버에 직접 올리기 (버튼 하나로 순서대로)</div>
    <div class="muted">① [네이버 글쓰기 열기]로 직접 로그인 → ② 큰 초록 버튼을 누를 때마다 <b>제목 → 본문 → 해시태그</b> 순서로 복사돼요. 하나 복사할 때마다 네이버 칸에 붙여넣으세요 → ③ 주황색 줄 자리에 사진 넣고 줄 지우기 → ④ 직접 발행.</div></div>
  <div class="card">
    <div class="row">
      <a class="btn b" href="${writeUrl}" target="_blank" rel="noopener">① 네이버 글쓰기 열기 ↗</a>
      <button class="b pri big-btn" data-a="cpSeq">② ${['제목 복사', '본문 복사', '해시태그 복사', '처음부터 다시 (제목)'][cpSeq]}</button>
      ${curPhotos.length ? '<button class="b" data-a="dlPhotos">사진 전부 저장</button>' : ''}
    </div>
    <details><summary class="muted">하나씩 복사</summary><div class="row">
      <button class="b sm" data-a="cpTitle">제목</button>
      <button class="b sm" data-a="cpBody">본문 (서식 포함)</button>
      <button class="b sm" data-a="cpPlain">본문 (글자만)</button>
      <button class="b sm" data-a="cpTags">해시태그</button></div></details>
    ${S.settings.aiNote ? '<div class="muted">글 끝에 AI 활용 문구가 붙어요 (규칙·백업에서 끄기).</div>' : ''}
    <h3 style="margin-top:12px">미리 보기</h3>
    <div class="preview"><h2 style="margin-top:0">${esc(p.title)}</h2>${toNaverHtml(p)}<p class="muted">${esc(p.tags)}</p></div>
  </div>
  ${curPhotos.length ? `<div class="card"><h3>사진 순서</h3><div class="photos">${curPhotos.map((ph, k) => `<div class="ph"><img src="${ph.data}" alt=""><div class="in"><b>사진${k + 1}</b><span class="muted">${esc(ph.stage)} ${esc(ph.caption)}</span><button class="b sm" data-a="dlPhoto" data-x="${k}">이 사진 저장</button></div></div>`).join('')}</div></div>` : ''}
  ${cardBox(p)}
  ${shortsBox(p)}
  <div class="me-box"><div class="who me">✍️ 발행 확인</div>
    ${NAVER_CHECKS.map(([k, t]) => fld(t, `posts.${i}.naver.${k}`, { type: 'check' })).join('')}
    ${fld('발행한 글 주소 (선택 — 넣으면 성과 화면에서 바로 열려요)', `posts.${i}.naverUrl`, { type: 'url', ph: 'https://blog.naver.com/...' })}
    <div class="row"><button class="b pri" data-a="markPublished">발행 완료로 기록</button>${p.status === '발행완료' ? '<span class="tag ok">발행 완료</span>' : ''}</div>
  </div>`;
}

/* ───────── 🖼 대표 이미지·카드뉴스 (브라우저 안에서 그림, 무료·키 없음) ───────── */
const cleanLine = t => String(t || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*(?:[-*•□☐✔✅]|\d+[.)])\s*/, '').trim();
function shortPoint(t, max = 40) {
  t = cleanLine(t); const s = (t.match(/^.+?[.!?](?=\s|$)/) || [t])[0].replace(/[.]$/, '');
  if (s.length <= max) return s;
  const cut = s.slice(0, max); const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + '…';
}
function cardsFromBody(p) {
  const out = []; let cur = null;
  for (const l of String(p.body || '').split('\n')) {
    const h = l.match(/^\s*#{1,4}\s*(.+)$/);
    if (h) { cur = { head: cleanLine(h[1]), pts: [] }; out.push(cur); continue; }
    if (!cur || !l.trim() || /^\s*\[사진\s*\d+\]/.test(l) || /^\s*\|/.test(l) || cur.pts.length >= 3) continue;
    const pt = shortPoint(l); if (pt.length >= 4) cur.pts.push(pt);
  }
  return out.filter(c => c.head).slice(0, 7).map(c => [c.head, ...c.pts].join('\n')).join('\n\n');
}
const parseCards = t => String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').map(x => x.trim()).filter(Boolean)).filter(b => b.length).map(b => ({ head: b[0], pts: b.slice(1, 5) }));
function cardNums(p) {
  const allow = allowedNums(p);
  (String(p.body || '').match(/\d+(?:[.,]\d+)*/g) || []).forEach(n => allow.add(normNum(n)));
  const txt = (p.cards || '') + '\n' + (p.thumbText || '');
  return [...new Set((txt.match(/\d+(?:[.,]\d+)*/g) || []).map(normNum))].filter(n => !allow.has(n));
}
function cardBox(p) {
  const i = pIdx();
  if (!(p.cards || '').trim() && (p.body || '').trim()) p.cards = cardsFromBody(p);
  const bad = cardNums(p);
  return `<details class="card" id="cardBox" data-box="cards" ${openBoxes.has('cards') ? 'open' : ''}><summary><b>🖼 대표 이미지·카드뉴스 만들기</b> <span class="muted">(선택 · 무료 · 이 기기 안에서 그림)</span></summary>
    <div class="muted">대표 이미지는 글 첫 사진 자리에, 카드뉴스는 글 끝 정리 자리에 넣으면 좋아요. 그림은 글 내용으로만 만들어요 (AI 그림 아님).</div>
    <div class="grid">
      ${fld('대표 이미지 배경', `posts.${i}.thumbPhoto`, { type: 'select', options: [['0', '사진 없이 색 배경'], ...curPhotos.map((ph, k) => [String(k + 1), `사진${k + 1} — ${ph.stage}${ph.caption ? ' ' + ph.caption : ''}`])] })}
      ${fld('대표 이미지 글자 (비우면 제목)', `posts.${i}.thumbText`, { ph: p.title || '' })}
    </div>
    ${fld('카드뉴스 내용 — 카드 한 장은 빈 줄로 나눠요. 첫 줄 = 소제목, 아래 줄 = 요점 (최대 4줄)', `posts.${i}.cards`, { type: 'area', rows: 10 })}
    ${bad.length ? `<div class="res bad">⛔ 본문·현장 정보에 없는 숫자: ${bad.map(n => `<code>${esc(n)}</code>`).join(' ')} — 카드에서 고치세요.</div>` : ''}
    <div class="row"><button class="b pri" data-a="makeCards">그림 만들기</button><button class="b" data-a="cardsFromBody">본문에서 다시 뽑기</button><button class="b" data-a="dlCards">그림 전부 저장</button></div>
    <div class="photos" id="cardOut"></div>
  </details>`;
}
const CFONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
function wrapText(ctx, text, maxW) {
  const out = []; let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const tryL = line ? line + ' ' + word : word;
    if (ctx.measureText(tryL).width <= maxW) { line = tryL; continue; }
    if (line) out.push(line);
    line = '';
    for (const ch of word) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ''; } line += ch; }
  }
  if (line) out.push(line);
  return out;
}
function fitText(ctx, text, maxW, maxLines, big, small, weight = 800) {
  for (let f = big; f >= small; f -= 4) { ctx.font = `${weight} ${f}px ${CFONT}`; const L = wrapText(ctx, text, maxW); if (L.length <= maxLines) return { f, L }; }
  ctx.font = `${weight} ${small}px ${CFONT}`; const L = wrapText(ctx, text, maxW); return { f: small, L: L.slice(0, maxLines) };
}
const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
async function drawThumb(p) {
  const W = 1080, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'); const b = bizOf(p.bizId);
  const ph = curPhotos[+(p.thumbPhoto || 0) - 1];
  if (ph) {
    const im = await loadImg(ph.data); const s = Math.max(W / im.width, W / im.height);
    x.drawImage(im, (W - im.width * s) / 2, (W - im.height * s) / 2, im.width * s, im.height * s);
    const g = x.createLinearGradient(0, 0, 0, W); g.addColorStop(0, 'rgba(0,0,0,.10)'); g.addColorStop(.45, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,.82)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  } else {
    const g = x.createLinearGradient(0, 0, W, W); g.addColorStop(0, '#0b3d2a'); g.addColorStop(1, '#03a94d'); x.fillStyle = g; x.fillRect(0, 0, W, W);
  }
  x.textBaseline = 'top';
  x.font = `700 40px ${CFONT}`; const tag = b.name + (p.service ? ' · ' + p.service : ''); const tw = x.measureText(tag).width;
  x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.roundRect ? x.roundRect(70, 70, tw + 56, 72, 36) : x.rect(70, 70, tw + 56, 72); x.fill();
  x.fillStyle = '#0b3d2a'; x.fillText(tag, 98, 86);
  const { f, L } = fitText(x, (p.thumbText || p.title || '').trim(), W - 160, 4, 96, 56);
  const lh = f * 1.3; let y = W - 110 - lh * L.length;
  x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12;
  L.forEach(l => { x.fillText(l, 80, y); y += lh; });
  x.shadowBlur = 0; x.fillStyle = '#2fd07a'; x.fillRect(80, W - 92, 120, 10);
  return c;
}
function drawCard(card, k, n, p) {
  const W = 1080, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'); const b = bizOf(p.bizId);
  x.fillStyle = '#f7faf8'; x.fillRect(0, 0, W, W); x.fillStyle = '#03a94d'; x.fillRect(0, 0, W, 22);
  x.textBaseline = 'top';
  x.font = `700 36px ${CFONT}`; x.fillStyle = '#8a959f'; const pg = `${k}/${n}`; x.fillText(pg, W - 80 - x.measureText(pg).width, 70);
  const H = fitText(x, card.head, W - 160, 3, 76, 52); let y = 150; const hl = H.f * 1.28;
  x.fillStyle = '#1d2329'; H.L.forEach(l => { x.font = `800 ${H.f}px ${CFONT}`; x.fillText(l, 80, y); y += hl; });
  y += 18; x.fillStyle = '#03a94d'; x.fillRect(80, y, 110, 10); y += 64;
  const room = W - 150 - y; let f = 56, blocks;
  for (; f >= 34; f -= 2) {
    x.font = `600 ${f}px ${CFONT}`; blocks = card.pts.map(t => wrapText(x, t, W - 250));
    const h = blocks.reduce((a, L) => a + L.length * f * 1.45 + f * 0.7, 0); if (h <= room) break;
  }
  card.pts.forEach((t, j) => {
    x.fillStyle = '#03a94d'; x.beginPath(); x.arc(104, y + f * 0.62, f * 0.52, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = `800 ${Math.round(f * 0.62)}px ${CFONT}`; const nn = String(j + 1); x.fillText(nn, 104 - x.measureText(nn).width / 2, y + f * 0.62 - f * 0.36);
    x.fillStyle = '#2b333b'; x.font = `600 ${f}px ${CFONT}`;
    (blocks[j] || []).forEach(l => { x.fillText(l, 160, y); y += f * 1.45; }); y += f * 0.7;
  });
  x.fillStyle = '#e3e9e6'; x.fillRect(80, W - 130, W - 160, 2);
  x.font = `700 34px ${CFONT}`; x.fillStyle = '#5d6873'; x.fillText(b.name, 80, W - 100);
  const kw = (p.site?.keyword || '').trim(); if (kw) { x.fillStyle = '#03a94d'; x.fillText('#' + kw.replace(/\s+/g, ''), W - 80 - x.measureText('#' + kw.replace(/\s+/g, '')).width, W - 100); }
  return c;
}
let cardImgs = [];
async function makeCards(p) {
  const cards = parseCards(p.cards); const out = [];
  out.push({ name: '대표', c: await drawThumb(p) });
  cards.forEach((cd, k) => out.push({ name: '카드' + pad(k + 1), c: drawCard(cd, k + 1, cards.length, p) }));
  const base = `${(p.site?.date || today()).replace(/-/g, '')}_${(p.site?.keyword || p.service || '글').replace(/\s+/g, '')}`;
  cardImgs = out.map(o => ({ name: `${base}_${o.name}.jpg`, data: o.c.toDataURL('image/jpeg', 0.9) }));
  const box = $('#cardOut'); if (box) box.innerHTML = cardImgs.map((o, k) => `<div class="ph"><img src="${o.data}" alt="${esc(o.name)}" style="height:auto;aspect-ratio:1"><div class="in"><b>${k ? '카드 ' + k : '대표 이미지'}</b><button class="b sm" data-a="dlCard" data-x="${k}">이 그림 저장</button></div></div>`).join('');
  return cardImgs.length;
}

/* ───────── 🎬 쇼츠메이커로 넘기기 (집 PC 쇼츠메이커 화면에 주제·요점을 채워 엶) ───────── */
function shortsExtraOf(p) {
  const b = bizOf(p.bizId); const pts = parseCards(p.cards || cardsFromBody(p));
  let s = '내 블로그 글 요점만 써라. 검색해서 다른 사실·숫자를 덧붙이지 마라.\n' + pts.map(c => '- ' + c.head + (c.pts[0] ? ': ' + c.pts[0] : '')).join('\n');
  const tail = `\n마지막에 '${b.name}' 이름을 한 번 넣기.`;
  if (s.length + tail.length > 500) s = s.slice(0, 500 - tail.length - 1).replace(/\n[^\n]*$/, '');
  return s + tail;
}
function shortsBox(p) {
  const i = pIdx();
  if (!(p.shortTopic || '').trim()) p.shortTopic = (p.title || p.site?.keyword || '').slice(0, 200);
  if (!(p.shortExtra || '').trim() && (p.body || '').trim()) p.shortExtra = shortsExtraOf(p);
  const url = SHORTS_URL + '#t=' + encodeURIComponent(p.shortTopic || '') + '&x=' + encodeURIComponent(p.shortExtra || '');
  return `<details class="card" data-box="shorts" ${openBoxes.has('shorts') ? 'open' : ''}><summary><b>🎬 이 글로 쇼츠 만들기</b> <span class="muted">(쇼츠메이커로 넘기기)</span></summary>
    <div class="muted">주제와 글 요점을 쇼츠메이커 주문 칸에 채워서 열어요. 쇼츠메이커는 <b>집 PC에서 '화면열기_PC.bat'을 켠 뒤</b>에만 열려요. 폰에서는 [주제 복사]·[추가 요청 복사]로 옮기세요.</div>
    ${fld('주제 (200자까지)', `posts.${i}.shortTopic`)}
    ${fld('추가 요청 (500자까지)', `posts.${i}.shortExtra`, { type: 'area', rows: 6, count: 1 })}
    <div class="row">${/Android|iPhone|iPad/i.test(navigator.userAgent) ? '' : `<a class="btn b pri" id="shortsLink" href="${esc(url)}" target="_blank" rel="noopener">쇼츠메이커에 채워서 열기 ↗</a>`}
      <button class="b" data-a="cpShortTopic">주제 복사</button><button class="b" data-a="cpShortExtra">추가 요청 복사</button><button class="b sm" data-a="shortsReset">글에서 다시 뽑기</button></div>
  </details>`;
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
  if (p.kind === '정보') {
    const L = [['주제 키워드', s.keyword], ['서비스', p.service], ['지역', s.region], ['내 비용 기준(확인된 것)', s.size], ['내가 아는 사실·팁', s.detail], ['고객이 자주 묻는 것', s.customer], ['글 종류', `정보 글 · ${styleOf(p)}`]];
    return '[주제 정보 — 여기 적힌 사실과 숫자만 쓸 수 있음. 없는 비용·시간·경력은 지어내지 말 것]\n' + L.filter(x => x[1] && String(x[1]).trim()).map(x => `- ${x[0]}: ${String(x[1]).trim()}`).join('\n') + refBlock(p);
  }
  const L = [['작업 날짜', s.date], ['지역', s.region], ['아파트·건물', s.apt], ['서비스', p.service], ['작업 종류', s.work], ['크기·규격', s.size], ['벽면·설치 환경', s.wall], ['한 작업', s.detail], ['작업 시간(실제)', s.duration], ['특이사항', s.note], ['고객이 한 말(실제)', s.customer], ['메인 키워드', s.keyword], ['글 종류', `시공 후기 · ${styleOf(p)}`]];
  return '[현장 정보 — 실제 사실. 여기 없는 내용은 지어내지 말 것]\n' + L.filter(x => x[1] && String(x[1]).trim()).map(x => `- ${x[0]}: ${String(x[1]).trim()}`).join('\n') + refBlock(p);
}
function refBlock(p) {
  const r = (p.site?.ref || '').trim();
  return r ? `\n\n[내 업체 페이지에서 가져온 사실${p.srcUrl ? ' (' + p.srcUrl + ')' : ''} — 업체 소개·서비스 설명에만 쓰고, 이 현장에서 한 일처럼 쓰지 말 것]\n${r}` : '';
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
${p ? (p.kind === '정보' ? '- 정보성 글: 전화번호·홍보 문구는 넣지 않는다.' : `- 시공 후기: 실제 이 현장 이야기. 문의 안내(전화 ${b.phone})는 끝에 한 번.`) + `\n- 글 성격 「${styleOf(p)}」: ${STYLES[styleOf(p)][1]}` : ''}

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
  write() {
    const p = curPost; const b = bizOf(p.bizId); const kw = (p.site?.keyword || '').trim();
    const info = p.kind === '정보';
    return `너는 네이버 블로그 SEO 작가다. "${kw}" 키워드로 네이버 블로그용 SEO 최적화 원고를 써 줘.
아래 [나만의 글쓰기 안내서]와 [내가 직접 쓴 글]의 말투로, 내가 직접 고객에게 설명하듯 써라. 일반적인 AI 블로그 말투는 쓰지 마라.

한 번에 아래 5가지를 만들어라.
1. SEO 최적화 블로그 제목 추천 5개 — 메인 키워드 "${kw}"를 맨 앞에, 25~40자, 키워드는 제목에 한 번만.${info ? ' 비용·방법·주의사항·비교·체크리스트처럼 검색하는 사람의 궁금증이 드러나게.' : ' 이 현장만의 구체 정보(지역·아파트명·크기·소재 등)를 넣기.'} 낚시성·과장 제목 금지.
2. 핵심 키워드 및 연관 키워드 분석 — 메인 키워드는 "${kw}" 그대로. 연관 키워드 5~8개, 고객이 실제로 칠 만한 질문형 검색어 3~5개, 각 키워드를 제목·첫 3줄·소제목·본문 중 어디에 넣었는지. 검색량·문서 수 숫자는 쓰지 마라(모르는 숫자다).
3. 검색 노출을 고려한 글 구성 — 소제목 4~7개(질문형 1~2개 포함). 소제목마다 들어갈 내용 한 줄${curPhotos.length ? '과 사진 번호' : ''}.
4. 도입부부터 결론까지 블로그 원고 — 1번 제목 중 가장 좋은 것으로. 도입부(검색한 사람의 고민 + 이 글에서 얻을 것) → 본문(소제목별) → 결론(핵심 정리) → 맨 끝 Q&A 2개${info ? '' : ' → 문의 안내 한 번'}.
   - 고객 후기(필수): 본문 중간이나 결론 근처에 고객 후기 1~2줄. ${info ? "아래 정보에 실제 고객이 한 말이 있으면 그것만" : "아래 [현장 정보]의 '고객이 한 말(실제)'에 있는 말만"} 그대로 쓴다(바꾸거나 지어내지 않음). 없으면 그 자리에 '[고객 후기: 들은 말 1~2줄 넣기]'를 그대로 남긴다.
   - Q&A(필수): 결론 다음, 글 마지막 부분에 '## 자주 묻는 질문' 소제목을 두고 Q. / A. 2개. 고객이 실제로 물을 만한 질문으로, 답은 이 글과 아래 정보 범위 안에서만.
5. 해시태그 추천 8~10개 — 본문과 관계있는 것만.

반드시 아래 형식 그대로 답하라. 대괄호 제목 줄([제목 추천] 등)은 글자 하나도 바꾸지 마라. 형식 밖의 인사말·설명 금지.

[제목 추천]
1. 
2. 
3. 
4. 
5. 

[키워드 분석]
메인 키워드: ${kw}
연관 키워드: 
질문형 검색어: 
넣은 위치: 

[글 구성]
1. 소제목 — 들어갈 내용

[원고]
제목: 
본문:
(소제목 줄은 ## 로 시작.${curPhotos.length ? ' 사진 자리는 [사진1]처럼 한 줄에 하나만, 사진 목록의 모든 사진을 순서대로 한 번씩.' : ' 사진 자리 표시는 넣지 마라.'} 강조: 소제목마다 가장 중요한 문장 1개를 문장 전체로 **굵게**(크고 색 있는 글자가 됨, 2개 이상 금지). 꼭 알아둘 것은 '💡 ', 주의할 것은 '⚠️ '로 시작하는 한 줄. 문단은 짧게. Q&A는 'Q. 질문' 줄 다음에 'A. 답' 줄.)

[해시태그]
#태그 #태그

[확인 필요]
(사실 확인이 필요한 부분 목록, 없으면 '없음')

${rulesBlock(b, p)}
- 비용·가격·시간 숫자는 아래 정보에 있는 것만 쓴다. 없으면 "현장 상황(크기·벽 재질·거리)에 따라 달라요"처럼 숫자 없이 설명하고, 문의로 이어지게 한다.

${guideBlock(b.id)}

${skillBlock(b.id, p.service)}

${bizBlock(b)}

${siteBlock(p)}

${photoBlock()}

${factsBlock()}

[말투 참고용 — 내가 직접 쓴 글. 문장 복사 금지]
${origBlock(b.id)}`;
  },
  fromUrl() {
    const p = curPost; const u = (p.srcUrl || '').trim(); const tx = (p.srcText || '').trim();
    return `${u ? `아래 [주소]의 페이지를 직접 열어 읽고${tx ? ', 못 열면 아래 [페이지 글]을 읽고' : ''}` : '아래 [페이지 글]을 읽고'}, 그 페이지에 실제로 적힌 사실만 정리해 줘.
이 정보는 내 업체(${bizOf(p.bizId).name}) 블로그 글 "${(p.site?.keyword || p.service || '').trim()}"의 재료로 쓴다.

조건:
- 페이지에 없는 내용은 쓰지 마라. 추측·일반 상식 덧붙이기 금지.
- 가격·시간·개수 같은 숫자는 페이지에 적힌 그대로만. 없으면 '없음'.
- 페이지 문장을 그대로 옮기지 말고 짧은 사실로.
- 경력 연수·A/S 기간·시공 건수는 적지 마라.
${u && !tx ? '- 주소를 열 수 없으면 다른 말 없이 "못 읽음" 한 줄만 답하라.\n' : ''}- 아래 형식 그대로. 앞뒤 인사말 금지.

[업체]
이름:
지역:
서비스:
[비용]
-
[사실·팁]
-
[자주 묻는 것]
-
${u ? `\n[주소]\n${u}\n` : ''}${tx ? `\n[페이지 글]\n${tx.slice(0, 12000)}` : ''}`;
  },
  kwgen() {
    const K = S.kw; const b = bizOf(K.bizId);
    return `너는 네이버 블로그 키워드 분석가다. 씨앗 단어 "${K.seed}"로 내 업체 블로그에 쓸 검색 키워드 후보 50개를 뽑아 줘.

조건:
- 실제 고객이 네이버에 칠 만한 말로. 띄어쓰기·줄임말(티비/TV, 벽걸이tv)도 사람들이 쓰는 대로 섞기.
- 분류를 고르게: 지역(${b.area || '대구·경북'} 구·시 이름 포함) / 비용 / 방법 / 비교 / 문제 해결 / 질문형 / 후기. 두 단어짜리 큰 키워드와 세 단어 이상 장기 키워드를 섞기.
- 내 업체 서비스(${services(b).join(', ')})와 관계있는 것만.
- 검색량·문서 수·점수 같은 숫자는 절대 쓰지 마라. 숫자는 프로그램이 네이버 키워드도구 자료로 따로 계산한다.
- 형식: 한 줄에 하나, "번호. 키워드 | 분류" — 50줄만. 앞뒤 설명·인사말 금지.`;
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
const unBold = t => String(t || '').replace(/\*\*\s*(제목|본문|태그|해시\s*태그|확인\s*필요)\s*[:：]\s*\*\*/g, '$1:');
function splitDraftOld(t) {
  t = unBold(t);
  const out = { title: '', body: '', tags: '', needs: '' };
  const tm = t.match(/^\s*\**\s*제목\s*\**\s*[:：]\s*(.+)$/m); if (tm) out.title = tm[1].replace(/\*+/g, '').trim();
  const tg = t.match(/^\s*\**\s*(?:태그|해시태그)\s*\**\s*[:：]\s*(.+)$/m); if (tg) out.tags = tg[1].trim();
  const nd = t.match(/^\s*\**\s*확인\s*필요\s*\**\s*[:：]\s*([\s\S]*)$/m); if (nd) out.needs = nd[1].trim();
  let body = t;
  const bm = t.match(/^\s*\**\s*본문\s*\**\s*[:：]?\s*$/m);
  if (bm) body = t.slice(bm.index + bm[0].length);
  else if (tm) body = t.slice(tm.index + tm[0].length);
  const cut = body.search(/^\s*\**\s*(태그|해시태그|확인\s*필요)\s*\**\s*[:：]/m);
  if (cut >= 0) body = body.slice(0, cut);
  out.body = body.replace(/^\s*---+\s*$/gm, '').trim();
  return out;
}
/* 클로드 답(5칸 형식)을 제목 후보·키워드·구성·본문·태그로 나누기. 머리 줄이 조금 달라도(##, **, 번호) 읽음 */
const SEC = [['titles', /제목\s*추천/], ['kw', /키워드(\s*분석)?/], ['outline', /글\s*구성/], ['draft', /원고/], ['tags', /해시\s*태그/], ['needs', /확인\s*필요/]];
function splitDraft(t) {
  t = unBold(String(t || '').replace(/\r/g, ''));
  const L = t.split('\n'); const part = {}; let cur = null;
  for (const line of L) {
    const h = line.match(/^\s*(?:#{1,4}\s*)?(?:\*\*)?\s*(?:\d+[.)]\s*)?(?:SEO\s*최적화\s*)?\[?\s*([^\]\[:：*#]{2,22}?)\s*\]?\s*(?:\*\*)?\s*(?:[:：]\s*(.*))?$/);
    let key = null;
    if (h && line.trim().length <= 40) {
      const name = h[1].replace(/\s+/g, ' ').trim();
      for (const [k, re] of SEC) if (re.test(name) && name.replace(new RegExp(re.source, 'g'), '').replace(/블로그|핵심|및|연관|검색\s*노출을?\s*고려한|도입부부터\s*결론까지|추천|SEO|최적화/g, '').trim().length <= 3) { key = k; break; }
      if (key === 'kw' && /^\s*(메인|연관)/.test(line)) key = null;
    }
    if (key && !(cur === 'draft' && key !== 'tags' && key !== 'needs')) { cur = key; part[cur] = part[cur] || []; if (h[2]) part[cur].push(h[2]); continue; }
    if (cur) part[cur].push(line);
  }
  const J = k => (part[k] || []).join('\n').trim();
  if (!part.draft) { const o = splitDraftOld(t); o.titles = []; o.kwText = ''; o.outline = ''; return o; }
  const d = splitDraftOld(J('draft'));
  const titles = J('titles').split('\n').map(x => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\*\*/g, '').replace(/^["“'](.*)["”']$/, '$1').trim()).filter(Boolean).slice(0, 8);
  let tags = J('tags') || d.tags;
  const hs = tags.match(/#[^\s#,]+/g); tags = hs ? hs.join(' ') : tags.split(/[,\n]+/).map(x => x.trim()).filter(Boolean).map(x => '#' + x.replace(/^#/, '').replace(/\s+/g, '')).join(' ');
  return { title: d.title || titles[0] || '', titles, kwText: J('kw'), outline: J('outline'), body: d.body, tags, needs: J('needs') || d.needs };
}
function applySplit(force) {
  const p = curPost; if (!p) return false;
  const r = splitDraft(p.raw || ''); if (!r.body) return false;
  const edited = (p.body || '').trim() && p.body !== p._autoBody;
  if (edited && !force) return false;
  Object.assign(p, r); p._autoBody = r.body; touchPost(); saveNow();
  const box = $('#writeResult'); if (box) { box.innerHTML = writeResult(p); updCounts(); }
  return true;
}

/* ───────── 이벤트 ───────── */
function tagLine(p) { return (p.tags || '').split(/[\s,]+/).filter(Boolean).map(w => w.startsWith('#') ? w : '#' + w).join(' '); }
function touchPost() { if (curPost) curPost.updated = new Date().toISOString(); }
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.ph !== undefined) { // 사진 설명·단계
    const ph = curPhotos[+el.dataset.ph]; if (!ph) return; ph[el.dataset.f] = el.value;
    clearTimeout(ph._t); ph._t = setTimeout(() => { const { _t, ...rest } = ph; DB.put(rest); }, 400);
    if (el.dataset.f === 'stage') drawPhotos();
    return;
  }
  if (el.dataset.kwdoc !== undefined) { S.kw.docs[el.dataset.kwdoc] = el.value; save(); return; }
  const p = el.dataset.b; if (!p) return;
  setPath(S, p, el.type === 'checkbox' ? el.checked : el.value);
  if (p.startsWith('posts.')) touchPost();
  save(); updCounts();
  if (curPost && p === `posts.${pIdx()}.raw`) { clearTimeout(splitT); splitT = setTimeout(() => { if (applySplit(false)) toast('제목·키워드·구성·본문·태그로 나눴어요.'); }, 600); }
  if (view === 'stats') statsTotals();
  if (curPost && /\.short(Topic|Extra)$/.test(p)) { const a = $('#shortsLink'); if (a) a.href = SHORTS_URL + '#t=' + encodeURIComponent(curPost.shortTopic || '') + '&x=' + encodeURIComponent((curPost.shortExtra || '').slice(0, 500)); }
  if (curPost && /\.(cards|thumbText|thumbPhoto)$/.test(p)) cardImgs = [];
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.box; if (k) e.target.open ? openBoxes.add(k) : openBoxes.delete(k); }, true);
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
    newPost() { newPost('시공후기'); },
    newInfo() { newPost('정보'); },
    openPost() { openPost(x); },
    filter() { postFilter = x; render(); },
    delPost: async () => {
      const p = S.posts.find(q => q.id === x); if (!p) return;
      if (!confirm(`"${p.title || '제목 없는 글'}"을(를) 지울까요? 사진도 같이 지워지고 되돌릴 수 없어요.`)) return;
      try { for (const ph of await DB.byPost(x)) await DB.del(ph.id); } catch (err) { }
      S.posts = S.posts.filter(q => q.id !== x); saveNow(); render(); toast('지웠어요.');
    },
    step() { const n = +x; if (n < 1 || n > 4) return; postStep = n; curPost.step = n; save(); render(); scrollTo(0, 0); },
    async copyPrompt() {
      const t = PROMPTS[el.dataset.k]?.(); if (!t) return toast('요청문을 만들 수 없어요.', true);
      const ok = await copyText(t);
      toast(ok ? `요청문을 복사했어요 (${t.length.toLocaleString()}자). 클로드에 붙여넣으세요.` : '복사 실패 — [요청문 미리 보기]에서 직접 복사하세요.', !ok);
    },
    openClaude() { window.open('https://claude.ai/new', '_blank', 'noopener'); },
    // ⚡ 집 PC 클로드로 바로 받기(v1.5.0): 요청문을 ONE LIFE 시트 스크립트(v39)에 맡기고 답을 받아 칸에 넣는다
    async claudeRun() {
      const k = el.dataset.k, stOf = () => $(`[data-cst="${k}"]`);
      const say = (m) => { const st = stOf(); if (st) st.textContent = m; };
      if (claudeJob.busy === k) { claudeJob.stop = true; say('멈추는 중…'); return; }
      if (claudeJob.busy) return toast('다른 칸에서 클로드가 쓰는 중이에요. 끝나면 눌러 주세요.', true);
      const t = PROMPTS[k]?.(); if (!t) return toast('요청문을 만들 수 없어요.', true);
      let cfg; try { cfg = await claudeConn(); } catch (err) { say('⚠️ ' + err.message); A.clConnect(); return; }
      let path = el.dataset.p; const ks = path.split('.'), item = Array.isArray(S[ks[0]]) ? S[ks[0]][+ks[1]] : null; // 기다리는 동안 앞의 글을 지우면 순서가 바뀌므로 글 자체를 기억
      claudeJob.busy = k; claudeJob.stop = false; el.textContent = '⏹ 멈추기 (클로드가 쓰는 중)';
      try {
        const text = await claudeAskWait(cfg, t, '네이버 글쓰기 ' + k, say);
        if (item) { ks[1] = S[ks[0]].indexOf(item); if (ks[1] < 0) throw new Error('기다리는 동안 그 글이 지워져서 답을 넣지 않았어요.'); path = ks.join('.'); if (ks[0] === 'posts') item.updated = new Date().toISOString(); }
        setPath(S, path, text); saveNow();
        const ta = $(`textarea[data-b="${path}"]`);
        if (ta) { ta.value = text; ta.dispatchEvent(new Event('input', { bubbles: true })); }
        say(`✅ 받았어요 (${text.length.toLocaleString()}자). 아래 칸을 확인하고 다음 단계로 가세요.`);
        toast('클로드 답을 칸에 넣었어요.');
      } catch (err) { say('⚠️ ' + err.message + ' — ① 요청문 복사 → ② 클로드 열기로 쓸 수 있어요.'); toast(err.message, true); }
      finally { claudeJob.busy = null; const b = $(`[data-a="claudeRun"][data-k="${k}"]`); if (b) b.textContent = '⚡ 클로드로 바로 받기'; }
    },
    showPrompt() {
      const t = PROMPTS[el.dataset.k]?.() || '';
      $('#modal').innerHTML = `<div class="modal" data-a="bgClose"><div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">요청문 미리 보기 (${t.length.toLocaleString()}자)</h3><button class="b" data-a="closeModal">닫기</button></div><textarea readonly rows="24">${esc(t)}</textarea></div></div>`;
    },
    clConnect() {
      let l = null; try { l = JSON.parse(localStorage.getItem('claudeLink') || 'null'); } catch { }
      $('#modal').innerHTML = `<div class="modal" data-a="bgClose"><div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">🔗 클로드 연결 (이 기기에 한 번만)</h3><button class="b" data-a="closeModal">닫기</button></div>
        <div class="muted" style="margin:8px 0">${l ? '✅ 이 기기는 연결돼 있어요. 다시 넣으면 바뀌어요.' : '이 기기는 아직 연결이 안 돼 있어요.'}</div>
        <ol class="muted" style="padding-left:18px;margin:6px 0"><li>폰의 <b>ONE LIFE</b> 앱 → ⚙️ 설정 → <b>🔗 연결 링크 만들기</b></li><li>📤 보내기로 이 기기에 보내서(예: 카톡 나에게) <b>링크를 열면 끝</b>이에요.</li><li>또는 그 링크를 복사해 아래 칸에 붙여넣고 [연결]을 눌러도 돼요.</li></ol>
        <input id="clIn" placeholder="https://simplevx-ai.github.io/naver-writer/#cl=…" style="width:100%">
        <div class="row" style="margin-top:8px"><button class="b ai" data-a="clSave">연결</button>${l ? '<button class="b" data-a="clForget">이 기기 연결 끊기</button>' : ''}</div>
        <div class="muted" style="font-size:12px;margin-top:6px">한 번 연결하면 이 기기(이 브라우저)가 기억해요. 링크엔 글쓰기 전용 코드만 있어 시트 자료는 못 봐요. 남에게 보내지 마세요.</div></div></div>`;
    },
    clSave() { const ok = clSaveLink($('#clIn')?.value); toast(ok ? '✅ 연결했어요. 이제 ⚡ 바로 받기를 누르세요.' : '링크가 맞지 않아요. ONE LIFE 설정에서 만든 링크 전체를 붙여넣어 주세요.', !ok); if (ok) $('#modal').innerHTML = ''; },
    clForget() { localStorage.removeItem('claudeLink'); toast('이 기기 연결을 끊었어요.'); $('#modal').innerHTML = ''; },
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
    addFact() { factsOpen = true; S.facts.push({ id: uid(), label: '', value: '', unit: '', kind: '작업 기록', source: '', date: today() }); saveNow(); render(); },
    delFact() { if (!confirm('이 숫자를 지울까요?')) return; S.facts.splice(+x, 1); saveNow(); render(); },
    splitDraft() {
      if (!splitDraft(curPost.raw || '').body) return toast('붙여넣은 답에서 본문을 못 찾았어요.', true);
      if ((curPost.body || '').trim() && curPost.body !== curPost._autoBody && !confirm('직접 고친 본문을 새 답으로 바꿀까요?')) return;
      applySplit(true); toast('다시 나눴어요.');
    },
    kwCalc() { render(); scrollTo(0, y); toast('점수를 계산했어요.'); },
    kwClear() { if (!confirm('키워드 후보·검색량·문서 수를 비울까요?')) return; S.kw = { ...S.kw, ai: '', tool: '', docs: {} }; saveNow(); render(); },
    async kwCopyTool() {
      const w = parseAiKw(S.kw.ai).map(r => r.word); if (!w.length) return toast('클로드 후보를 먼저 붙여넣으세요.', true);
      const g = []; for (let k = 0; k < w.length; k += 5) g.push(w.slice(k, k + 5).join('\n'));
      toast((await copyText(g.join('\n\n'))) ? `${w.length}개를 5개씩 묶어 복사했어요. 키워드도구에 한 묶음씩 붙여넣으세요.` : '복사 실패', false);
    },
    kwWrite() { curBiz = S.kw.bizId; newPost(el.dataset.k, x); },
    pickTitle() { curPost.title = (curPost.titles || [])[+x] || curPost.title; touchPost(); saveNow(); const box = $('#writeResult'); if (box) box.innerHTML = writeResult(curPost); updCounts(); },
    async cpSeq() {
      const p = curPost; const k = cpSeq % 3; let ok;
      if (k === 0) ok = await copyText(p.title || '');
      else if (k === 1) ok = await copyHtml(toNaverHtml(p), toPlain(p));
      else ok = await copyText(tagLine(p));
      if (!ok) return toast('복사 실패 — 아래 [하나씩 복사]를 써 보세요.', true);
      toast(['제목 복사 → 네이버 제목 칸에 붙여넣으세요.', '본문 복사 → 네이버 본문에 붙여넣으세요.', '해시태그 복사 → 네이버 태그 칸에 붙여넣으세요.'][k]);
      cpSeq = k + 1; const btn = el; if (btn) btn.textContent = '② ' + ['제목 복사', '본문 복사', '해시태그 복사', '처음부터 다시 (제목)'][cpSeq];
    },
    srcApply() {
      const p = curPost; const r = parseSrc(p.srcRaw);
      if (r.fail) return toast('클로드가 주소를 못 읽었어요. 페이지 글을 복사해 [페이지 글] 칸에 붙여넣고 요청문을 다시 복사하세요.', true);
      const lines = [r.name && '업체 이름: ' + r.name, r.svc && '서비스: ' + r.svc, ...r.cost.map(x => '비용(페이지에 적힌 것): ' + x), ...r.facts, ...r.faq.map(x => '자주 묻는 것: ' + x)].filter(Boolean);
      if (!lines.length) return toast('답에서 [업체]·[사실·팁] 같은 칸을 못 찾았어요. 형식 그대로 받은 답인지 확인하세요.', true);
      p.site = p.site || {}; p.site.ref = lines.join('\n');
      if (!(p.site.region || '').trim() && r.region && !/^없음/.test(r.region)) p.site.region = r.region;
      if (p.kind === '정보' && !(p.site.size || '').trim() && r.cost.length) p.site.size = r.cost.join(' / ');
      if (p.kind === '정보' && !(p.site.customer || '').trim() && r.faq.length) p.site.customer = r.faq.join('\n');
      openBoxes.add('src'); touchPost(); saveNow(); render(); scrollTo(0, y); toast(`사실 ${lines.length}줄을 채웠어요. 틀린 줄은 고치거나 지우세요.`);
    },
    async makeCards() {
      const bad = cardNums(curPost); openBoxes.add('cards');
      if (bad.length) { render(); scrollTo(0, y); return toast(`본문에 없는 숫자(${bad.join(', ')})가 카드에 있어요. 고친 뒤 다시 누르세요.`, true); }
      if (!parseCards(curPost.cards).length && !(curPost.thumbText || curPost.title)) return toast('카드 내용이나 제목이 없어요.', true);
      try { const n = await makeCards(curPost); toast(`그림 ${n}장을 만들었어요. 저장해서 네이버에 사진처럼 넣으세요.`); } catch (err) { toast('그림을 만들지 못했어요.', true); }
    },
    cardsFromBody() { if ((curPost.cards || '').trim() && !confirm('지금 카드 내용을 본문에서 새로 뽑은 것으로 바꿀까요?')) return; curPost.cards = cardsFromBody(curPost); openBoxes.add('cards'); saveNow(); render(); scrollTo(0, y); },
    dlCard() { const o = cardImgs[+x]; if (o) download(o.name, o.data); },
    async dlCards() {
      if (!cardImgs.length) await A.makeCards(); if (!cardImgs.length) return;
      for (const o of cardImgs) { download(o.name, o.data); await new Promise(r => setTimeout(r, 350)); }
      toast(`그림 ${cardImgs.length}장 저장. 브라우저가 "여러 파일 다운로드"를 물으면 허용하세요.`);
    },
    async cpShortTopic() { toast((await copyText(curPost.shortTopic || '')) ? '주제를 복사했어요. 쇼츠메이커 [주제] 칸에 붙여넣으세요.' : '복사 실패', false); },
    async cpShortExtra() { toast((await copyText(curPost.shortExtra || '')) ? '추가 요청을 복사했어요. 쇼츠메이커 [추가 요청] 칸에 붙여넣으세요.' : '복사 실패', false); },
    shortsReset() { curPost.shortTopic = ''; curPost.shortExtra = ''; openBoxes.add('shorts'); saveNow(); render(); scrollTo(0, y); },
    recheck() { render(); scrollTo(0, y); toast('다시 검사했어요.'); },
    okNum() { curPost.okNums = [...new Set([...(curPost.okNums || []), x])]; saveNow(); render(); scrollTo(0, y); },
    markChecked() { curPost.status = '검수완료'; touchPost(); saveNow(); postStep = 4; curPost.step = 4; cpSeq = 0; render(); scrollTo(0, 0); toast('검수 완료 — 이제 네이버에 직접 올리세요.'); },
    async cpTitle() { toast((await copyText(curPost.title || '')) ? '제목을 복사했어요.' : '복사 실패', false); },
    async cpBody() { toast((await copyHtml(toNaverHtml(curPost), toPlain(curPost))) ? '본문을 복사했어요. 네이버 본문 칸에 붙여넣으세요.' : '복사 실패 — [본문 복사(글자만)]을 써 보세요.'); },
    async cpPlain() { toast((await copyText(toPlain(curPost))) ? '글자만 복사했어요.' : '복사 실패'); },
    async cpTags() { toast((await copyText(tagLine(curPost))) ? '해시태그를 복사했어요.' : '복사 실패'); },
    dlPhoto() { const k = +x; download(photoName(curPhotos[k], k), curPhotos[k].data); },
    async dlPhotos() { for (let k = 0; k < curPhotos.length; k++) { download(photoName(curPhotos[k], k), curPhotos[k].data); await new Promise(r => setTimeout(r, 350)); } toast(`사진 ${curPhotos.length}장 저장. 브라우저가 "여러 파일 다운로드"를 물으면 허용하세요.`); },
    async phMove() { const k = +x, d = +el.dataset.d; [curPhotos[k], curPhotos[k + d]] = [curPhotos[k + d], curPhotos[k]]; await savePhotoOrder(); drawPhotos(); },
    async phDel() { if (!confirm(`사진${+x + 1}을 지울까요?`)) return; const ph = curPhotos.splice(+x, 1)[0]; await DB.del(ph.id); await savePhotoOrder(); render(); },
    markPublished() {
      const p = curPost;
      const miss = NAVER_CHECKS.filter(([k]) => !p.naver?.[k]);
      if (miss.length) return toast('발행 확인 체크를 모두 해 주세요.', true);
      if (p.naverUrl && !/^https?:\/\/(m\.)?blog\.naver\.com\//.test(p.naverUrl)) return toast('주소가 네이버 블로그 주소가 아니에요.', true);
      p.status = '발행완료'; p.publishedAt = p.publishedAt || today(); touchPost(); saveNow(); render(); toast('발행 완료로 기록했어요.');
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
