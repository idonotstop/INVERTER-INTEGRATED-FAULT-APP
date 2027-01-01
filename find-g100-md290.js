// 두 기종의 자료를 따로 모으고, 코드나 말하듯 쓴 문장에서 고장을 찾는다. 화면 코드와 분리되어 Node에서도 시험할 수 있다.
(function (root) {
  'use strict';
  const { score, norm } = root.FaultSearch;

  function build(set, list) {
    const count = {};
    return list.map((e) => {
      const n = (count[e.k] = (count[e.k] || 0) + 1);
      const coded = e.k === 'fault' || e.k === 'warning';
      const rows = (e.r || []).map(([cause, action]) => ({ cause, action }));
      const text = [e.d, ...rows.map((r) => `${r.cause} ${r.action}`), e.n || ''].join(' ');
      const params = [...new Set(text.match(/\b(?:[A-Z][0-9A-Z]-\d{2}|(?:Pr|OU|In|Ad|AP|Cn|bA|dr)\.\d{2}(?:~\d{2})?)(?!\d)/g) || [])];
      return {
        id: `${set}-${e.k}-${coded ? e.c.toLowerCase() : n}`, set, type: e.k, name: e.c, code: '', ko: e.ko || '', en: e.en || '', seg: e.s || '', also: e.also || [],
        cause: e.d, rows, steps: rows.map((r) => `${r.cause} ${r.action}`), note: e.n || '', check: !!e.chk, reset: e.l || '', see: e.see ? `${set}-fault-${e.see.toLowerCase()}` : '',
        page: e.p, word: '', params, kw: [e.en, ...(e.x || '').split(' '), e.x, ...params].filter(Boolean),
      };
    });
  }
  const pools = { g100: build('g100', root.G100), md290: build('md290', root.MD290) };
  const byId = new Map([...pools.g100, ...pools.md290].map((e) => [e.id, e]));

  // ---- 코드 알아듣기 ----
  const NUM = { 공: 0, 영: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
  const N = '[공영일이삼사오육륙칠팔구]';
  const END = '(?=$|[\\s?.,!]|번|이라|라고|라는|이야|인데|떴|뜨|나|은|는|가|이(?:\\s|$))';
  const KNUM = `(?:${N}?십${N}?|${N}\\s?${N})`; // 이십삼, 십사, 공이
  const ERR = '(?:E\\s*R\\s*R(?:\\s*O\\s*R)?|이\\s*알\\s*알|에러|에라|에러코드|폴트|고장|알람|코드|E)\\s*(?:코드|번호)?\\s*[-.:]?\\s*';
  const toNum = (s) => {
    s = s.replace(/\s/g, '');
    if (/^\d+$/.test(s)) return Number(s);
    if (s.includes('십')) { const [a, b] = s.split('십'); return (a ? NUM[a] : 1) * 10 + (b ? NUM[b] : 0); }
    return [...s].reduce((v, c) => v * 10 + NUM[c], 0);
  };
  // Err14, 에러 14, 이알알 공이, 에러 십사, 14번 → 14. 숫자 코드가 아니면 null
  function errNumber(query) {
    const q = query.trim();
    if (/정의/.test(q)) return null; // '사용자 정의 고장 1'의 1은 코드가 아니다
    const m = new RegExp(`(?:^|[^A-Z가-힣])${ERR}(\\d\\s?\\d?|${KNUM})${END}`, 'i').exec(q)
      || new RegExp(`(?:^|[^A-Z가-힣])${ERR}(${N})(?=번)`, 'i').exec(q)
      || new RegExp(`^(\\d{1,2}|${KNUM}|${N}(?=번))\\s*(?:번|$)`).exec(q);
    return m ? toNum(m[1]) : null;
  }

  // 키패드의 7세그먼트 글자는 서로 닮아서, 닮은 글자를 하나로 맞춘 뒤 비교한다. (O와 0, V와 U, X와 4, I와 1)
  const canon = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/V/g, 'U').replace(/X/g, '4').replace(/1/g, 'I').replace(/5/g, 'S');
  const SPOKEN = { A: '에이', B: '(?:비|삐)', C: '(?:씨|시)', D: '(?:디|띠)', E: '이', F: '(?:에프|애프)', G: '(?:지|쥐)', H: '(?:에이치|에치|에이취)', I: '아이', L: '(?:엘|앨)', M: '(?:엠|앰)', N: '(?:엔|앤)', O: '(?:오|영|공)', P: '피', R: '(?:알|아르)', T: '(?:티|띠)', U: '유', V: '(?:브이|비)', W: '(?:더블유|더블류|떠블유)', X: '엑스', 1: '(?:1|일|원)', 2: '(?:2|이|투)' };
  const spoken = new Map(pools.g100.filter((e) => e.type === 'fault' || e.type === 'warning').map((e) => [e.id, [e.name, ...e.also].map((c) => new RegExp([...c.toUpperCase()].map((x) => `(?:${x}|${SPOKEN[x] || x})`).join(''), 'i'))]));
  const aliases = new Map(pools.g100.map((e) => [e.id, [...new Set([e.type === 'fault' || e.type === 'warning' ? e.name : '', e.seg, ...e.also, ...e.kw.filter((k) => /^[A-Z0-9]{2,5}$/.test(k))].filter(Boolean).map(canon))]]));
  function letterCodes(query) {
    const words = query.split(/[^A-Za-z0-9]+/).filter(Boolean);
    const tokens = new Set(words.map(canon));
    for (let i = 0; i < words.length; i++) for (let j = i + 2; j <= Math.min(words.length, i + 4); j++) tokens.add(canon(words.slice(i, j).join('')));
    const exact = pools.g100.filter((e) => aliases.get(e.id).some((a) => tokens.has(a)));
    if (exact.length) { // IOL과 IOLW처럼 겹치면 더 긴 코드를 쓴다
      const size = (e) => Math.max(...aliases.get(e.id).filter((a) => tokens.has(a)).map((a) => a.length));
      const top = Math.max(...exact.map(size));
      return exact.filter((e) => size(e) === top);
    }
    const flatQ = query.replace(/\s/g, '');
    let best = [], len = 0;
    for (const e of pools.g100) for (const re of spoken.get(e.id) || []) {
      const m = re.exec(flatQ);
      if (!m || !/[가-힣]/.test(m[0])) continue;
      if (m[0].length > len) { best = [e]; len = m[0].length; } else if (m[0].length === len && !best.includes(e)) best.push(e);
    }
    return best;
  }

  // ---- 들은 말을 매뉴얼 낱말로 ----
  const SAY = [
    [/써미스터|서미스타|써미스타/g, '서미스터'], [/인코더/g, '엔코더'], [/캐패시터|컨덴서|커패시터/g, '콘덴서'], [/콘택터|컨택터|마그네트|전자\s*접촉기/g, '접촉기'],
    [/over\s*volt(age)?|오버\s*(볼트|볼테이지|볼티지)/gi, '과전압 '], [/(under|low)\s*volt(age)?|(언더|로우?)\s*(볼트|볼테이지|볼티지)|부족\s*전압/gi, '저전압 '],
    [/over\s*current|오버\s*(커런트|커런드|카렌트)/gi, '과전류 '], [/over\s*heat|오버\s*(히트|힛)/gi, '과열 '], [/over\s*load|오버\s*로드/gi, '과부하 '], [/under\s*load|언더\s*로드/gi, '경부하 '],
    [/(ground|earth)\s*(fault|trip)?|(그라운드|어스|얼스)\s*(폴트|펄트|트립)?|누전(?!\s*차단)/gi, '지락 '], [/short\s*circuit|(쇼트|숏)(\s*(서킷|써킷))?|합선/gi, '단락 '],
    [/(communication|커뮤니케이션|컴)\s*(폴트|에러|fault|error)/gi, '통신 '], [/익스터널/g, '외부 '], [/로스트\s*커맨드|lost\s*command/gi, '지령 상실 '], [/오토\s*튜닝|자동\s*튜닝|auto\s*-?\s*tuning/gi, '튜닝 '], [/피\s*아이\s*디/g, 'PID '],
    [/상이?\s*(빠|빠진|없)\S*/g, '결상 '],
    [/팬(이|은|도)?\s*안\s*(돌|도)\S*/g, '팬 '], [/(화면|표시|액정|패널|전원)\S*\s*(아무것도\s*)?안\s*(나|켜|들|떠|뜨|보)\S*|아무것도\s*안\S*\s*\S*|먹통/g, ' 먹통 '],
    [/(반대|거꾸로)\S*\s*(돌|회전)?\S*/g, ' 반대 '], [/한\s*(쪽|방향)(으로)?만?\s*(돌|회전)?\S*/g, ' 한방향 '],
    [/((모터|인버터)(가|이|는|은)?\s*)?(기동|시동|운전|가동)(이|을|은|도)?\s*(안|못)\S*(\s*(되|돼|해|하)\S*)?|(모터(가|이|는|은)?\s*)?안\s*돌\S*|모터(가|이|는|은)?\s*안\s*움직\S*/g, ' 모터회전안함 '],
    [/안\s*(멈|서|정지)\S*/g, ' 정지하지 '], [/떨[려리림]\S*|흔들\S*/g, ' 떨림 '], [/시끄\S*|웅웅\S*|소리\S*/g, ' 소음 '], [/뜨거\S*|뜨겁\S*/g, ' 과열 '],
  ];
  // 뜻이 없는 말. 앞부분만 같아도 거르는 낱말과, 통째로 같을 때만 거르는 짧은 말로 나눈다.
  const STOP = /^(에러|오류|고장|폴트|펄트|경고|경보|알람|워닝|트립|코드|번호|메시지|인버터|드라이브|엘에스|이노밴스|INOVANCE|G100|MD290|ERR$|떴|뜨|뜸|떠|뜬|떨어|나왔|나와|나오|나옴|나는|나요|났|나서|발생|걸[려리렸]|생[겼기긴]|뭐|뭔|무슨|무엇|어떻|어떡|어떤|왜|어디|이게|이거|이건|그거|저거|지금|자꾸|계속|갑자기|가끔|조치|대응|대처|방법|해결|원인|알려|가르|설명|찾아|말해|해줘|해주|하면|하는|하나|할때|했|해야|해요|되나|되는|됐|돼|그리고|근데|그런데|있|없|우리|현장|표시|이야|인데|입니다|ERROR|CODE|ALARM|FAULT|TRIP)|^(할|때|되|안|못|좀|것|거|수|나|내|번|중|시|이|가|은|는|을|를|의|에|로|도|만)(가|이|에|는|은|도|마다)?$/i;
  const SYN = [['결상', '상손실'], ['제동', '브레이크'], ['과열', '온도'], ['팬', '냉각팬'], ['떨림', '진동', '헌팅'], ['소음', '소리'], ['모터없음', '모터미연결'], ['메거', '절연저항'], ['콘덴서', '커패시터']];

  const flat = (s) => norm(String(s));
  const fields = new Map();
  const fieldsOf = (e) => {
    if (!fields.has(e.id)) { const c = e.type === 'fault' || e.type === 'warning'; fields.set(e.id, [[flat(e.name), c ? 9 : 6], [flat(e.ko), c ? 9 : 6], [flat(e.kw.join(' ')), 6], [flat(e.cause), 3], [flat(e.steps.join(' ')), 1.5]]); }
    return fields.get(e.id);
  };

  function understand(query) {
    let s = query.trim();
    for (const [from, to] of SAY) s = s.replace(from, to);
    const want = /경고|경보|워닝|warning/i.test(query) ? 'warning' : /고장|폴트|트립|fault|trip/i.test(query) ? 'fault' : '';
    return { text: s, want, words: s.split(/[\s,.?!"“”()]+/).filter(Boolean).filter((w) => !STOP.test(w)) };
  }

  // 말 끝의 조사와 어미를 떼며 매뉴얼에 있는 가장 긴 앞부분을 쓴다. '감속할' → '감속'
  function stem(word, pool) {
    const cut = word.replace(/(에서|으로|할|이랑|하고|까지|부터|이|가|은|는|을|를|의|에|로|도|만|와|과|랑)$/, '');
    if (cut !== word && cut.length >= 2) { const r = stem(cut, pool); if (r && r.t === flat(cut)) return r; }
    const w = flat(word);
    for (let n = w.length; n >= 1; n--) {
      const t = w.slice(0, n);
      if (n === 1 && t !== '팬') break;
      if (/^[A-Z0-9]+$/.test(w) && n < w.length) break;
      const alts = [t, ...SYN.filter((g) => g.some((x) => flat(x) === t)).flat().map(flat)];
      if (pool.some((e) => fieldsOf(e).some(([f]) => alts.some((a) => f.includes(a))))) return { t, alts: [...new Set(alts)] };
    }
    return null;
  }

  function rank(set, query) {
    const pool = pools[set];
    const raw = query.trim();
    if (!pool || !norm(raw)) return [];
    const u = understand(raw);
    const bias = (e) => (u.want && e.type === u.want ? 0.5 : 0) + (e.type === 'fault' ? 0.3 : 0);
    const sort = (list) => list.filter((r) => r.s > 0).sort((a, b) => (b.s + bias(b.e)) - (a.s + bias(a.e)));

    // 1) 코드. 숫자 코드를 정확히 말했는데 그 기종에 없으면 비슷한 것을 보여 주지 않는다.
    const num = errNumber(raw);
    if (num !== null) return set === 'md290' ? pool.filter((e) => e.type === 'fault' && Number(e.name.slice(3)) === num).map((e) => ({ e, s: 98 })) : [];
    if (set === 'g100') { const hit = letterCodes(raw); if (hit.length) return sort(hit.map((e) => ({ e, s: 98 }))); }

    // 2) 파라미터 번호 (F3-18, Pr.20)
    const par = /^(?:([A-Z][0-9A-Z])[-. ]?(\d{2}))$/i.exec(raw);
    if (par) { const p = canon(par[1] + par[2]); const list = pool.filter((e) => e.params.some((x) => canon(x) === p)); if (list.length) return list.map((e) => ({ e, s: 60 })); }

    // 3) 이름 그대로
    const clean = u.words.join(' ');
    const terms = [...new Map(u.words.map((w) => stem(w, pool)).filter(Boolean).map((t) => [t.t, t])).values()];
    const bare = terms.length === u.words.length ? terms.map((t) => t.t).join(' ') : ''; // 조사를 뗀 말
    const best = (e) => Math.max(...[raw, clean, bare].map((t) => (norm(t) ? score(e, t, norm(t)) : 0)));
    const strong = sort(pool.map((e) => ({ e, s: best(e) }))).filter((r) => r.s >= (u.words.length > 1 ? 94 : 50)); // 여러 낱말이면 낱말별로 견준다
    if (strong.length) return strong;

    // 4) 문장 속 낱말
    const scored = terms.length ? sort(pool.map((e) => {
      let s = 0, hit = 0;
      for (const { alts } of terms) {
        const top = Math.max(0, ...fieldsOf(e).flatMap(([f, w]) => alts.map((a, i) => (f.includes(a) ? w * (i ? 0.8 : 1) : 0))));
        if (top) { hit++; s += top; }
      }
      return { e, s: s * (hit / terms.length) };
    })) : [];
    if (scored.length) return scored.filter((r) => r.s >= scored[0].s * 0.45).slice(0, 12);

    // 5) 오타
    return root.FaultSearch.search(pool, clean || raw).map((e) => ({ e, s: 10 }));
  }

  // 바로 열어 읽어도 될 만큼 분명한 답이면 그 항목, 아니면 null
  function sure(ranked) {
    if (!ranked.length) return null;
    const [top] = ranked;
    const rival = ranked.find((r) => r.e.name !== top.e.name);
    if (!rival) return top.e;
    if (top.s >= 90) return rival.s < top.s ? top.e : null;
    return top.s >= 8 && top.s >= rival.s * 1.35 ? top.e : null;
  }

  root.ManualGM = { pools, byId, rank, sure, understand, errNumber, canon };
})(globalThis);
