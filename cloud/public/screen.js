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
    const colors = ['#ffe65a', '#5941f5', '#8b7bff', '#ffffff'];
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
    $('stats').innerHTML = `참가자 <b>${d.stats.people}</b> · 프로젝트 <b>${d.stats.projects}</b> · 투자 <b>${d.stats.trades}</b>회`;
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

  function render(d, revealChanged) {
    header(d);
    const main = $('main');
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
