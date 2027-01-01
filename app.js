(function () {
  'use strict';
  const { pools, byId, rank, sure, errNumber, modelOf } = Manual;
  const MODEL = { acs800: 'ACS800', g100: 'G100', md290: 'MD290' };
  const MAKER = { acs800: 'ABB', g100: 'LS ELECTRIC', md290: 'Inovance' };
  const SHORT = { acs800: 'ABB', g100: 'LS', md290: 'Inovance' };
  const PROG = { std: '표준', crane: '크레인 (ACC800)' }; // ACS800은 제어 프로그램에 따라 조치와 파라미터 번호가 다르다
  const SHOWN = { acs800: '패널에 DC OVERVOLT (3210)처럼 영문 이름으로 표시', g100: '키패드에 OCt, OUt처럼 글자로 표시', md290: '패널에 Err02, Err14처럼 표시' };
  const EXAMPLE = { acs800: '예: 감속할 때 과전압', g100: '예: OCT, 과전류', md290: '예: Err14, 감속할 때 과전압' };
  const TYPE = { fault: '고장', warning: '경보', panel: '패널 메시지', symptom: '증상', ref: '참고' };
  const FILTERS = [['all', '전체'], ['fault', '고장'], ['warning', '경보'], ['symptom', '증상'], ['ref', '참고'], ['fav', '즐겨찾기']];
  const BOOK = {
    std: [ACS800_DATA.source, ACS800_DATA.sourceUrl],
    crane: ['ACS800 CraneDrive Control 한글 펌웨어 매뉴얼 3BSE 011179 R1025 (2004-10-26)'],
    hw: ['ABB ACS800-04/04M/U4 Hardware Manual 3AFE64671006 Rev F (2007-06-15), 45~560 kW, 프레임 R7·R8'],
    g100: ['LS ELECTRIC G100 사용설명서 V1.3 (2021-03-30)'],
    md290: ['Inovance MD290 Advanced User Guide 19010321 B01 (영문)'],
  };
  const SAFETY = '전원을 차단하고 10분 이상 기다린 뒤, 직류 전압이 방전된 것을 테스터로 확인하세요.';
  const SAFETY_ACS = '전원을 차단하고, 하드웨어 매뉴얼에 적힌 콘덴서 방전 시간만큼 기다린 뒤 무전압을 확인하세요.';
  const LOAD = '매달린 하중 아래에는 아무도 들어가지 않게 하세요.';
  const RESTART = '운전 지령이 켜져 있으면 리셋하자마자 모터가 돌 수 있으니, 먼저 운전 지령을 끄세요.';
  const RESET = {
    g100: { latch: '원인을 없앤 뒤 키패드의 STOP/RESET 키나 리셋 단자로 해제합니다.', level: '상태가 정상으로 돌아오면 저절로 해제됩니다. 운전 지령이 켜져 있으면 모터가 다시 돌 수 있습니다.', fatal: '전원을 차단하고 충전 표시등이 꺼진 뒤 다시 켜야 해제됩니다.' },
    md290: { '': '원인을 없앤 뒤 패널의 STOP/RES 키, 리셋 단자, 통신 중 하나로 해제합니다.', auto: '전압이 정상으로 돌아오면 저절로 해제됩니다. 운전 지령이 켜져 있으면 모터가 다시 돌 수 있습니다.', power: '리셋 키로는 해제되지 않습니다. 전원을 껐다 켜야 해제됩니다.' },
  };
  const STORE_KEY = 'inverter-web';
  const OLD_KEYS = ['acs800-web', 'g100-md290-web']; // 같은 주소에 있던 이전 앱의 즐겨찾기와 메모를 처음 한 번 가져온다
  const TITLE = 'INVERTER INTEGRATED FAULT APP';
  const $ = (id) => document.getElementById(id);

  // ---- 기기 저장 ----
  function carryOver() {
    const old = OLD_KEYS.map((k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } });
    const list = (key) => old.flatMap((o) => (Array.isArray(o[key]) ? o[key] : []));
    return { fav: list('fav'), recent: list('recent').slice(0, 12), memo: Object.assign({}, ...old.map((o) => o.memo)), prog: old[0].prog };
  }
  function load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY)) || carryOver(); } catch { /* 저장소를 못 쓰면 빈 상태로 시작 */ }
    const ids = (v) => (Array.isArray(v) ? v.filter((id) => byId.has(id)) : []);
    return { fav: ids(saved.fav), recent: ids(saved.recent), memo: saved.memo && typeof saved.memo === 'object' ? saved.memo : {}, model: Object.hasOwn(MODEL, saved.model) ? saved.model : '', prog: saved.prog === 'crane' ? 'crane' : 'std', sound: saved.sound !== false, noInstallTip: saved.noInstallTip === true, added: saved.added === true };
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; } catch { return false; } }

  const state = load();
  let filter = 'all', current = null, listScroll = 0, listening = false, reading = false;

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (value !== null && value !== undefined && value !== false) el.setAttribute(key, value === true ? '' : value);
    }
    el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
    return el;
  }

  // ---- 7세그먼트 표시. 실제 패널과 눈으로 견줄 수 있게 그린다. ----
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgecd', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg', F: 'aefg', G: 'acdef', H: 'bcefg', I: 'bc', L: 'def', M: 'ace', n: 'ceg', O: 'abcdef', P: 'abefg', r: 'eg', t: 'defg', U: 'bcdef', v: 'cde', W: 'bdf', X: 'cfg' };
  const BAR = { a: 'M3 1H13L11 4H5Z', g: 'M4 14L5.5 12.5H10.5L12 14L10.5 15.5H5.5Z', d: 'M5 24H11L13 27H3Z', f: 'M2 2L5 5V11.5L3.5 13L2 11.5Z', b: 'M14 2V11.5L12.5 13L11 11.5V5Z', e: 'M2 16.5L3.5 15L5 16.5V23L2 26Z', c: 'M12.5 15L14 16.5V26L11 23V16.5Z' };
  function panel(text) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${text.length * 18 + 4} 28`); svg.setAttribute('class', 'seg7'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `패널 표시 모양 ${text}`);
    [...text].forEach((ch, i) => {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('transform', `translate(${i * 18 + 4} 0) skewX(-6)`);
      for (const s of SEG[ch] || '') { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BAR[s]); g.append(p); }
      svg.append(g);
    });
    return svg;
  }

  // ---- 읽어 주기 ----
  const ORDER = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째', '열한째', '열두째', '열셋째', '열넷째', '열다섯째'];
  const sentences = (s) => s.split(/(?<=\.)\s+/);
  const coded = (e) => e.type === 'fault' || e.type === 'warning';
  const resetOf = (e) => (e.type === 'fault' ? RESET[e.set][e.reset] : '');
  const isAcs = (e) => modelOf(e) === 'acs800';
  const typeName = (e) => (e.type === 'warning' && isAcs(e) ? '경고' : TYPE[e.type]);
  const isLoad = (e) => e.set === 'crane' && /BRAKE|TORQ|ELECTR SHAFT/.test(e.name);
  const sameCode = (e) => (e.code ? pools.std.filter((x) => x.code === e.code && x.name !== e.name) : []);
  function scriptAcs(e) {
    if (e.type === 'ref') return [`${MODEL.acs800}, ${e.name}.`, ...sentences(e.cause)];
    return [
      `${MODEL.acs800} ${e.set === 'crane' ? '크레인 프로그램' : '표준 프로그램'}, ${e.ko}, ${typeName(e)}입니다.`, ...sentences(e.cause),
      !e.info && `점검 전에 ${SAFETY_ACS}`, !e.info && isLoad(e) && LOAD,
      e.note,
      e.steps.length ? (e.info ? '할 일입니다.' : '점검 순서입니다.') : '매뉴얼에 조치 방법이 적혀 있지 않습니다.',
      ...e.steps.map((s, i) => `${e.steps.length > 1 ? (ORDER[i] || i + 1) + ', ' : ''}${s}.`),
      sameCode(e).length && '같은 코드를 쓰는 다른 항목도 있으니, 패널에 뜬 이름을 확인하세요.',
    ];
  }
  function script(e) {
    if (isAcs(e)) return scriptAcs(e);
    if (e.type === 'ref') return [`${MODEL[e.set]}, ${e.name}.`, ...sentences(e.cause)];
    return [
      coded(e) ? `${MODEL[e.set]}, ${e.name}, ${e.ko}${/(고장|트립|경보)$/.test(e.ko) ? '' : `, ${TYPE[e.type]}`}입니다.` : `${MODEL[e.set]}, ${e.ko}.`,
      ...(coded(e) ? sentences(e.cause) : []),
      `점검 전에 ${SAFETY}`, ...sentences(e.note),
      e.rows.length ? (e.check ? '매뉴얼에 조치 표가 없어, 확인할 것을 정리했습니다.' : '원인과 조치입니다.') : '매뉴얼에 조치 방법이 적혀 있지 않습니다.',
      ...e.rows.map((r, i) => `${e.rows.length > 1 ? (ORDER[i] || i + 1) + ', ' : ''}${r.cause}. 조치는, ${r.action}.`),
      resetOf(e),
    ];
  }
  function paintListen() {
    const b = $('listen');
    if (!b) return;
    b.textContent = reading ? '그만 읽기' : '소리로 듣기';
    b.classList.toggle('on', reading);
  }
  function read(lines) {
    if (!Speech.canSpeak) return;
    reading = true; note('');
    Speech.speak(lines, (ok) => { reading = false; paintListen(); if (!ok) note('소리로 읽지 못했습니다. 화면의 내용을 보세요.'); });
    paintListen();
  }
  function hush() { if (reading) { reading = false; Speech.hush(); paintListen(); } }
  function note(text) { $('mic-status').textContent = text; $('mic-status').hidden = !text; }

  // ---- 목록 ----
  const poolKey = (m = state.model) => (m === 'acs800' ? state.prog : m);
  const where = () => (state.model === 'acs800' ? `ACS800 ${PROG[state.prog]}` : MODEL[state.model]);
  function row(e) {
    return h('li', null,
      h('a', { class: isAcs(e) ? 'row acs' : 'row', href: `#${e.id}`, 'aria-current': e.id === current ? 'true' : null },
        h('span', { class: 'name' }, e.name),
        isAcs(e)
          ? [h('span', { class: 'code' }, e.code), h('span', { class: 'ko' }, e.ko || (e.set === 'hw' ? '하드웨어 매뉴얼' : '크레인 매뉴얼')), h('span', { class: `type ${e.type}` }, typeName(e))]
          : [h('span', { class: `type ${e.type}` }, TYPE[e.type]), e.ko && h('span', { class: 'ko' }, e.ko)]));
  }
  const allowed = (e) => filter === 'all' || (filter === 'fav' ? state.fav.includes(e.id) : e.type === filter || (filter === 'warning' && e.type === 'panel'));

  function chooser() {
    return h('div', { class: 'choose' }, h('h2', null, '인버터 기종을 고르세요'), h('p', null, '기종이 다르면 코드와 조치가 다릅니다. 인버터 명판에서 확인하세요.'),
      Object.keys(MODEL).map((m) => h('button', { type: 'button', 'data-model': m, onclick: () => setModel(m) }, h('strong', null, MODEL[m]), h('span', null, MAKER[m]), h('span', null, SHOWN[m]))));
  }
  function emptyHelp(query) {
    // 다른 기종에 똑같은 코드나 이름이 있으면 알려 준다. ACS800은 프로그램까지 맞춰 연다.
    const others = Object.keys(MODEL).filter((m) => m !== state.model).flatMap((m) => {
      const key = (m === 'acs800' ? [state.prog, state.prog === 'std' ? 'crane' : 'std'] : [m]).find((k) => rank(k, query).some((r) => r.s >= 90));
      return key ? [[m, key]] : [];
    });
    const num = errNumber(query);
    const hint = state.model === 'acs800' ? (state.prog === 'crane' && /\d{4}/.test(query) ? '크레인 매뉴얼에는 4자리 코드가 없습니다. 패널에 뜬 이름으로 찾아 보세요.' : '패널에 뜬 이름이나 4자리 코드만 짧게 넣어 보세요.')
      : state.model === 'g100' && num !== null ? 'G100은 숫자 코드를 쓰지 않습니다. 키패드에 뜬 글자(OCT, OVT 등)로 찾으세요.'
      : state.model === 'md290' && num !== null ? `MD290 매뉴얼에 없는 번호입니다(Err${String(num).padStart(2, '0')}). 패널의 번호를 다시 확인하세요.`
        : '패널에 뜬 코드나 이름만 짧게 넣어 보세요.';
    return [h('h2', null, `${where()}에는 맞는 항목이 없습니다`), h('p', null, hint),
      others.map(([m, key]) => h('button', { type: 'button', class: 'other-prog', onclick: () => { if (m === 'acs800') state.prog = key; setModel(m); } }, `${MAKER[m]} ${MODEL[m]}에는 있습니다. 인버터가 이 기종이면 눌러서 바꾸세요.`))];
  }

  function renderList() {
    const m = state.model, key = poolKey();
    for (const b of $('progs').children) b.setAttribute('aria-pressed', String(b.dataset.model === m));
    for (const id of ['find', 'filter-bar']) $(id).hidden = !m;
    document.body.classList.toggle('unset', !m);
    $('subs').hidden = m !== 'acs800';
    for (const b of $('subs').children) b.setAttribute('aria-pressed', String(b.dataset.prog === state.prog));
    if (!m) { $('recent').hidden = $('tips').hidden = true; $('results').replaceChildren(chooser()); return; }

    const query = $('q').value;
    const searching = query.trim() !== '';
    const every = searching ? rank(key, query).map((r) => r.e) : pools[key];
    const found = every.filter(allowed);
    $('q').placeholder = EXAMPLE[m];
    $('q-label').textContent = `${MODEL[m]} 코드, 이름, 증상`;
    $('clear').hidden = !query;
    $('tips').hidden = searching;
    $('count').textContent = searching ? `${where()}에서 ${found.length}개 찾음` : `${where()} ${found.length}개`;
    for (const b of $('filters').children) { b.setAttribute('aria-pressed', String(b.dataset.filter === filter)); b.hidden = ['warning', 'symptom'].includes(b.dataset.filter) && !pools[key].some((e) => e.type === b.dataset.filter); if (b.dataset.filter === 'warning') b.textContent = m === 'acs800' ? '경고' : '경보'; }

    const recent = state.recent.filter((id) => pools[key].includes(byId.get(id)));
    const showRecent = !searching && filter === 'all' && recent.length > 0;
    $('recent').hidden = !showRecent;
    if (showRecent) $('recent').replaceChildren(h('h2', null, '최근 조회'), h('ul', null, recent.map((id) => h('li', null, h('a', { href: `#${id}` }, byId.get(id).name)))));

    const out = [];
    if (!found.length) {
      out.push(h('div', { class: 'empty' },
        filter === 'fav' && !searching
          ? [h('h2', null, '즐겨찾기가 비어 있습니다'), h('p', null, `자주 보는 ${MODEL[m]} 고장을 열고 ‘즐겨찾기에 추가’를 누르세요.`)]
          : every.length
            ? [h('h2', null, '이 종류에는 없습니다'), h('p', null, `전체에서는 ${every.length}개를 찾았습니다. 위에서 ‘전체’를 누르세요.`)]
            : emptyHelp(query)));
    } else if (searching || filter !== 'all') {
      out.push(h('ul', { class: 'rows' }, found.map(row)));
    } else {
      for (const type of Object.keys(TYPE)) {
        const list = found.filter((e) => e.type === type);
        if (list.length) out.push(h('h2', { class: 'group' }, typeName(list[0])), h('ul', { class: 'rows' }, list.map(row)));
      }
    }
    if (m === 'acs800' && searching) {
      const other = state.prog === 'std' ? 'crane' : 'std';
      const more = rank(other, query).filter((r) => r.e.set !== 'hw').length;
      if (more) out.push(h('button', { type: 'button', class: 'other-prog', onclick: () => setProg(other) }, `${PROG[other]} 프로그램에서 ${more}개 보기. 프로그램이 다르면 조치와 파라미터 번호가 다릅니다.`));
    }
    $('results').replaceChildren(...out);
  }
  function setProg(p) {
    state.prog = p; save(); hush(); note('');
    if (current && !pools[p].includes(byId.get(current))) leave();
    renderList();
  }
  function setModel(m) {
    state.model = m; save(); hush(); note('');
    if (filter === 'warning' || filter === 'symptom') filter = 'all';
    if (current && modelOf(byId.get(current)) !== m) leave();
    renderList(); window.scrollTo(0, 0);
  }

  // 찾기를 마쳤을 때: 답이 분명하면 바로 열어 읽고, 아니면 고르게 한다.
  function submit() {
    const query = $('q').value.trim();
    $('q').blur();
    if (!query || !state.model) return;
    hush(); note('');
    if (filter !== 'all') { filter = 'all'; renderList(); }
    const ranked = rank(poolKey(), query);
    const hit = sure(ranked);
    if (hit) { go(hit.id); if (state.sound) read(script(hit)); return; }
    window.scrollTo(0, 0);
    if (!state.sound) return;
    if (!ranked.length) { read([`${where()}에서 맞는 항목을 찾지 못했습니다. 화면의 안내를 보세요.`]); return; }
    const names = [...new Set(ranked.map(({ e }) => (coded(e) && !isAcs(e) ? `${e.name}, ${e.ko}` : e.ko || e.name)))];
    read([names.length > 3 ? '비슷한 항목이 여러 개입니다. 위에서 세 개만 읽겠습니다.' : `비슷한 항목이 ${names.length}개입니다.`, ...names.slice(0, 3).map((n, i) => `${ORDER[i]}, ${n}.`), '화면에서 맞는 것을 누르세요.']);
  }

  // ---- 상세 ----
  function renderDetail() {
    const e = byId.get(current);
    if (!e) {
      $('detail').replaceChildren(h('div', { class: 'empty' }, h('h2', null, '목록에서 고장이나 증상을 고르세요'), h('p', null, '패널에 뜬 코드를 검색창에 넣으면 빨리 찾을 수 있습니다.')));
      return;
    }
    const ref = e.type === 'ref';
    const twin = coded(e) && pools[e.set].find((x) => x.name === e.name && x.type !== e.type && coded(x));
    const fav = h('button', { type: 'button', onclick: () => {
      state.fav = state.fav.includes(e.id) ? state.fav.filter((id) => id !== e.id) : [...state.fav, e.id];
      save(); paintFav(); renderList();
    } });
    function paintFav() { const on = state.fav.includes(e.id); fav.setAttribute('aria-pressed', String(on)); fav.textContent = on ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기에 추가'; }
    paintFav();

    const memoHint = h('p', { class: 'hint', role: 'status' }, '이 기기에만 저장됩니다.');
    const memo = h('textarea', { id: 'memo', placeholder: '예: 3호기, 냉각팬 교체 후 정상', oninput: () => {
      if (memo.value.trim()) state.memo[e.id] = memo.value; else delete state.memo[e.id];
      const ok = save();
      memoHint.textContent = ok ? '저장했습니다. 이 기기에만 저장됩니다.' : '저장하지 못했습니다. 브라우저의 저장 공간이나 비공개 모드를 확인하세요.';
      memoHint.classList.toggle('bad', !ok);
    } });
    memo.value = state.memo[e.id] || '';

    const top = (status, shown) => h('div', { class: 'readout' },
      h('div', { class: 'bar' }, h('button', { type: 'button', class: 'back', onclick: toList }, '‹ 목록으로'), fav),
      h('div', { class: `lcd display ${e.type}` }, h('span', { class: 'status' }, status), shown),
      Speech.canSpeak && h('button', { type: 'button', id: 'listen', class: 'listen', onclick: () => { if (reading) hush(); else read(script(e)); } }));
    const memoBox = [h('h3', null, h('label', { for: 'memo' }, '현장 메모')), memo, memoHint];
    if (isAcs(e)) { $('detail').replaceChildren(...detailAcs(e, top, memoBox)); paintListen(); return; }

    const facts = [['기종', `${MAKER[e.set]} ${MODEL[e.set]}`], ['매뉴얼 명칭', e.en], ['파라미터', e.params.join(', ')], ['매뉴얼 쪽', e.page]].filter(([, v]) => v);
    const reset = resetOf(e);
    const added = !ref || e.note;

    $('detail').replaceChildren(
      top(`${MAKER[e.set]} ${MODEL[e.set]}`, e.seg ? h('span', { class: 'panels' }, [e.seg, ...e.also].map(panel)) : h('span', { class: 'shown' }, e.name)),
      h('div', { class: 'body' },
        h('h2', null, coded(e) ? `${e.name} ${e.ko}` : ref ? e.name : e.ko),
        h('p', { class: `kind type ${e.type}` }, `${MODEL[e.set]} ${TYPE[e.type]}`),
        ref ? sentences(e.cause).map((s) => h('p', { class: 'sayline' }, s)) : h('p', null, e.cause),
        twin && h('a', { class: 'other', href: `#${twin.id}` }, `같은 표시의 ${TYPE[twin.type]} 보기`),
        e.see && h('a', { class: 'other', href: `#${e.see}` }, `${byId.get(e.see).name} ${byId.get(e.see).ko} 보기`),
        !ref && h('div', { class: 'safety' }, h('h3', null, '점검 전 안전 확인'), h('p', null, `${SAFETY} 전기 작업은 자격이 있는 사람만 할 수 있습니다.`)),
        !ref && [h('h3', null, e.check ? '확인할 것' : '원인과 조치'),
          e.check && h('p', { class: 'hint lead' }, '매뉴얼에 조치 표가 없는 항목입니다. 매뉴얼에 적힌 발생 조건을 바탕으로 정리했습니다.'),
          e.note && h('p', { class: 'note' }, e.note),
          e.rows.length ? h('ol', { class: 'steps' }, e.rows.map((r) => h('li', null, h('span', { class: 'why' }, r.cause), sentences(r.action).map((s) => h('span', { class: 'do' }, s)))))
            : h('p', null, `매뉴얼에 조치 방법이 적혀 있지 않습니다. ${e.set === 'g100' ? '구입처나 LS ELECTRIC 고객 센터' : '대리점이나 Inovance'}에 문의하세요.`)],
        reset && [h('h3', null, '해제 방법'), h('p', null, reset), !/저절로/.test(reset) && h('p', null, RESTART)],
        h('h3', null, '관련 정보'),
        h('dl', { class: 'facts' }, facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
        memoBox,
        h('p', { class: 'source' }, `근거: ${BOOK[e.set][0]}.${e.set === 'md290' ? ' 영문을 한국어로 옮겼습니다.' : ' 내용을 요약했습니다.'}${added ? ' 안전 확인, 해제 방법의 주의 문구, 옆줄이 있는 안내는 앱에서 정리했습니다.' : ''}`)));
    paintListen();
  }

  function detailAcs(e, top, memoBox) {
    const ref = e.type === 'ref';
    const twin = !ref && pools[e.set].find((x) => x.name === e.name && x.type !== e.type);
    const same = sameCode(e);
    const [book, url] = BOOK[e.set];
    const facts = [['기종', 'ABB ACS800'], ['프로그램', e.set === 'hw' ? '' : PROG[e.set]], ['상태 워드', e.word], ['파라미터', e.params.join(', ')], ['매뉴얼', `${e.page}쪽`]].filter(([, v]) => v);
    const added = ref || e.info ? '' : ` 내용을 한국어로 요약했으며, 안전 확인${e.set === 'std' && e.note ? '과 옆줄이 있는 안내는' : '은'} 앱에서 덧붙였습니다.`;
    return [
      top(ref ? `ABB ACS800 ${e.set === 'hw' ? '하드웨어 매뉴얼' : '크레인 매뉴얼'}` : `ABB ACS800 ${{ fault: '** FAULT **', warning: '** WARNING **', panel: 'WARNING' }[e.type]}`,
        h('span', { class: 'shown' }, e.code ? `${e.name} (${e.code})` : e.name)),
      h('div', { class: 'body' },
        !ref && h('h2', null, e.ko),
        !ref && h('p', { class: `kind type ${e.type}` }, `${PROG[e.set]} 프로그램 ${e.info && e.type === 'warning' ? '경고 (진행 상태 알림)' : typeName(e)}`),
        ref ? sentences(e.cause).map((s) => h('p', { class: 'sayline' }, s)) : h('p', null, e.cause),
        twin && h('a', { class: 'other', href: `#${twin.id}` }, `같은 이름의 ${typeName(twin)} 보기`),
        same.length > 0 && [h('h3', null, '같은 코드를 쓰는 다른 항목'), h('ul', { class: 'same' }, same.map((x) => h('li', null, h('a', { href: `#${x.id}` }, `${x.name} ${x.ko} (${typeName(x)})`))))],
        !ref && !e.info && h('div', { class: 'safety' }, h('h3', null, '점검 전 안전 확인'), h('p', null, `${SAFETY_ACS} 전기 작업은 자격이 있는 사람만 할 수 있습니다.${isLoad(e) ? ' ' + LOAD : ''}`)),
        !ref && [h('h3', null, e.info ? '할 일' : '점검 순서'),
          e.note && h('p', { class: 'note' }, e.set === 'crane' ? `매뉴얼 확인 사항: ${e.note}` : e.note),
          e.steps.length ? h('ol', { class: 'steps' }, e.steps.map((s) => h('li', null, s))) : h('p', null, '매뉴얼에 조치 방법이 적혀 있지 않습니다.')],
        e.type === 'fault' && e.set === 'std' && [h('h3', null, '리셋'), h('p', null, '원인을 없앤 뒤 패널의 RESET 키, 디지털 입력, 필드버스 중 하나로 리셋하거나 전원을 잠시 껐다 켭니다.')],
        e.type === 'fault' && e.set === 'crane' && [h('h3', null, '리셋'), h('p', null, '원인을 없앤 뒤 외부 운전장소나 패널의 RESET 키로 리셋하고 다시 기동합니다. 고장 이력은 RESET으로 지워지므로 먼저 적어 두세요.')],
        h('h3', null, '관련 정보'),
        h('dl', { class: 'facts' }, facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
        memoBox,
        h('p', { class: 'source' }, '근거: ', url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, book) : book, '.', added)),
    ];
  }

  // ---- 화면 전환 ----
  // 방문 기록마다 목록에서 몇 단계 들어왔는지 적어 둔다. 그래야 ‘목록으로’가 기록을 되감아, 휴대폰의 뒤로 가기로 닫은 고장이 다시 열리지 않는다.
  let depth = 0, rewind = 0;
  function mark(next) {
    const known = history.state && history.state.depth;
    depth = !next ? 0 : Number.isInteger(known) ? known : current === null && !$('detail').childNodes.length ? 0 : depth + 1;
    try { history.replaceState({ depth }, ''); } catch { /* 막힌 환경에서는 기록 없이 동작 */ }
  }
  function leave() {
    try { history.replaceState({ depth: 0 }, '', location.href.split('#')[0]); } catch { location.hash = ''; }
    route();
  }
  function toList() {
    if (!depth) { leave(); return; }
    history.go(-depth);
    rewind = setTimeout(() => { if (current) leave(); }, 400); // 되감기가 막힌 환경
  }
  function go(id) {
    if (!id) { if (current || location.hash) leave(); return; }
 if (location.hash.slice(1) !== id) location.hash = id; if (current !== (id || null)) route(); }
  function route() {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* 깨진 주소는 목록으로 */ }
    const next = byId.has(id) ? id : null;
    if (next === current && $('detail').childNodes.length) return;
    hush(); clearTimeout(rewind); mark(next);
    if (current === null && next) listScroll = window.scrollY;
    current = next;
    if (next) {
      const { set } = byId.get(next);
      if (set === 'std' || set === 'crane') state.prog = set;
      state.model = modelOf(byId.get(next)); // 공유받은 주소로 바로 열어도 기종이 맞게 표시된다
      state.recent = [next, ...state.recent.filter((x) => x !== next)].slice(0, 12);
      save();
    }
    $('app').classList.toggle('open', !!next);
    document.title = next ? `${MODEL[modelOf(byId.get(next))]} ${byId.get(next).name} | ${TITLE}` : TITLE;
    renderList(); renderDetail();
    if (next) { window.scrollTo(0, 0); $('detail').scrollTop = 0; $('detail').focus({ preventScroll: true }); } else window.scrollTo(0, listScroll);
  }

  // ---- 음성 검색 ----
  function fresh() { hush(); note(''); listScroll = 0; go(''); filter = 'all'; $('q').value = ''; renderList(); window.scrollTo(0, 0); $('browse').scrollTop = 0; }
  const SAY = '말로 찾으려면 키보드의 마이크를 누르고 말한 뒤, 키보드의 ‘검색’을 누르세요.';
  const MIC_FAIL = '말소리를 듣지 못했습니다. 다시 누르거나, 검색창을 누르고 키보드의 마이크를 써 주세요.';
  const MIC_OFF = { 'not-allowed': '마이크가 허용되지 않았습니다. 휴대폰 설정에서 마이크를 허용하거나, 검색창을 누르고 키보드의 마이크를 써 주세요.', 'audio-capture': '마이크를 쓸 수 없습니다. 통화 중이면 끝낸 뒤 다시 눌러 주세요.', network: '음성 검색에는 인터넷이 필요합니다. 검색창에 글자로 넣어 주세요.', start: MIC_FAIL };
  MIC_OFF['service-not-allowed'] = MIC_OFF['not-allowed'];
  const LISTEN_MS = 60000; // 말이 없어도 이 시간까지는 켜 둔다
  let stopped = false; // 사용자가 다시 눌러 껐는지
  // 다른 화면 안에 끼워져 열리면(미리보기) 마이크가 막혀 있는 때가 많다.
  function micBlocked() {
    if (window.top === window) return false;
    const policy = document.permissionsPolicy || document.featurePolicy;
    return !(policy && policy.allowsFeature('microphone'));
  }
  function paintMic() { $('mic').textContent = listening ? '음성 검색 듣는 중' : '음성 검색'; $('mic').classList.toggle('on', listening); $('mic').setAttribute('aria-pressed', String(listening)); }
  function hear(until) {
    Speech.listen({
      text: (t) => { $('q').value = t; renderList(); },
      end: (t, error) => {
        // 휴대폰은 말이 없으면 몇 초 만에 듣기를 끝낸다. 사용자가 끄기 전에는 이어서 듣는다.
        if (!t && !stopped && !MIC_OFF[error] && Date.now() < until) { setTimeout(() => { if (stopped) off(); else hear(until); }, 300); return; }
        off();
        if (t) { $('q').value = t; renderList(); submit(); } else if (!stopped) note(MIC_OFF[error] || MIC_FAIL);
      },
    });
  }
  function off() { listening = false; paintMic(); note(''); }
  $('mic').addEventListener('click', () => {
    if (listening) { stopped = true; Speech.stopListening(); off(); return; }
    fresh();
    // 앱이 직접 듣지 못하는 곳에서는 키보드를 띄워 키보드의 마이크로 말하게 한다. focus는 누른 순간 바로 불러야 키보드가 올라온다.
    const blocked = Speech.canListen && micBlocked();
    if (!Speech.canListen || blocked) { $('say-hint').textContent = (blocked ? '미리보기에서는 마이크가 막혀 있어 키보드를 열었습니다. 실제 앱에서는 바로 들을 수 있습니다. ' : '') + SAY; $('say-hint').hidden = false; $('q').focus(); return; }
    listening = true; stopped = false; paintMic(); note(`${MODEL[state.model]} 코드나 고장 이름을 말씀하세요. 말이 끝나면 찾습니다. 다시 누르면 꺼집니다.`);
    hear(Date.now() + LISTEN_MS);
  });

  // ---- 안내 ----
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const kakao = /KAKAOTALK/i.test(ua);
  let installer = null; // 안드로이드 크롬이 주는 설치 창
  const HOW = ios ? '앱처럼 쓰려면 사파리의 공유 버튼을 누르고 ‘홈 화면에 추가’를 고르세요. 공유 버튼이 안 보이면 점 세 개(…) 메뉴 안에 있습니다.' : '앱처럼 쓰려면 크롬의 점 세 개 메뉴에서 ‘홈 화면에 추가’를 고르세요. 삼성 인터넷은 아래쪽 메뉴에 있습니다.';
  async function install() { const p = installer; installer = null; p.prompt(); const c = await p.userChoice; if (c.outcome === 'accepted') state.added = true; save(); tips(); }
  function tips() {
    $('install').hidden = installed || state.added || kakao || !(ios || android || installer); // 안내만 닫았으면 맨 아래에 남고, 한 번 추가하면 다시 나오지 않는다
    const close = h('button', { type: 'button', onclick: () => { state.noInstallTip = true; save(); tips(); } }, '닫기');
    if (kakao) {
      $('tips').replaceChildren(h('div', { class: 'tip' },
        h('p', null, '카카오톡 안에서 열렸습니다. 음성 검색과 홈 화면 추가는 ', ios ? '사파리' : '크롬', '에서 열어야 잘 됩니다.'),
        h('a', { href: 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href) }, ios ? '사파리로 열기' : '브라우저로 열기')));
    } else if (installed || state.added || state.noInstallTip || !(ios || android || installer)) $('tips').replaceChildren();
    else if (installer) {
      $('tips').replaceChildren(h('div', { class: 'tip' }, h('p', null, '홈 화면에 추가하면 앱처럼 열 수 있습니다.'),
        h('button', { type: 'button', onclick: install }, '홈 화면에 추가'), ' ', close));
    } else {
      $('tips').replaceChildren(h('div', { class: 'tip' },
        h('p', null, HOW), h('button', { type: 'button', onclick: added }, '추가했습니다'), ' ', close));
    }
  }
  window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installer = ev; tips(); });
  window.addEventListener('appinstalled', () => { installer = null; added(); });
  function added() { state.added = true; save(); $('install-how').hidden = true; tips(); }
  if (installed && !state.added) { state.added = true; save(); } // 홈 화면에서 열렸으면 이미 추가한 것이다

  // ---- 시작 ----
  // 제목을 한 줄에 들어가는 가장 큰 크기로 맞춘다. 글꼴 너비가 휴대폰마다 달라 직접 잰다.
  function fitTitle() {
    const t = document.querySelector('h1');
    t.style.fontSize = '60px'; // 넘치게 해 놓고 글자 너비를 잰다
    t.style.fontSize = `${Math.min(27, Math.floor(600 * t.clientWidth / (t.scrollWidth + 1)) / 10)}px`;
  }
  fitTitle(); window.addEventListener('resize', fitTitle);
  const phone = ios || android;
  // 웹앱은 스스로 창을 닫지 못하는 때가 많다. 닫아 보고, 그대로면 휴대폰에서 닫는 방법을 알려 준다.
  const QUIT = ios ? '아이폰은 앱이 스스로 꺼지지 못하게 막습니다. 화면 맨 아래를 위로 쓸어 올리면 닫힙니다. 홈 버튼이 있는 아이폰은 홈 버튼을 누르세요.'
    : android ? '휴대폰이 앱 스스로 꺼지는 것을 막았습니다. 휴대폰의 뒤로 가기를 누르면 닫힙니다.' : '브라우저의 탭이나 창을 닫으면 됩니다.';
  $('quit').addEventListener('click', () => {
    $('quit').classList.add('pressed'); setTimeout(() => $('quit').classList.remove('pressed'), 700); // 살짝 눌러도 색이 바뀐 것이 보이게
    hush(); window.close();
    setTimeout(() => { $('quit-how').textContent = QUIT; $('quit-how').hidden = false; }, 300);
  });
  $('install').addEventListener('click', () => { if (installer) install(); else { $('install-how').replaceChildren(HOW, ' ', h('button', { type: 'button', onclick: added }, '추가했습니다')); $('install-how').hidden = false; } });
  $('filters').append(...FILTERS.map(([key, label]) => h('button', { type: 'button', 'data-filter': key, onclick: () => { filter = key; renderList(); } }, label)));
  $('progs').append(...Object.entries(MODEL).map(([key, label]) => h('button', { type: 'button', 'data-model': key, onclick: () => setModel(key) }, h('strong', null, label), ' ', h('span', null, SHORT[key]))));
  $('subs').append(...Object.entries(PROG).map(([key, label]) => h('button', { type: 'button', 'data-prog': key, onclick: () => setProg(key) }, label.split(' ')[0])));
  $('q').addEventListener('input', () => { hush(); note(''); renderList(); window.scrollTo(0, 0); $('browse').scrollTop = 0; });
  $('q').addEventListener('focus', () => { if (phone) { document.body.classList.add('typing'); $('say-hint').hidden = false; } });
  // 안내를 바로 숨기면 목록이 밀려 올라가 방금 누른 항목이 열리지 않는다. 누르기가 끝난 뒤 숨긴다.
  $('q').addEventListener('blur', () => setTimeout(() => { if (document.activeElement === $('q')) return; document.body.classList.remove('typing'); $('say-hint').hidden = true; $('say-hint').textContent = SAY; }, 300));
  $('clear').addEventListener('click', () => { $('q').value = ''; renderList(); $('q').focus(); });
  $('search-form').addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
  $('mic').hidden = !(Speech.canListen || phone); paintMic();
  if (Speech.canSpeak) {
    const paint = () => { $('sound').textContent = state.sound ? '자동 읽기 켜짐' : '자동 읽기 꺼짐'; $('sound').setAttribute('aria-pressed', String(state.sound)); };
    $('sound').hidden = false; paint();
    $('sound').addEventListener('click', () => { state.sound = !state.sound; if (!state.sound) hush(); save(); paint(); });
  }
  if (navigator.share && location.protocol === 'https:') {
    $('share').hidden = false;
    $('share').addEventListener('click', () => { navigator.share({ title: TITLE, url: location.href.split('#')[0] }).catch(() => {}); });
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', hush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  tips(); route();

  // 한 번 연 뒤에는 인터넷이 없어도 열리게 한다.
  try { if (location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* 막힌 환경에서는 오프라인 저장 없이 동작 */ }
})();
