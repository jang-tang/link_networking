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
  let offset = 0; let last = null; let lastSig = ''; let lastReveal = null; let drumTimer = null;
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
    else text = '<b>투자 마감</b>';
    $('status').innerHTML = text;
    $('stats').innerHTML = `참가자 <b>${d.stats.people}</b> · 프로젝트 <b>${d.stats.projects}</b> · 투자 <b>${d.stats.trades}</b>회 · 대화 기록 <b>${d.stats.notes}</b>`;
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
      <p class="sub">끝까지 투자하고, 끝까지 대화하세요</p></div>
      <div class="side"><div class="panel"><h3>총 투자금</h3><div class="count" style="font-size:4vw">${won(d.stats.total)}</div></div>
      ${d.closesAt ? `<div class="panel"><h3>마감까지</h3><div class="count" data-cd="${d.closesAt}">${countdown(d.closesAt)}</div></div>` : ''}
      <div class="panel"><h3>방금 들어온 투자</h3>${feed(d)}</div></div></div>`;
  }

  function podium(d, animateRank) {
    const byRank = (r) => d.ranking.filter((p) => p.rank === r);
    const slot = (r, cls) => {
      const who = byRank(r);
      const shown = who.length
        ? `${who.map((p) => `<b>${esc(p.name)}</b><small>${esc(p.team)}</small>`).join('')}<span class="amt">${won(who[0].received)}</span>`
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
    { step: 'STEP 1 · 접속', title: '휴대폰으로<br><em>접속하고 가입</em>', body: '<p>이름 · 아이디 · 비밀번호만 있으면 끝.<br>프로필은 전부 선택이에요.</p>',
      visual: `<span class="url">${esc(location.host)}</span>` },
    { step: 'STEP 2 · 프로필', title: '관심 분야를<br><em>골라 주세요</em>', body: '<p>나와 관심사가 겹치는 사람이<br>사람들 탭 맨 위로 올라와요.</p>', visual: '<span class="big-num">02</span>' },
    { step: 'STEP 3 · 팀', title: '팀 대표가<br><em>프로젝트 등록</em>', body: '<p>‘나’ 탭의 <b>초대 링크</b>를 팀원에게 보내면<br>같은 팀이 돼요.</p>', visual: '<span class="big-num">03</span>' },
    { step: 'STEP 4 · 모의투자', title: `팀마다<br><em>${won(d.budget || 0)}</em>`, body: `<ul><li>팀원 누구나 팀 지갑으로 투자</li><li>받은 투자금은 다시 투자할 수 없어요</li><li>가장 많이 투자받은 프로젝트가 우승</li></ul>`, visual: '<span class="big-num">04</span>' },
    { step: 'STEP 5 · 1:1 대화', title: '사람들 탭에서<br><em>대화카드</em> 열기', body: '<ul><li>질문하고, 상대의 답을 한 줄로 기록</li><li>상대 폰에서는 상대가 내 답을 기록</li><li>대화한 사람 수로 네트워킹 순위</li></ul>', visual: '<span class="big-num">05</span>' },
    { step: '진행 순서', title: '오늘은<br><em>이렇게</em> 진행돼요', body: '<div class="flow"><div><b>01</b>가입 · 프로필 · 팀 만들기</div><div><b>02</b>투자 시작 — 둘러보고, 대화하고, 투자</div><div><b>03</b>마감 카운트다운</div><div><b>04</b>결과 발표 — 4위부터 1위까지</div></div>', visual: '' },
  ];
  function drawSlide() {
    const d = lastGuideData; if (!d) return;
    const list = slides(d); slideIndex = (slideIndex + list.length) % list.length;
    const s = list[slideIndex];
    $('main').innerHTML = `<div class="guide"><div class="slide"><div><p class="step">${s.step}</p><h2>${s.title}</h2>${s.body}</div><div class="visual">${s.visual}</div></div>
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
      main.innerHTML = podium({ ...d, ranking: d.ranking.filter((p) => p.rank > 1) }) ;
      const holder = main.querySelector('.p1 .who');
      let n = 0;
      clearInterval(drumTimer);
      drumTimer = setInterval(() => {
        n += 1;
        holder.innerHTML = `<span class="drum">${won(Math.floor(Math.random() * (d.ranking[0]?.received || 1e7)))}</span>`;
        if (n > 22) { clearInterval(drumTimer); drumTimer = null; main.innerHTML = podium(d, 1); confetti(); }
      }, 110);
      return;
    }
    if (drumTimer && d.reveal === 4) return;
    main.innerHTML = podium(d, revealChanged ? [null, null, 3, 2, 1][d.reveal] : null);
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
