// 읽어 주기(휴대폰에 들어 있는 음성)와 앱 마이크(되는 기기에서만). 인터넷 서비스나 로그인을 쓰지 않는다.
(function (root) {
  'use strict';
  const synth = root.speechSynthesis;
  const canSpeak = !!synth && typeof root.SpeechSynthesisUtterance === 'function';
  let turn = 0;
  let keep = []; // 말하는 동안 지워지지 않게 붙잡아 둔다 (사파리에서 끝 신호가 사라지는 것을 막음)

  const readable = (s) => s
    .replace(/\bErr0?(\d+)/g, '에러 $1').replace(/([A-Z][0-9A-Z])-(\d{2})/g, '$1, $2').replace(/\b(Pr|OU|In|Ad|AP|Cn|bA|dr)\.(\d{2})/g, (m, g, n) => `${g.toUpperCase().split('').join(' ')} ${n}번`)
    .replace(/(^|[^\w])-(\d+)\s*℃/g, '$1영하 $2도').replace(/\bkHz/g, '킬로헤르츠').replace(/Hz\b/g, '헤르츠').replace(/(\d)\s*kW/g, '$1킬로와트').replace(/(\d)\s*MΩ/g, '$1메가옴').replace(/(\d)\s*V\b/g, '$1볼트').replace(/(\d)m(?=[ 이)])/g, '$1미터').replace(/\s=\s/g, '은 ')
    .replace(/\s*\([^()]*\)(?=[가-힣])/g, '') // 낱말과 조사 사이의 괄호는 화면으로만 보여 준다
    .replace(/(\d+)\.(\d{2})(?=\D|$)/g, '$1점 $2').replace(/\s*[~]\s*/g, '에서 ').replace(/→/g, ', ').replace(/±/g, '플러스 마이너스 ')
    .replace(/°C|℃/g, '도').replace(/%/g, '퍼센트').replace(/\bms\b/g, '밀리초').replace(/(\d)\s*s\b/g, '$1초').replace(/Ω/g, '옴').replace(/×/g, ' 곱하기 ')
    .replace(/[()[\]‘’“”"]/g, ', ').replace(/\//g, ' 또는 ').replace(/\s*(,\s*)+/g, ', ').replace(/,\s*([.!?])/g, '$1');

  function voice() {
    const ko = synth.getVoices().filter((v) => /^ko/i.test(v.lang));
    return ko.find((v) => v.localService) || ko[0] || null;
  }
  function hush() { turn++; keep = []; if (canSpeak) synth.cancel(); }
  // lines를 차례로 읽는다. done(ok)은 다 읽었거나(true) 읽지 못했을 때(false)만 부른다.
  function speak(lines, done) {
    hush();
    const mine = turn;
    const v = voice();
    let started = false;
    const end = (ok) => { if (mine === turn) { turn++; keep = []; done(ok); } };
    keep = lines.filter(Boolean).map((line) => {
      const u = new SpeechSynthesisUtterance(readable(line));
      u.lang = 'ko-KR';
      if (v) u.voice = v;
      u.onstart = () => { started = true; };
      u.onerror = () => end(false);
      return u;
    });
    if (!keep.length) return;
    keep.at(-1).onend = () => end(true);
    keep.forEach((u) => synth.speak(u));
    setTimeout(() => { if (mine === turn && !started) { synth.cancel(); end(false); } }, 5000);
  }

  // ---- 앱 마이크 ----
  const Rec = root.SpeechRecognition || root.webkitSpeechRecognition;
  let rec = null;
  // on.text(글, 끝났는지), on.end(들은 글, 오류 이름)
  function listen(on) {
    if (rec) return;
    const r = rec = new Rec();
    let text = '', error = '', over = false;
    r.lang = 'ko-KR'; r.continuous = false; r.interimResults = true; r.maxAlternatives = 1;
    const finish = () => { if (over) return; over = true; clearTimeout(timer); rec = null; on.end(text.trim(), error); };
    // 아이폰에서는 켜진 것처럼 보이지만 아무 말도 못 듣는 일이 있어, 반응이 없으면 끝낸다.
    const timer = setTimeout(() => { if (!text) { error = 'deaf'; try { r.abort(); } catch { /* 이미 멈춤 */ } finish(); } }, 9000);
    r.onresult = (e) => { text = [...e.results].map((x) => x[0].transcript).join(' '); if (!over) on.text(text); };
    r.onerror = (e) => { error = e.error; };
    r.onend = finish;
    try { r.start(); } catch { error = 'start'; finish(); }
  }
  // 사용자가 직접 멈출 때만 쓴다. 끝 신호가 오지 않아도 화면은 풀어 준다.
  function stopListening() { const r = rec; if (!r) return; try { r.stop(); } catch { /* 이미 멈춤 */ } setTimeout(() => { if (rec === r) r.onend(); }, 1200); }

  root.Speech = { canSpeak, speak, hush, canListen: typeof Rec === 'function', listen, stopListening };
  if (canSpeak) synth.getVoices(); // 목록을 미리 불러 둔다
})(globalThis);
