const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
function tween(ms, fn, done) { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); fn(ease(k)); if (k < 1) requestAnimationFrame(step); else if (done) done(); }; requestAnimationFrame(step); }

addEventListener('scroll', () => $('#nav').classList.toggle('solid', scrollY > 20), { passive: true });
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
$$('.reveal').forEach((el) => io.observe(el));

/* ===== as ondas: cada linha é um segundo do processador =====
   As linhas nascem na frente e andam para o fundo. Trocar a chave muda só as novas,
   então dá para ver a calmaria empurrando a bagunça para longe. */
function ondas(cv, { modo = 0, lado = true } = {}) {
  const N = 46; const P = 130; const T = 16; const ctx = cv.getContext('2d');
  let m = modo; let W = 0; let H = 0; let linhas = []; let fluxo = 0; let turbo = 0; let vis = false; let ult = 0; let fase = Math.random() * 9;
  let mx = -1; let my = -1; let forca = 0; let raf = 0;
  const nucleos = Array.from({ length: T }, () => Math.random());
  const nova = () => {
    fase += 0.11; const y = new Float32Array(P + 1);
    for (let i = 0; i < T; i++) nucleos[i] = Math.max(0, Math.min(1, nucleos[i] + (Math.random() - 0.5) * 0.95));
    for (let i = 0; i <= P; i++) {
      const u = (i / P - 0.05) / 0.9; if (u <= 0 || u >= 1) continue;
      const env = Math.pow(Math.sin(u * Math.PI), 0.55); let v;
      if (m) { // calmo: poucos picos, largos, no ritmo
        const a = 0.33 + Math.sin(fase * 0.5) * 0.05; const b = 0.7 + Math.cos(fase * 0.37) * 0.05;
        v = 0.8 * Math.exp(-Math.pow((u - a) / 0.075, 2)) * (0.8 + 0.2 * Math.sin(fase * 1.7)) + 0.62 * Math.exp(-Math.pow((u - b) / 0.095, 2)) * (0.8 + 0.2 * Math.cos(fase * 1.3)) + 0.03 + 0.02 * Math.sin(u * 22 + fase);
      } else { // disputa: todos os núcleos pulando
        const p = u * (T - 1); const k = Math.floor(p); const f = p - k;
        v = lerp(nucleos[k], nucleos[Math.min(T - 1, k + 1)], f * f * (3 - 2 * f)) * 0.62 + (Math.random() < 0.09 ? Math.random() * 0.5 : Math.random() * 0.09);
      }
      y[i] = v * env;
    }
    return { y, m };
  };
  for (let i = 0; i < N; i++) linhas.push(nova());
  const medir = () => { const d = Math.min(1.6, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  const FUNDO = '#07080a';
  function desenhar() {
    const largo = lado && W > 900;
    ctx.fillStyle = FUNDO; ctx.fillRect(0, 0, W, H);
    const base = H - (largo ? 192 : lado ? 206 : 30); const alcance = largo ? H * 0.56 : lado ? Math.min(210, H * 0.3) : H * 0.62; const passo = alcance / N;
    const esq = largo ? W * 0.36 : -20; const altura = largo ? H * 0.27 : 110; const fr = fluxo % 1;
    ctx.lineJoin = 'round';
    for (let i = N - 1; i >= 0; i--) {
      const pos = i - 1 + fr; if (pos < -1) continue; const z = Math.max(0, pos) / N; const nasce = i === 0 ? fr : 1;
      const y0 = base - pos * passo; const rec = z * W * 0.06; const x0 = esq + rec; const lg = W + 40 - rec - x0; const L = linhas[i];
      const perto = my < 0 ? 0 : forca * Math.exp(-Math.pow((y0 - my - 20) / 60, 2));
      ctx.beginPath(); ctx.moveTo(x0, y0);
      for (let p = 0; p <= P; p++) { const x = x0 + (p / P) * lg; let v = L.y[p] * altura * (1 - z * 0.45); if (perto > 0.02) v += perto * 58 * Math.exp(-Math.pow((x - mx) / 70, 2)); ctx.lineTo(x, y0 - v * nasce); }
      ctx.fillStyle = FUNDO; ctx.fill();
      const a = Math.pow(1 - z, 1.4) * nasce;
      if (L.m) { ctx.strokeStyle = i < 5 ? '#c8ff2e' : '#eef2e4'; ctx.globalAlpha = i < 5 ? a * (1 - i * 0.15) : a * 0.62; } else { ctx.strokeStyle = i < 5 ? '#ff4d6d' : '#b9a7b0'; ctx.globalAlpha = i < 5 ? a * (1 - i * 0.15) : a * 0.5; }
      ctx.lineWidth = i < 2 ? 2 : 1.1; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (largo) { const g = ctx.createLinearGradient(esq - 20, 0, esq + W * 0.2, 0); g.addColorStop(0, FUNDO); g.addColorStop(1, 'rgba(7,8,10,0)'); ctx.fillStyle = g; ctx.fillRect(esq - 20, 0, W * 0.2 + 20, H); }
  }
  function quadro(t) {
    raf = 0; if (!vis) return;
    const dt = Math.min(0.05, (t - ult) / 1000); ult = t; turbo *= Math.pow(0.35, dt);
    const antes = Math.floor(fluxo); fluxo += dt * (2.6 + turbo); for (let i = Math.floor(fluxo) - antes; i > 0; i--) { linhas.unshift(nova()); linhas.pop(); }
    forca += ((my < 0 ? 0 : 1) - forca) * Math.min(1, dt * 6);
    desenhar(); raf = requestAnimationFrame(quadro);
  }
  medir(); desenhar();
  addEventListener('resize', () => { if (cv.clientWidth !== W || Math.abs(cv.clientHeight - H) > 90) { medir(); desenhar(); } });
  new IntersectionObserver((e) => { vis = e[0].isIntersecting; if (vis && !RM && !raf) { ult = performance.now(); raf = requestAnimationFrame(quadro); } }).observe(cv);
  if (matchMedia('(hover: hover)').matches) {
    const area = cv.parentElement;
    area.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; }, { passive: true });
    area.addEventListener('pointerleave', () => { my = -1; });
  }
  return { trocar(x) { m = x; if (RM) { linhas = linhas.map(nova); desenhar(); } else turbo = 26; } };
}
const topo = ondas($('#ondas'));
ondas($('#ondas2'), { modo: 1, lado: false });
const TXT = ['Dezenas de programas disputando o processador com o seu jogo.', 'O processador trabalha para o jogo. O resto espera a vez.'];
let mexeu = false;
const chavear = (x) => { topo.trocar(x); $('#hero').classList.toggle('on', !!x); $('#onda-txt').textContent = TXT[x]; $$('.chave button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.m === x)); };
$$('.chave button').forEach((b) => b.addEventListener('click', () => { mexeu = true; chavear(+b.dataset.m); }));
setTimeout(() => { if (!mexeu) chavear(1); }, 3200);

/* a tela do app deita e levanta conforme a página rola */
if (!RM) {
  const tela = $('#tela'); let marcado = false;
  const mover = () => { marcado = false; const r = tela.getBoundingClientRect(); const k = Math.max(0, Math.min(1, (r.top - innerHeight * 0.12) / (innerHeight * 0.75))); tela.style.setProperty('--k', k.toFixed(3)); };
  addEventListener('scroll', () => { if (!marcado) { marcado = true; requestAnimationFrame(mover); } }, { passive: true }); mover();
}
/* passos da partida acendem quando chegam ao meio da tela */
const ps = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const it = $$('.passos li'); const n = it.indexOf(e.target); it.forEach((x, i) => x.classList.toggle('on', i <= n)); } }), { rootMargin: '-45% 0px -45% 0px' });
$$('.passos li').forEach((li) => ps.observe(li));

/* ===== partida de exemplo: cada barra conta a rodada ===== */
$$('.fita button').forEach((b) => ['pointerenter', 'focus', 'click'].forEach((ev) => b.addEventListener(ev, () => { $$('.fita .sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); $('#pl-txt').textContent = b.dataset.t; })));

/* ===== réplica do app ===== */
(() => {
  $$('.mtab').forEach((t) => t.addEventListener('click', () => {
    $$('.mtab').forEach((x) => x.setAttribute('aria-selected', x === t));
    $$('.pane').forEach((p) => p.classList.toggle('on', p.id === t.dataset.p));
  }));
  const TW = [
    ['Mouse sem aceleração', 'Mira 1:1 com o movimento da mão', 'input lag', 9],
    ['Prioridade para jogos', 'Mais CPU e GPU para o jogo', 'fps', 10],
    ['Desligar gravação em segundo plano', 'A Game Bar para de gravar o tempo todo', 'fps', 8],
    ['Menos quadros na fila (NVIDIA)', 'A tela mostra o seu comando mais cedo', 'input lag', 8],
    ['Placa NVIDIA sem economizar', 'O clock não cai no meio da partida', 'menos travadas', 9],
    ['Sem propaganda no Windows', 'Iniciar e tela de bloqueio limpos', 'leveza', 6],
  ];
  let score = 40; const ring = $('#ring');
  const setScore = (v) => {
    const from = score; score = v;
    tween(700, (k) => ($('#ring-v').textContent = Math.round(lerp(from, v, k))));
    ring.style.strokeDashoffset = 238.8 * (1 - v / 100);
    ring.style.stroke = v >= 85 ? '#c8ff2e' : v >= 60 ? '#ffc93c' : '#ff4d6d';
    $('#ring-t').textContent = v >= 85 ? 'Sistema otimizado' : v >= 60 ? 'Quase lá' : 'Precisa de atenção';
  };
  $('#tws').innerHTML = TW.map(([t, d, p]) => `<div class="tw"><div class="t"><b>${t}</b><span>${d}</span></div><span class="pill">${p}</span><button class="sw" role="switch" aria-checked="false" aria-label="${t}"></button></div>`).join('');
  const recompute = () => { const els = $$('.tw'); setScore(40 + els.reduce((a, el, i) => a + (el.classList.contains('on') ? TW[i][3] : 0), 0) + (els.every((x) => x.classList.contains('on')) ? 10 : 0)); };
  $$('.tw .sw').forEach((s) => s.addEventListener('click', () => { const on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', on); s.closest('.tw').classList.toggle('on', on); recompute(); }));
  $('#all-on').addEventListener('click', () => $$('.tw').forEach((el, i) => setTimeout(() => { el.classList.add('on'); el.querySelector('.sw').setAttribute('aria-checked', true); recompute(); }, i * 170)));
  $('#play').addEventListener('click', () => { const items = $$('#tl .tl'); items.forEach((x) => x.classList.remove('on')); items.forEach((x, i) => setTimeout(() => x.classList.add('on'), 350 + i * 650)); });
  const CL = [['Cache do Chrome', 1.9], ['Cache de shaders (NVIDIA)', 1.3], ['Cache web da Steam', 0.7], ['Logs antigos do Windows', 0.5], ['Arquivos temporários', 0.3]];
  $('#scan').addEventListener('click', () => {
    const b = $('#scanbar'); const list = $('#cl'); list.innerHTML = ''; b.style.width = '0'; let total = 0;
    CL.forEach(([n, g], i) => setTimeout(() => {
      total += g; b.style.width = ((i + 1) / CL.length * 100) + '%'; $('#gb').textContent = total.toFixed(1) + ' GB';
      list.insertAdjacentHTML('beforeend', `<div class="cl"><span>${n}</span><b>${g.toFixed(1)} GB</b></div>`);
      if (i === CL.length - 1) setTimeout(() => { $$('#cl .cl b').forEach((x) => (x.innerHTML = '<span class="volt">limpo ✓</span>')); $('#gb').innerHTML = `<span class="volt">−${total.toFixed(1)} GB</span>`; }, 900);
    }, 300 + i * 380));
  });
  $('#speed').addEventListener('click', () => {
    const arc = $('#garc'); const v = $('#gv'); ['#np', '#nl', '#ng'].forEach((s) => ($(s).textContent = '…'));
    setTimeout(() => ($('#np').textContent = '6 ms'), 500);
    tween(2600, (k) => { const m = Math.round(527 * k + (k < 1 ? Math.random() * 25 : 0)); v.textContent = m; arc.style.strokeDashoffset = 314 * (1 - Math.min(1, m / 600)); }, () => { $('#nl').textContent = '9 ms'; $('#ng').textContent = 'A+'; });
  });
})();

/* ===== teste de reação ===== */
(() => {
  const el = $('#react'); let state = 'idle'; let t0 = 0; let tm = null; const res = [];
  const set = (cls, big, txt) => { el.className = 'react in ' + cls; $('#rv').innerHTML = big; $('#rt').innerHTML = txt; };
  const go = (e) => {
    if (state === 'idle' || state === 'done') { state = 'wait'; set('wait', '...', 'Espere ficar verde'); tm = setTimeout(() => { state = 'go'; t0 = performance.now(); set('go', 'AGORA!', 'Clique!'); }, 1300 + Math.random() * 2400); }
    else if (state === 'wait') { clearTimeout(tm); state = 'done'; set('', 'Cedo!', 'Calma! Clique para tentar de novo'); }
    else if (state === 'go') { const ms = Math.round(performance.now() - t0); res.push(ms); state = 'done'; const avg = Math.round(res.reduce((a, b) => a + b, 0) / res.length); set('', `${ms}<span style="font-size:22px"> ms</span>`, `Média de ${res.length}: <b>${avg} ms</b>. Clique para repetir.`); }
  };
  el.addEventListener('pointerdown', go);
  el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(e); } });
})();

$$('.gtab').forEach((t) => t.addEventListener('click', () => {
  $$('.gtab').forEach((x) => x.setAttribute('aria-selected', x === t));
  const img = $('#gal'); const nova = new Image(); nova.src = 'img/' + t.dataset.img + '.jpg';
  img.style.opacity = 0;
  Promise.all([nova.decode().catch(() => {}), new Promise((r) => setTimeout(r, 160))]).then(() => { if (t.getAttribute('aria-selected') !== 'true') return; img.src = nova.src; img.alt = `Tela ${t.textContent} do Pulsar`; img.style.opacity = 1; });
}));
const okLink = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(mercadolivre\.com\.br|mercadolibre\.com|meli\.la)$/i.test(x.hostname); } catch { return false; } };
fetch('ofertas.json?t=' + Date.now()).then((r) => r.json()).then((d) => {
  const offs = (d.ofertas || []).filter((o) => okLink(o.link) && o.precoAntigo > o.preco).map((o) => Math.round((1 - o.preco / o.precoAntigo) * 100));
  const hp = $('#hero-promo'); if (hp && offs.length) { hp.querySelector('b').textContent = Math.max(...offs) + '%'; hp.hidden = false; }
}).catch(() => {});
fetch('versao.json?t=' + Date.now()).then((r) => r.json()).then((v) => { $$('.ver').forEach((e) => (e.textContent = v.versao)); if (v.tamanho) $('#tam').textContent = Math.round(v.tamanho / 1048576) + ' MB'; }).catch(() => {});
