// Link Demo Day — 화면 보조 스크립트. 모든 기능은 JS 없이도 기본 폼으로 동작한다.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  let serverOffset = 0;

  // 중복 제출 방지 + 확인창
  $$('form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      const question = form.dataset.confirm;
      if (question && !confirm(question)) { event.preventDefault(); return; }
      if (form.dataset.busy) { event.preventDefault(); return; }
      form.dataset.busy = '1';
      const button = event.submitter || $('button:not([type="button"])', form);
      if (button) { button.classList.add('is-busy'); button.dataset.label = button.textContent; button.textContent = '처리 중…'; }
      setTimeout(() => { delete form.dataset.busy; if (button) { button.classList.remove('is-busy'); button.textContent = button.dataset.label; } }, 8000);
    });
  });

  // 투자 완료 배너: 몇 초 뒤 사라지고, 새로고침해도 다시 뜨지 않게 주소의 ?done= 을 지운다
  const done = $('.done');
  if (done) {
    if (location.search.includes('done=')) history.replaceState(null, '', location.pathname);
    setTimeout(() => { done.classList.add('is-hiding'); setTimeout(() => done.remove(), 450); }, 3500);
  }

  // 카운트다운
  const pad = (n) => String(n).padStart(2, '0');
  function tickCountdowns() {
    $$('[data-countdown]').forEach((el) => {
      const left = Math.max(0, Number(el.dataset.countdown) - (Date.now() + serverOffset));
      const s = Math.floor(left / 1000);
      el.textContent = left ? `${pad(Math.floor(s / 60))}:${pad(s % 60)}` : '마감';
    });
  }
  if ($('[data-countdown]')) { tickCountdowns(); setInterval(tickCountdowns, 1000); }

  // 상태 폴링: 행사 단계가 바뀌면 배너, 숫자는 제자리에서 갱신
  const state = document.body.dataset.state;
  const banner = $('[data-state-banner]');
  async function poll() {
    if (!document.hidden && state) {
      try {
        const res = await fetch('/api/live', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          serverOffset = data.now - Date.now();
          if (data.received) for (const [id, text] of Object.entries(data.received)) $$(`[data-live="received-${id}"]`).forEach((el) => { el.textContent = text; });
          if (data.available) $$('[data-live="available"]').forEach((el) => { el.textContent = data.available; });
          if (data.key !== state && banner) banner.hidden = false;
        }
      } catch { /* 네트워크 끊김: 다음 주기에 재시도 */ }
    }
    setTimeout(poll, 15000 + Math.random() * 10000);
  }
  if (state && !location.pathname.startsWith('/admin')) setTimeout(poll, 3000 + Math.random() * 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state) setTimeout(poll, 500); });
  $('[data-reload]')?.addEventListener('click', () => location.reload());

  // 운영자 화면 자동 새로고침(입력 중이 아닐 때만)
  const auto = $('[data-autorefresh]');
  if (auto) {
    setInterval(() => {
      const active = document.activeElement;
      if (!document.hidden && !(active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName))) location.reload();
    }, Number(auto.dataset.autorefresh) * 1000);
  }

  // 목록 검색(클라이언트 필터) + 페이지 번호(목록에 data-paged="한 페이지 개수"가 있으면)
  // 보던 페이지는 주소의 ?page= 에 남겨, 상세를 보고 뒤로 와도 그 페이지로 돌아온다.
  $$('[data-filter]').forEach((input) => {
    const items = () => $$(input.dataset.filter);
    const commonOnly = $('[data-common-only]');
    const list = items()[0]?.parentElement;
    const size = Number(list?.dataset.paged) || 0;
    let pager = null;
    let page = Math.max(1, Number(new URLSearchParams(location.search).get('page')) || 1);
    if (size) {
      pager = document.createElement('nav');
      pager.className = 'pager';
      pager.setAttribute('aria-label', '페이지');
      list.after(pager);
      pager.addEventListener('click', (event) => {
        const button = event.target.closest('[data-page]');
        if (!button || button.disabled) return;
        page = Number(button.dataset.page);
        apply();
        const head = $('.section-head');
        if (head) head.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
      });
    }
    // 페이지가 많으면 1 … 4 5 6 … 9 처럼 줄인다
    const numbers = (pages) => [...Array(pages).keys()].map((i) => i + 1)
      .filter((n) => pages <= 7 || n === 1 || n === pages || Math.abs(n - page) <= 1)
      .flatMap((n, i, arr) => (i && n - arr[i - 1] > 1 ? ['…', n] : [n]));
    function apply() {
      const q = input.value.trim().toLowerCase();
      const matched = items().filter((li) => {
        const text = (li.querySelector('[data-search]') || li).dataset.search || li.textContent.toLowerCase();
        return (!q || text.includes(q)) && (!commonOnly?.checked || li.dataset.common === '1');
      });
      const pages = size ? Math.max(1, Math.ceil(matched.length / size)) : 1;
      page = Math.min(page, pages);
      const visible = new Set(size ? matched.slice((page - 1) * size, page * size) : matched);
      items().forEach((li) => { li.hidden = !visible.has(li); });
      const empty = $('[data-empty]');
      if (empty) empty.hidden = matched.length > 0 || items().length === 0;
      if (pager) {
        pager.hidden = pages <= 1;
        pager.innerHTML = [
          `<button type="button" class="pager-step" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="이전 페이지">‹</button>`,
          ...numbers(pages).map((n) => (n === '…' ? '<span class="pager-gap">…</span>'
            : `<button type="button" data-page="${n}" ${n === page ? 'class="is-on" aria-current="page"' : ''}>${n}</button>`)),
          `<button type="button" class="pager-step" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="다음 페이지">›</button>`,
        ].join('');
        const url = new URL(location.href);
        if (page > 1) url.searchParams.set('page', page); else url.searchParams.delete('page');
        history.replaceState(null, '', url);
      }
    }
    input.addEventListener('input', () => { page = 1; apply(); });
    commonOnly?.addEventListener('change', () => { page = 1; apply(); });
    apply();
  });

  // 태그 선택 칩
  $$('[data-tag-picker]').forEach((picker) => {
    const input = $('input', picker);
    const key = (t) => t.toLowerCase().replace(/[\s#·.\-_/]/g, '');
    const list = () => input.value.split(/[,#\n]/).map((t) => t.trim()).filter(Boolean);
    $$('[data-tag]', picker).forEach((chip) => chip.addEventListener('click', () => {
      const tag = chip.dataset.tag;
      const current = list();
      const has = current.some((t) => key(t) === key(tag));
      input.value = (has ? current.filter((t) => key(t) !== key(tag)) : [...current, tag]).join(', ');
      chip.classList.toggle('is-on', !has);
    }));
  });

  // 투자 금액 칩
  $$('[data-invest]').forEach((form) => {
    const input = $('input[name="man"]', form);
    const submit = $('[data-invest-label]', form);
    const max = Number(input.max);
    const label = () => {
      const v = Number(input.value) || 0;
      const text = v >= 10000 ? `${Math.floor(v / 10000)}억 ${v % 10000 ? `${(v % 10000).toLocaleString()}만` : ''}`.trim() : `${v.toLocaleString()}만`;
      submit.textContent = v ? `${text}원 투자하기` : submit.dataset.investLabel;
    };
    $$('[data-add]', form).forEach((b) => b.addEventListener('click', () => { input.value = Math.min(max, (Number(input.value) || 0) + Number(b.dataset.add)); label(); }));
    $$('[data-set]', form).forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.set; label(); }));
    input.addEventListener('input', label);
  });

  // 초대 링크 복사·공유
  $$('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
    const value = $('[data-copy-source]', button.parentElement).value;
    try {
      if (navigator.share && /Mobi/.test(navigator.userAgent)) await navigator.share({ title: 'LINK UP 팀 초대', url: value });
      else { await navigator.clipboard.writeText(value); button.textContent = '복사됨'; setTimeout(() => { button.textContent = '복사'; }, 1500); }
    } catch { /* 공유 취소 */ }
  }));

  // 이미지: 휴대폰 사진을 1200px JPEG로 줄여 전송
  $$('[data-image-input]').forEach((input) => {
    const form = input.form;
    const target = $('[data-image-data]', form);
    const preview = $('[data-image-preview]', form);
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        let quality = 0.82;
        let data = canvas.toDataURL('image/jpeg', quality);
        while (data.length > 850000 && quality > 0.4) { quality -= 0.12; data = canvas.toDataURL('image/jpeg', quality); }
        target.value = data;
        preview.src = data;
        preview.hidden = false;
        input.value = ''; // 원본 파일은 보내지 않는다
      } catch { alert('이미지를 읽지 못했어요. 다른 사진을 골라 주세요.'); }
    });
  });

  // 커피챗 카드 덱
  const deck = $('[data-deck]');
  if (deck) {
    const cards = $$('[data-card]', deck);
    let index = Number(deck.dataset.start) || 0;
    const show = (i) => {
      index = (i + cards.length) % cards.length;
      cards.forEach((c, n) => { c.hidden = n !== index; });
      const url = new URL(location.href);
      url.searchParams.set('q', index);
      history.replaceState(null, '', url);
    };
    const go = (selector, fn) => $(selector, deck)?.addEventListener('click', (e) => { e.preventDefault(); fn(); });
    go('[data-deck-prev]', () => show(index - 1));
    go('[data-deck-next]', () => show(index + 1));
    go('[data-deck-random]', () => { let n = index; while (cards.length > 1 && n === index) n = Math.floor(Math.random() * cards.length); show(n); });
    $('[data-deck-show]', deck)?.addEventListener('click', () => document.body.classList.add('is-showing'));
    let startX = null;
    let swiped = false;
    $('.deck', deck).addEventListener('click', () => { if (!swiped) document.body.classList.remove('is-showing'); swiped = false; });
    $('.deck', deck).addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    $('.deck', deck).addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      swiped = Math.abs(dx) > 50;
      if (swiped) show(index + (dx < 0 ? 1 : -1));
      startX = null;
    });
  }
})();
