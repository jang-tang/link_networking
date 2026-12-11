// 대형 화면: /api/screen 을 2.5초마다 읽어 상태별 화면을 그린다. 발표 단계는 운영자 화면에서 넘긴다.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (v) => {
    v = Math.max(0, Math.trunc(v || 0));
    if (!v) return '0원';
    const eok = Math.floor(v / 1e8); const man = Math.floor((v % 1e8) / 1e4); const rest = v % 1e4;
    return [eok && `${eok.toLocaleString()}억`, man && `${man.toLocaleString()}만`, rest && rest.toLocaleString()].filter(Boolean).join(' ') + '원';
  };
  const pad = (n) => String(n).padStart(2, '0');
  let offset = 0; let last = null; let lastSig = ''; let lastReveal = null; let drumTimer = null; let rollTimer = null;
  const qr = () => (window.LinkQR ? window.LinkQR.svg(location.origin) : '');
  $('host').textContent = location.host;

  function countdown(closesAt) {
    if (!closesAt) return '';
    const left = Math.max(0, closesAt - (Date.now() + offset));
    const s = Math.floor(left / 1000);
    return left ? `${pad(Math.floor(s / 60))}:${pad(s % 60)}` : '마감';
  }
  setInterval(() => document.querySelectorAll('[data-cd]').forEach((el) => { el.textContent = countdown(Number(el.dataset.cd)); }), 1000);

  function confetti() {
    const box = $('confetti'); box.innerHTML = '';
    const colors = ['#b9a9ff', '#5941f5', '#8b6bff', '#ffffff', '#bad1fa'];
    for (let i = 0; i < 110; i += 1) {
      const p = document.createElement('i');
      p.style.left = `${Math.random() * 100}vw`;
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = `${2.6 + Math.random() * 2.4}s`;
      p.style.animationDelay = `${Math.random() * 0.8}s`;
      box.appendChild(p);
    }
    setTimeout(() => { box.innerHTML = ''; }, 6500);
  }

  function header(d) {
    let text = '';
    if (d.phase === 'setup') text = '<b>등록 중</b> · 투자 오픈 전';
    else if (d.phase === 'live' && d.open) text = `<span><i class="live-dot"></i><b>투자 진행 중</b></span>${d.closesAt ? `<span>마감까지 <b data-cd="${d.closesAt}">${countdown(d.closesAt)}</b></span>` : ''}`;
    else if (d.stage === 'talk') text = '<b>결과 발표</b> · 커피챗 TOP 10';
    else if (d.stage === 'lucky') text = '<b>결과 발표</b> · 럭키드로우';
    else text = '<b>투자 마감</b>';
    $('status').innerHTML = text;
    $('stats').innerHTML = `참가자 <b>${d.stats.people}</b> · 프로젝트 <b>${d.stats.projects}</b> · 투자 <b>${d.stats.trades}</b>회 · 커피챗 기록 <b>${d.stats.notes}</b>`;
  }

  const feed = (d) => `<ul class="feed">${d.recent.map((r) => `<li><b>${esc(r.sender)}</b> → <b>${esc(r.recipient)}</b>${r.amount ? ` <i>${won(r.amount)}</i>` : ''}</li>`).join('') || '<li>첫 투자를 기다리는 중…</li>'}</ul>`;

  function liveBoard(d) {
    const max = Math.max(1, ...d.ranking.map((p) => p.received));
    const rows = d.ranking.slice(0, 9).map((p) => `<div class="bar-row ${p.rank === 1 ? 'r1' : ''}"><span class="rank">${p.rank}</span>
      <span class="name">${esc(p.name)}<small>${esc(p.team)}</small></span><span class="amt">${won(p.received)}</span>
      <span class="fill" style="width:calc((100% - 4.6vw) * ${(p.received / max).toFixed(3)})"></span></div>`).join('');
    return `<div class="live"><div class="board">${rows || '<p class="sub">아직 투자가 없어요</p>'}</div>
      <div class="side"><div class="panel"><h3>총 투자금</h3><div class="count" style="font-size:4vw">${won(d.stats.total)}</div></div>
      ${d.closesAt ? `<div class="panel"><h3>마감까지</h3><div class="count" data-cd="${d.closesAt}">${countdown(d.closesAt)}</div></div>` : ''}
      <div class="panel"><h3>방금 들어온 투자</h3>${feed(d)}</div></div></div>`;
  }

  function blind(d) {
    return `<div class="live"><div class="center"><p class="eyebrow">Blind</p><div class="giant">순위는<br><em>발표 때</em> 공개</div>
      <p class="sub">끝까지 투자하고, 끝까지 커피챗하세요</p></div>
      <div class="side"><div class="panel"><h3>총 투자금</h3><div class="count" style="font-size:4vw">${won(d.stats.total)}</div></div>
      ${d.closesAt ? `<div class="panel"><h3>마감까지</h3><div class="count" data-cd="${d.closesAt}">${countdown(d.closesAt)}</div></div>` : ''}
      <div class="panel"><h3>방금 들어온 투자</h3>${feed(d)}</div></div></div>`;
  }

  // rows: [{ rank, name, sub, value }] — 프로젝트 순위와 커피챗 순위가 같이 쓴다
  const investRows = (d) => d.ranking.map((p) => ({ rank: p.rank, name: p.name, sub: p.team, value: won(p.received) }));
  const talkRows = (d) => d.talkers.map((t) => ({ rank: t.rank, name: t.name, sub: t.affiliation, value: `${t.count}명` }));
  function podium(rows, animateRank) {
    const byRank = (r) => rows.filter((p) => p.rank === r);
    const slot = (r, cls) => {
      const who = byRank(r);
      const shown = who.length
        ? `${who.map((p) => `<b>${esc(p.name)}</b><small>${esc(p.sub)}</small>`).join('')}<span class="amt">${esc(who[0].value)}</span>`
        : '<span class="q">?</span>';
      return `<div class="slot ${cls} ${animateRank === r ? 'just' : ''}"><div class="who">${shown}</div><div class="block">${r}</div></div>`;
    };
    return `<div class="podium">${slot(2, 'p2')}${slot(1, 'p1')}${slot(3, 'p3')}</div>`;
  }


  // ---------- 진행 안내 슬라이드(PPT처럼 자동 넘김, ←/→/스페이스로 조작) ----------
  const forceGuide = new URLSearchParams(location.search).has('guide');
  const SLIDE_MS = 9000;
  let slideIndex = 0; let slideTimer = null; let paused = false; let lastGuideData = null;
  const slides = (d) => [
    { step: 'STEP 1 · 접속', title: 'QR로<br><em>접속하고 가입</em>', body: `<p>카메라로 QR을 비추세요.<br>이름 · 아이디 · 비밀번호만 있으면 끝.</p><p class="small-url">${esc(location.host)}</p>`,
      visual: `<div class="qr">${qr()}</div>` },
    { step: 'STEP 2 · 프로필', title: '관심 분야를<br><em>골라 주세요</em>', body: '<p>나와 관심사가 겹치는 사람이<br>사람들 탭 맨 위로 올라와요.</p>', visual: '<span class="big-num">02</span>' },
    { step: 'STEP 3 · 팀', title: '팀 대표가<br><em>프로젝트 등록</em>', body: '<p>‘나’ 탭의 <b>초대 링크</b>를 팀원에게 보내면<br>같은 팀이 돼요.</p>', visual: '<span class="big-num">03</span>' },
    { step: 'STEP 4 · 모의투자', title: `모두에게<br><em>${won(d.budget || 0)}</em>`, body: `<ul><li>참가자 누구나 내 지갑으로 투자</li><li>내 팀 프로젝트에는 투자할 수 없어요</li><li>가장 많이 투자받은 프로젝트가 우승</li></ul>`, visual: '<span class="big-num">04</span>' },
    { step: 'STEP 5 · 1:1 커피챗', title: '사람들 탭에서<br><em>커피챗 카드</em> 열기', body: '<ul><li>질문하고, 상대의 답을 한 줄로 기록</li><li>상대 폰에서는 상대가 내 답을 기록</li><li>같은 질문을 서로 기록한 게 3개면 커피챗 1명</li><li>마무리는 인스타 교환하기</li></ul>', visual: '<span class="big-num">05</span>' },
    { step: 'STEP 6 · 상품', wide: true, title: '순위대로 <em>상품</em>을 드려요', body: `<div class="prizes">
      <div class="prize"><span class="tag">PROJECT</span><h3>프로젝트 TOP 3</h3><p class="rule">받은 투자금 합계 순</p>
        <dl><dt>1등</dt><dd>5만 원 상품권</dd><dt>2등</dt><dd>2만 원 상품권</dd><dt>3등</dt><dd>키링 · 스티커 세트</dd></dl></div>
      <div class="prize"><span class="tag">COFFEE CHAT</span><h3>커피챗 TOP 10</h3><p class="rule">커피챗한 사람 수 순 · 같은 질문을 서로 기록한 게 3개 이상이어야 1명</p>
        <dl><dt>1~3등</dt><dd>원하는 도서 + 키링 · 스티커 세트</dd><dt>4~10등</dt><dd>키링 · 스티커 세트</dd></dl></div>
      <div class="prize"><span class="tag">LUCKY DRAW</span><h3>럭키드로우 2명</h3><p class="rule">3명 이상과 커피챗하면 응모 번호</p>
        <dl><dt>2명</dt><dd>원하는 도서 + 키링 · 스티커 세트</dd></dl></div></div>`, visual: '' },
    { step: '진행 순서', title: '오늘은<br><em>이렇게</em> 진행돼요', body: '<div class="flow"><div><b>01</b>가입 · 프로필 · 팀 만들기</div><div><b>02</b>투자 시작 — 둘러보고, 커피챗하고, 투자</div><div><b>03</b>마감 카운트다운</div><div><b>04</b>결과 발표 — 프로젝트 TOP 3 · 커피챗 TOP 10 · 럭키드로우</div></div>', visual: `<div class="qr small">${qr()}</div>` },
  ];
  function drawSlide() {
    const d = lastGuideData; if (!d) return;
    const list = slides(d); slideIndex = (slideIndex + list.length) % list.length;
    const s = list[slideIndex];
    $('main').innerHTML = `<div class="guide"><div class="slide ${s.wide ? 'wide' : ''}"><div><p class="step">${s.step}</p><h2>${s.title}</h2>${s.body}</div><div class="visual">${s.visual}</div></div>
      <div class="dots" style="--dur:${SLIDE_MS}ms">${list.map((_, i) => `<i class="${i < slideIndex ? 'done' : i === slideIndex && !paused ? 'on' : i === slideIndex ? 'done' : ''}"></i>`).join('')}<span>${slideIndex + 1} / ${list.length}${paused ? ' · 일시정지' : ''}</span></div></div>`;
  }
  function startGuide(d) {
    const first = !lastGuideData; lastGuideData = d;
    if (first || !$('main').querySelector('.guide')) drawSlide();
    if (!slideTimer) slideTimer = setInterval(() => { if (!paused) { slideIndex += 1; drawSlide(); } }, SLIDE_MS);
  }
  function stopGuide() { clearInterval(slideTimer); slideTimer = null; lastGuideData = null; }
  document.addEventListener('keydown', (e) => {
    if (!slideTimer) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { slideIndex += 1; drawSlide(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { slideIndex -= 1; drawSlide(); }
    else if (e.key === ' ') { e.preventDefault(); paused = !paused; drawSlide(); }
  });
  document.addEventListener('click', () => { if (slideTimer) { slideIndex += 1; drawSlide(); } });

  function render(d, revealChanged) {
    header(d);
    const main = $('main');
    if (forceGuide || d.phase === 'setup') { startGuide(d); return; }
    stopGuide();
    if (d.phase === 'setup') {
      main.innerHTML = `<div class="center"><p class="eyebrow">Networking Session</p><div class="giant">프로젝트로 만나고,<br><em>사람</em>으로 이어지는</div>
        <p class="sub">휴대폰으로 접속해 가입하고, 프로필과 프로젝트를 등록하세요</p><span class="url">${esc(location.host)}</span>
        <div class="row-stats"><div><span>참가자</span><b>${d.stats.people}</b></div><div><span>프로젝트</span><b>${d.stats.projects}</b></div></div></div>`;
      return;
    }
    if (d.phase === 'live') { main.innerHTML = d.visible ? liveBoard(d) : blind(d); return; }
    // ended
    if (d.stage === 'talk') { talkStage(d); return; }
    if (d.stage === 'lucky') { luckyStage(d); return; }
    if (d.reveal === 0) {
      main.innerHTML = `<div class="center"><p class="eyebrow">Investment Closed</p><div class="giant">투자 마감</div>
        <div class="count">${won(d.stats.total)}</div><p class="sub">${d.stats.trades}번의 투자가 오갔어요. 곧 결과를 발표합니다.</p></div>`;
      return;
    }
    if (d.reveal === 1) {
      const rest = d.ranking.filter((p) => p.rank >= 4);
      main.innerHTML = rest.length
        ? `<div class="rest">${rest.map((p, i) => `<div style="animation-delay:${i * 0.12}s"><span>${p.rank}</span><b>${esc(p.name)}</b><em>${won(p.received)}</em></div>`).join('')}</div>`
        : '<div class="center"><div class="giant">TOP 3 발표</div></div>';
      return;
    }
    if (d.reveal === 4 && revealChanged && lastReveal === 3) {
      // 1위 공개 직전 드럼롤
      drum(investRows(d), () => won(Math.floor(Math.random() * (d.ranking[0]?.received || 1e7))));
      return;
    }
    if (drumTimer && d.reveal === 4) return;
    main.innerHTML = podium(investRows(d), revealChanged ? [null, null, 3, 2, 1][d.reveal] : null);
  }

  // 1위 공개 직전 드럼롤
  function drum(rows, randomValue) {
    const main = $('main');
    main.innerHTML = podium(rows.filter((p) => p.rank > 1));
    const holder = main.querySelector('.p1 .who');
    let n = 0;
    clearInterval(drumTimer);
    drumTimer = setInterval(() => {
      n += 1;
      holder.innerHTML = `<span class="drum">${esc(randomValue())}</span>`;
      if (n > 22) { clearInterval(drumTimer); drumTimer = null; main.innerHTML = podium(rows, 1); confetti(); }
    }, 110);
  }

  // ---------- 커피챗 TOP 10 (4~10위 → 3위 → 2위 → 1위) ----------
  function talkStage(d) {
    const main = $('main');
    const prev = last && last.stage === 'talk' ? last.talkReveal : null;
    const changed = prev !== null && prev !== d.talkReveal;
    if (d.talkReveal === 0) {
      main.innerHTML = `<div class="center"><p class="eyebrow">Coffee Chat Award</p><div class="giant">커피챗<br><em>TOP 10</em></div>
        <p class="sub">오늘 가장 많은 사람과 커피챗한 10명은?</p><div class="row-stats"><div><span>커피챗 기록</span><b>${d.stats.notes}</b></div><div><span>참가자</span><b>${d.stats.people}</b></div></div></div>`;
      return;
    }
    if (d.talkReveal === 1) {
      const rest = d.talkers.filter((t) => t.rank >= 4).sort((a, b) => b.rank - a.rank);
      main.innerHTML = `<div class="reveal-list"><p class="eyebrow">커피챗 · 10위 → 4위</p><div class="rest">${rest.map((t, i) => `<div style="animation-delay:${i * 0.9}s"><span>${t.rank}</span><b>${esc(t.name)}<small>${esc(t.affiliation)}</small></b><em>${t.count}명</em></div>`).join('')
        || '<p class="sub">TOP 3 발표</p>'}</div></div>`;
      return;
    }
    if (d.talkReveal === 4 && changed && prev === 3) {
      const max = d.talkers[0]?.count || 10;
      drum(talkRows(d), () => `${1 + Math.floor(Math.random() * max * 1.5)}명`);
      return;
    }
    if (drumTimer && d.talkReveal === 4) return;
    main.innerHTML = podium(talkRows(d), changed ? [null, null, 3, 2, 1][d.talkReveal] : null);
  }

  // ---------- 럭키드로우: 번호가 굴러가다 멈춘다 ----------
  const SLOTS = 2;
  function luckyStage(d) {
    const main = $('main');
    const prevCount = last && last.stage === 'lucky' ? last.lucky.winners.length : null;
    const winners = d.lucky.winners;
    const fresh = prevCount !== null && winners.length > prevCount ? winners[winners.length - 1] : null;
    const card = (w, i) => `<div class="ticket ${w ? '' : 'empty'}" data-slot="${i}"><span class="tk-label">LUCKY ${i + 1}</span>
      ${w ? `<b class="tk-no">No.${w.no}</b><span class="tk-name">${esc(w.name)}</span><small>${esc(w.affiliation)}</small>` : '<b class="tk-no">?</b><span class="tk-name">&nbsp;</span>'}</div>`;
    const shown = fresh ? winners.slice(0, -1) : winners;
    main.innerHTML = `<div class="lucky"><div class="lucky-head"><p class="eyebrow">Lucky Draw</p><div class="giant">럭키드로우</div>
      <p class="sub">3명 이상과 커피챗한 사람 중 <b>${d.lucky.eligible + d.lucky.winners.length}명</b>이 응모했어요 · 커피챗 TOP 10 제외</p></div>
      <div class="tickets">${Array.from({ length: SLOTS }, (_, i) => card(shown[i], i)).join('')}</div></div>`;
    if (!fresh) return;
    // 새 당첨자: 번호를 빠르게 돌리다 점점 느려지며 멈춘 뒤 이름 공개
    const el = main.querySelector(`[data-slot="${winners.length - 1}"]`);
    el.classList.remove('empty'); el.classList.add('rolling');
    const no = el.querySelector('.tk-no'); const name = el.querySelector('.tk-name');
    const max = Math.max(d.lucky.max, fresh.no);
    let delay = 50; clearTimeout(rollTimer);
    const step = () => {
      no.textContent = `No.${1 + Math.floor(Math.random() * max)}`;
      delay *= 1.09;
      if (delay < 520) { rollTimer = setTimeout(step, delay); return; }
      no.textContent = `No.${fresh.no}`;
      rollTimer = setTimeout(() => {
        el.classList.remove('rolling'); el.classList.add('just');
        name.textContent = fresh.name;
        el.insertAdjacentHTML('beforeend', `<small>${esc(fresh.affiliation)}</small>`);
        confetti();
      }, 900);
    };
    step();
  }

  async function tick() {
    try {
      const res = await fetch('/api/screen', { cache: 'no-store' });
      const d = await res.json();
      offset = d.now - Date.now();
      $('offline').hidden = true;
      const sig = JSON.stringify({ ...d, now: 0 });
      if (sig !== lastSig) {
        const revealChanged = last !== null && last.reveal !== d.reveal;
        lastReveal = last ? last.reveal : d.reveal;
        render(d, revealChanged);
        last = d; lastSig = sig;
      }
    } catch { $('offline').hidden = false; }
    setTimeout(tick, 2500);
  }
  tick();
})();
