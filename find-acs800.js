// 세 매뉴얼을 한 목록으로 모으고, 말하듯 쓴 문장에서 고장을 찾는다. 화면 코드와 분리되어 Node에서도 시험할 수 있다.
(function (root) {
  'use strict';
  const { score, norm } = root.FaultSearch;
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const std = root.ACS800_DATA.entries.map((e) => ({ ...e, set: 'std' }));
  const crane = [
    ...root.CRANE.map(([type, name, ko, cause, steps, page, word, note]) => ({ id: `crane-${type === '고장' ? 'fault' : 'warning'}-${slug(name)}`, set: 'crane', type: type === '고장' ? 'fault' : 'warning', name, code: '', ko, cause, steps, page, word: word || '', params: [], kw: [], note, info: /^(ID DONE|ID MAGN|USER MACRO)$/.test(name) && type === '경고' })),
    ...root.CRANE_TOPICS.map(([name, cause, page], i) => ({ id: `crane-ref-${i + 1}`, set: 'crane', type: 'ref', name, code: '', ko: '', cause, steps: [], page, word: '', params: [], kw: [] })),
  ];
  const hw = root.HW.map(([name, cause, page], i) => ({ id: `hw-${i + 1}`, set: 'hw', type: 'ref', name, code: '', ko: '', cause, steps: [], page, word: '', params: [], kw: [] }));
  const pools = { std: [...std, ...hw], crane: [...crane, ...hw.filter((e) => !e.name.includes('표준 프로그램'))] };
  const byId = new Map([...std, ...crane, ...hw].map((e) => [e.id, e]));

  // ---- 들은 말을 매뉴얼 낱말로 ----
  const DIGIT = { 공: 0, 영: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
  const D = '공영일이삼사오육륙칠팔구';
  const TAIL = '(?=$|\\s|[은는이가을를의]?(?:\\s|$)|번|이라|라고|라는|이야|인데|떴|뜨|나|[?.,!])';
  function codes(s) {
    s = s.replace(/에프/g, 'F').replace(/F\s+(?=F)/gi, 'F');
    // 이천삼백십 → 2310
    s = s.replace(new RegExp(`([${D}]?)천\\s*(?:([${D}]?)백)?\\s*(?:([${D}]?)십)?\\s*([일이삼사오육칠팔구]?)${TAIL}`, 'g'), (m, a, b, c, d) => {
      const n = (x, has) => (has ? (x ? DIGIT[x] : 1) : 0);
      return ` ${n(a, true)}${n(b, m.includes('백'))}${n(c, m.includes('십'))}${d ? DIGIT[d] : 0} `;
    });
    // 이삼일공, 이 삼 일 공, FF 오육
    s = s.replace(new RegExp(`(^|\\s)(FF\\s*(?:[${D}]\\s*){2}|(?:[${D}]\\s?){3}[${D}])${TAIL}`, 'gi'), (m, p, run) => ` ${[...run.replace(/\s/g, '')].map((c) => DIGIT[c] ?? c).join('')} `);
    // 23 10, 3 2 1 0, FF 56
    s = s.replace(/(^|[^\d.])((?:\d\s?){4})(?![\d.])/g, (m, p, run) => `${p}${run.replace(/\s/g, '')} `);
    return s.replace(/\bFF\s*([0-9A-F])\s*([0-9A-F])(?![0-9A-F])/gi, (m, a, b) => `FF${a}${b}`.toUpperCase());
  }

  const SAY = [
    [/short\s*circuit/gi, 'SHORT CIRC '], [/over\s*voltage/gi, 'OVERVOLT '], [/under\s*voltage/gi, 'UNDERVOLT '], [/over\s+current/gi, 'OVERCURRENT '],
    [/써미스터|서미스타|써미스타/g, '서미스터'], [/쵸퍼|초파|쵸파|쪼퍼/g, '초퍼'], [/인코더/g, '엔코더'], [/콘덴서|캐패시터|컨덴서/g, '커패시터'],
    [/디\s*씨|디\s*시(?=\s|$|버|오|언)/g, 'DC '], [/오버\s*(볼트|볼테이지|볼티지)/g, 'OVERVOLT '], [/언더\s*(볼트|볼테이지|볼티지)/g, 'UNDERVOLT '],
    [/오버\s*(커런트|커런드|카렌트)/g, 'OVERCURRENT '], [/(어스|얼스)\s*(폴트|펄트|볼트)?/g, 'EARTH FAULT '], [/(쇼트|숏)\s*(서킷|써킷)/g, 'SHORT CIRC '],
    [/오버\s*(히트|힛)/g, 'OVERHEAT '], [/오버\s*로드/g, 'OVERLOAD '], [/언더\s*로드/g, 'UNDERLOAD '], [/오버\s*(프리퀀시|프리퀀씨|프렉)/g, 'OVERFREQ '], [/오버\s*스피드/g, '과속 '],
    [/서플라이\s*(페이즈|페이스)/g, 'SUPPLY PHASE '], [/모터\s*(페이즈|페이스)/g, 'MOTOR PHASE '], [/모터\s*(템프|템퍼러처|템퍼레이처)/g, 'MOTOR TEMP '], [/모터\s*스톨/g, 'MOTOR STALL '],
    [/패널\s*(로스|로쓰)/g, 'PANEL LOSS '], [/(컴|콤|커뮤니케이션)\s*모듈/g, 'COMM MODULE '], [/익스터널\s*(폴트|펄트)?/g, 'EXTERNAL FLT '], [/(스타트|스타드)\s*(인히빗|인히비트|인히비)/g, '기동 금지 '],
    [/라인\s*(컨버터|콘버터|컨브)/g, 'LINE CONV '], [/피\s*피\s*씨\s*씨(\s*링크)?/g, 'PPCC LINK '], [/아이디\s*런/g, 'ID RUN '], [/런\s*(인에이블|이네이블)/g, 'RUN ENABLE '], [/파워\s*(페일|훼일)/g, 'POWERFAIL '],
    [/에이\s*아이\s*(민|미니멈)/g, 'AI MIN '], [/(토크|토르크)\s*(폴트|펄트)/g, 'TORQ FLT '], [/토르크|도르크/g, '토크'], [/토크\s*(프루빙|프로빙)/g, '토크 프루빙 '],
    [/브레이크\s*(폴트|펄트|볼트)/g, 'BRAKE FLT '], [/외부\s*(폴트|펄트)/g, '외부 고장 '], [/슬립\s*모드/g, 'SLEEP MODE '], [/유저\s*매크로/g, 'USER MACRO '],
    [/팬(이|은|도)?\s*안\s*(돌|도)\S*/g, '팬 '], [/안\s*(열|풀)\S*/g, ' 여는 '], [/안\s*(닫|잡)\S*/g, ' 닫는 '],
    [/(기동|시동|운전|가동)(이|을|은|도)?\s*(안|못)\S*|((모터|크레인|호이스트)(가|이|는|은)?\s*)?안\s*돌\S*|(모터|크레인|호이스트)(가|이|는|은)?\s*안\s*움직\S*|안\s*켜\S*/g, ' 기동 '],
    [/처[지져졌짐집]\S*|흘러\S*|밀[려리]\S*|롤\s*백/g, ' 처짐 '], [/뜨거\S*|뜨겁\S*/g, ' 과열 '], [/느[려리린]\S*|천천히/g, ' 저속 '],
    [/한\s*(쪽|방향)(으로)?만?/g, ' 방향 '], [/퓨즈가?\s*(나|끊|터)\S*/g, ' 퓨즈 '], [/단선\S*/g, ' 단선 '],
  ];
  // 뜻이 없는 말. 앞부분만 같아도 거르는 낱말과, 통째로 같을 때만 거르는 짧은 말로 나눈다.
  const STOP = /^(에러|오류|고장|폴트|펄트|경고|알람|워닝|트립|코드|번호|메시지|인버터|드라이브|에이비비|ABB$|ACS|떴|뜨|뜸|떠|뜬|떨어|나왔|나와|나오|나옴|나는|나요|났|나서|발생|걸[려리렸]|생[겼기긴]|뭐|뭔|무슨|무엇|어떻|어떡|어떤|왜|어디|이게|이거|이건|그거|저거|지금|자꾸|계속|갑자기|가끔|자주|조치|대응|대처|방법|해결|점검|원인|알려|가르|설명|찾아|말해|해줘|해주|하면|하는|하나|할때|했|해야|해요|되나|되는|됐|돼|그리고|근데|그런데|있|없|우리|현장|화면|표시|이야|인데|입니다|표준|프로그램$|ERROR|CODE|ALARM)|^(할|때|되|안|못|좀|것|거|수|나|내|번|이|가|은|는|을|를|의|에|로|도|만)(가|이|에|는|은|도|마다)?$/i;
  const SYN = [['누전', '지락'], ['합선', '단락', '쇼트'], ['저전압', '부족전압'], ['과속', '과속도', '과주파수'], ['결상', '상 손실'], ['제동', '브레이크'], ['과열', '온도'], ['통신', '필드버스'], ['먼지', '청소'], ['조작반', '패널', '로더'], ['팬', '냉각팬'], ['처짐', '롤백'], ['메거', '절연저항'], ['엘이디', 'LED', '램프'], ['커패시터', '콘덴서'], ['서미스터', '써미스터'], ['초퍼', '쵸퍼']];

  // 매뉴얼마다 다른 표기를 하나로 맞춘다.
  const flat = (s) => norm(String(s).replace(/써미스터/g, '서미스터').replace(/쵸퍼/g, '초퍼').replace(/콘덴서/g, '커패시터'));
  const fields = new Map();
  const fieldsOf = (e) => {
    if (!fields.has(e.id)) fields.set(e.id, [[flat(e.name), e.type === 'ref' ? 7 : 9], [flat(e.ko), 8], [flat(e.kw.join(' ')), 6], [flat(e.cause), e.type === 'ref' ? 2 : 3], [flat(e.steps.join(' ')), 1.5]]);
    return fields.get(e.id);
  };

  function understand(query) {
    let s = codes(query.trim());
    for (const [from, to] of SAY) s = s.replace(from, to);
    const want = /경고|워닝|warning/i.test(query) ? 'warning' : /고장|폴트|트립|fault/i.test(query) ? 'fault' : '';
    const words = s.split(/[\s,.?!"“”()]+/).filter(Boolean);
    return { text: s, want, words: words.filter((w) => !STOP.test(w)) };
  }

  // 말 끝의 조사와 어미를 떼며 매뉴얼에 있는 가장 긴 앞부분을 쓴다. '감속할' → '감속'
  function stem(word, pool) {
    const cut = word.replace(/(에서|으로|이랑|하고|까지|부터|이|가|은|는|을|를|의|에|로|도|만|와|과|랑)$/, '');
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

  function rank(pool, query) {
    const raw = query.trim();
    if (!norm(raw)) return [];
    const u = understand(raw);
    const bias = (e) => (u.want && e.type === u.want ? 0.5 : 0) + (e.type === 'fault' ? 0.3 : 0) - (/ xx/.test(e.name) ? 0.2 : 0);
    const sort = (list) => list.filter((r) => r.s > 0).sort((a, b) => (b.s + bias(b.e)) - (a.s + bias(a.e)));

    // 1) 4자리 코드
    const code = (u.text.toUpperCase().match(/(?<![0-9A-F.])(?=[0-9A-F]*\d)[0-9A-F]{4}(?![0-9A-F])/g) || []);
    const byCode = pool.filter((e) => e.code && code.includes(e.code)).map((e) => ({ e, s: 98 }));
    if (byCode.length) return sort(byCode);

    // 2) 크레인 매뉴얼의 상태 비트와 파라미터 번호 (4.2 bit 2, 67.2)
    const dot = /^(\d{1,2}\.\d{1,2})(?:\s*(?:비트|bit)\s*(\d{1,2}))?$/i.exec(raw);
    const exact = dot && new RegExp(`(?<![\\d.])${dot[1].replace('.', '\\.')}${dot[2] ? ` bit ${dot[2]}` : ''}(?!\\d)`);
    // 3) 이름 그대로
    const clean = u.words.join(' ');
    const terms = [...new Map(u.words.map((w) => stem(w, pool)).filter(Boolean).map((t) => [t.t, t])).values()];
    const bare = terms.length === u.words.length ? terms.map((t) => t.t).join(' ') : ''; // 조사를 뗀 말
    const best = (e) => Math.max(...[raw, clean, bare].map((t) => (norm(t) ? score(e, t, norm(t)) : 0)));
    const direct = sort(pool.map((e) => ({ e, s: exact && e.set !== 'std' ? (exact.test(`${e.word} | ${e.cause} ${e.steps.join(' ')} ${e.note || ''}`) ? 85 : 0) : best(e) })));
    const strong = direct.filter((r) => r.s >= 50);
    if (strong.length || exact) return strong;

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
    const rival = ranked.find((r) => r.e.name !== top.e.name && !(top.e.code && r.e.code === top.e.code));
    if (!rival) return top.e;
    if (top.s >= 90) return rival.s < top.s ? top.e : null;
    return top.s >= 8 && top.s >= rival.s * 1.35 ? top.e : null;
  }

  root.ManualACS = { pools, byId, rank, sure, understand };
})(globalThis);
