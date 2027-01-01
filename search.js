// 고장·경고 검색. 화면 코드와 분리되어 있어 Node에서도 테스트할 수 있다.
(function (root) {
  'use strict';

  const norm = (s) => s.toUpperCase().replace(/[^A-Z0-9가-힣]/g, '');

  // 'OVERCURR xx' 같은 이름을 'OVERCURR 3'으로도 찾게 한다.
  function namePattern(name) {
    if (name.startsWith('AD [')) return null;
    if (!/ xx| \(X\)/.test(name)) return null;
    const base = norm(name.replace(/ xx( y)?$| \(X\)$/, ''));
    const phase = / y$/.test(name) ? '[UVW]?' : '';
    return new RegExp(`^${base}\\d{1,2}${phase}$`);
  }

  const paramValue = (p) => {
    const m = /^(\d{1,2})\.(\d{2})$/.exec(p);
    return m ? Number(m[1]) * 100 + Number(m[2]) : null;
  };

  // '30.04~30.09' 범위 안의 번호도 찾는다.
  function hasParam(entry, value) {
    return entry.params.some((p) => {
      const [from, to] = p.split('~').map(paramValue);
      return from !== null && value >= from && value <= (to === undefined ? from : to);
    });
  }

  function hasWord(entry, word, bit) {
    return entry.word.split(', ').some((part) => {
      const m = /^(\d+\.\d{2})(?:.* bit (\d+))?$/.exec(part);
      return !!m && paramValue(m[1]) === word && (bit === undefined || m[2] === bit);
    });
  }

  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = row;
    }
    return prev[b.length];
  }

  function score(entry, raw, q) {
    const name = norm(entry.name);
    if (name === q) return 100;
    if (entry.code && entry.code === q) return 98;
    const pattern = namePattern(entry.name);
    if (pattern && pattern.test(q)) return 96;
    if (entry.name.startsWith('AD [') && /^AD\s+\S/i.test(raw)) return 40;

    const dotted = /^(\d{1,2}\.\d{2})(?:\s*(?:비트|bit)?\s*(\d{1,2}))?$/i.exec(raw);
    if (dotted) {
      const value = paramValue(dotted[1]);
      if (hasWord(entry, value, dotted[2])) return 90;
      return dotted[2] === undefined && hasParam(entry, value) ? 85 : 0;
    }

    const ko = norm(entry.ko);
    if (ko === q) return 94;
    if (name.startsWith(q)) return 80;
    if (ko.startsWith(q)) return 75;
    if (ko.includes(q)) return 70;
    if (q.length >= 2 && name.includes(q)) return 60;
    if (entry.kw.some((k) => norm(k) === q)) return 58;
    if (q.length >= 2 && entry.kw.some((k) => norm(k).includes(q))) return 55;
    if (q.length >= 2 && entry.code.startsWith(q)) return 50;

    const all = norm([entry.name, entry.code, entry.ko, ...entry.kw, entry.cause, ...entry.steps, ...entry.params].join(' '));
    const tokens = raw.split(/\s+/).map(norm).filter(Boolean);
    return q.length >= 2 && tokens.every((t) => all.includes(t)) ? 20 : 0;
  }

  function search(entries, query) {
    // 패널 표시를 그대로 옮긴 'DC OVERVOLT (3210)' 형태도 받는다.
    const raw = query.trim().replace(/(\S)\s*\([0-9A-F]{4}\)$/i, '$1');
    const q = norm(raw);
    if (!q) return raw ? [] : entries.slice();

    const rank = (scored) => scored.filter((r) => r.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).map((r) => r.entry);
    const hits = rank(entries.map((entry, i) => ({ entry, i, s: score(entry, raw, q) })));
    if (hits.length || q.length < 5 || !/^[A-Z0-9]+$/.test(q)) return hits;

    // 결과가 없으면 오타로 보고 비슷한 이름을 찾는다.
    return rank(entries.map((entry, i) => {
      const d = distance(norm(entry.name), q, 2);
      return { entry, i, s: d <= 2 ? 10 - d : 0 };
    }));
  }

  root.FaultSearch = { search, score, norm };
})(globalThis);
