(() => {
  const phrases = ['添加待办...', '记下今天想做的事...', '有什么新计划？', '想到什么随时记一条...'];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let phrase = 0;
  let chars = 0;
  let timer = 0;
  let phase = 'type';

  function composer() { return document.getElementById('composer'); }

  function ensure(form) {
    if (!form) return;
    if (!form.querySelector(':scope > .orb-lead')) {
      const lead = document.createElement('div');
      lead.className = 'orb-lead';
      lead.setAttribute('aria-hidden', 'true');
      lead.innerHTML = '<span class="orb-ball"></span><span class="orb-split"></span>';
      form.append(lead);
    }
    if (!form.querySelector(':scope > .orb-ph')) {
      const ph = document.createElement('div');
      ph.className = 'orb-ph';
      ph.setAttribute('aria-hidden', 'true');
      ph.innerHTML = '<span class="orb-ph-text"></span><span class="orb-ph-caret">|</span>';
      form.append(ph);
    }
  }

  function state() {
    const form = composer();
    if (!form) return null;
    const wrap = form.querySelector(':scope > div');
    const ta = form.querySelector('textarea');
    if (!wrap || !ta) return null;
    const compact = wrap.classList.contains('compact');
    const editing = (ta.placeholder || '').includes('修改');
    const empty = !ta.value;
    return { form, wrap, ta, compact, editing, empty };
  }

  function paint() {
    const s = state();
    if (!s) return;
    ensure(s.form);
    const showLead = s.compact;
    const showPh = s.compact && s.empty && !s.editing;
    if (s.form.classList.contains('orb-on') !== showLead) s.form.classList.toggle('orb-on', showLead);
    if (s.form.classList.contains('orb-typing') !== showPh) s.form.classList.toggle('orb-typing', showPh);
    const text = s.form.querySelector('.orb-ph-text');
    const caret = s.form.querySelector('.orb-ph-caret');
    if (!text) return;
    if (reduce.matches) {
      if (text.textContent !== phrases[0]) text.textContent = phrases[0];
      if (caret) caret.hidden = true;
    } else {
      const next = phrases[phrase].slice(0, chars); if (text.textContent !== next) text.textContent = next;
      if (caret) caret.hidden = false;
    }
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(tick, ms);
  }

  function tick() {
    const s = state();
    const active = s && s.compact && s.empty && !s.editing && !reduce.matches && !document.hidden;
    if (!active) {
      paint();
      schedule(400);
      return;
    }
    const full = phrases[phrase];
    if (phase === 'type') {
      if (chars < full.length) {
        chars += 1;
        paint();
        schedule(75);
        return;
      }
      phase = 'hold';
      paint();
      schedule(2200);
      return;
    }
    phrase = (phrase + 1) % phrases.length;
    chars = 0;
    phase = 'type';
    paint();
    schedule(75);
  }

  let queued = false;
  const obs = new MutationObserver(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; paint(); }); });
  function boot() {
    const form = composer();
    if (form) obs.observe(form, { childList: true, subtree: true, attributes: true, characterData: false });
    obs.observe(document.querySelector('footer') || document.body, { childList: true, subtree: true });
    document.addEventListener('input', paint, true);
    paint();
    schedule(75);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

