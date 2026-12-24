// Loja de promoções: o MESMO arquivo roda no app (renderer/loja.js) e no site (assets/loja.js).
// Quem manda na categoria e nos filtros é o título do produto, então o que o robô publica já entra
// no lugar certo sozinho. Filtro só mostra o que o título (ou o modelo) garante; sem certeza, não entra.
(() => {
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const slug = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const off = (o) => (o.precoAntigo > o.preco ? Math.round((1 - o.preco / o.precoAntigo) * 100) : 0);
  // primeira regra que bate; "todas" devolve todas as que batem
  const um = (t, regras) => { for (const [v, re] of regras) if (re.test(t)) return v; };
  const todas = (t, regras) => regras.filter(([, re]) => re.test(t)).map(([v]) => v);
  const num = (t, re) => { const m = t.match(re); return m ? parseFloat(m[1].replace(',', '.')) : null; };

  const MARCAS = ['ASUS', 'MSI', 'Gigabyte', 'Galax', 'Zotac', 'Palit', 'PowerColor', 'ASRock', 'Sapphire', 'XFX', 'Gainward', 'PNY', 'Clanm', 'Revenger', 'Kingston', 'Crucial', 'Corsair', 'G.Skill', 'XPG', 'Samsung', 'SanDisk', 'WD', 'Seagate', 'LG', 'AOC', 'TCL', 'Philips', 'Dell', 'Acer', 'Lenovo', 'Logitech', 'Redragon', 'Attack Shark', 'Razer', 'HyperX', 'Havit', 'JBL', 'QCY', 'Onikuma', 'Ajazz', 'Aula', 'Titorion', 'Warrior', 'Vinik', 'TP-Link', 'Huawei', 'Intelbras', 'Mercusys', 'Pichau', 'Mancer', 'Hayom', 'Rise Mode', 'Cooler Master', 'Gamemax', 'DeepCool', 'Kalkan', 'TGT', 'Healer', 'ThunderX3', 'Husky', 'X-Ray', 'Yuso', 'Vention'];
  const RE_MARCAS = MARCAS.map((m) => [m, new RegExp('(^|[^a-z0-9])' + semAcento(m).replace(/[.\-\s]/g, '[\\s.-]?') + '([^a-z0-9]|$)')]);
  const marca = (t) => um(t, RE_MARCAS) || (/quantum 100/.test(t) ? 'JBL' : undefined);
  const COR = [['Preto', /\bpret[oa]|\bblack\b/], ['Branco', /\bbranc[oa]|\bwhite\b|\bsnow\b/], ['Rosa', /\brosa\b|\bpink\b/], ['Azul', /\bazul\b/], ['Vermelho', /\bvermelh[oa]/], ['Cinza', /\bcinza\b|\bgrafite\b/], ['Roxo', /\brox[oa]|\bviolet|\blilas/]];
  const cor = (t) => todas(t, COR);

  // encaixe do processador: pelo título ou, quando ele não diz, pelo modelo
  const encaixe = (t) => {
    const e = um(t, [['AM5', /\bam5\b/], ['AM4', /\bam4\b/], ['LGA 2011-3', /2011-?3/], ['LGA 1851', /\b1851\b/], ['LGA 1700', /\b(lga ?)?1700\b/], ['LGA 1200', /\b(lga ?)?1200\b/], ['LGA 1151', /(lga ?|\b)1151\b/], ['LGA 1150', /(lga ?|\b)1150\b/], ['LGA 1155', /(lga ?|\b)1155\b/]]);
    if (e) return e;
    const ry = t.match(/ryzen \d ?(\d)\d{3}/); if (ry) return +ry[1] <= 5 ? 'AM4' : 'AM5';
    if (/\b[ab](320|350|450|520|550)m?|x[45]70/.test(t)) return 'AM4';
    if (/\b[abx](620|650|670|840|850|870)m?/.test(t)) return 'AM5';
    if (/\b(h61|b75)/.test(t)) return 'LGA 1155';
    if (/h81/.test(t)) return 'LGA 1150';
    if (/\bh310/.test(t)) return 'LGA 1151';
    const i = t.match(/\bi[3579][ -]?(\d{4,5})[a-z]*/); if (!i) return;
    const g = +(i[1].length === 5 ? i[1].slice(0, 2) : i[1][0]);
    return g <= 3 ? 'LGA 1155' : g === 4 ? 'LGA 1150' : g >= 6 && g <= 9 ? 'LGA 1151' : g <= 11 && g >= 10 ? 'LGA 1200' : g >= 12 && g <= 14 ? 'LGA 1700' : undefined;
  };
  const ladoCpu = (t) => { const e = encaixe(t); return e ? (/^AM/.test(e) ? 'AMD' : 'Intel') : um(t, [['AMD', /\bamd\b|ryzen/], ['Intel', /\bintel\b|xeon/]]); };
  const ddr = (t) => um(t, [['DDR5', /ddr ?\/? ?5|pc5/], ['DDR4', /ddr ?\/? ?4|pc4/], ['DDR3', /ddr ?3|pc3|1333d3/]]);
  const faixa = (n, fs) => { if (n == null) return; for (const [ate, nome] of fs) if (n <= ate) return nome; };

  // [id, nome, frase, foto preferida, filtros: [nome, função(título)]]
  const CATS = [
    ['placas-de-video', 'Placas de vídeo', 'A peça que mais muda o FPS.', /rtx 50[678]0/, [
      ['Fabricante', (t) => um(t, [['NVIDIA', /nvidia|geforce|\b(rtx|gtx|gt) ?-?\d/], ['AMD', /radeon|\brx ?-?\d{3,4}|\bamd\b/], ['Intel', /\barc\b/]])],
      ['Linha', (t) => um(t, [['RTX 50', /rtx ?50\d0|geforce 50\d0/], ['RTX 40', /rtx ?40\d0/], ['RTX 30', /rtx ?30\d0/], ['RTX 20', /rtx ?20\d0/], ['GTX e GT', /\bgtx? ?-?\d|geforce g ?\d/], ['RX 9000', /rx ?-?9\d{3}/], ['RX 7000', /rx ?-?7\d{3}/], ['RX 6000', /rx ?-?6\d{3}/], ['RX 500', /rx ?-?5\d0\b/]])],
      ['Memória', (t) => { const n = num(t, /\b(\d{1,2}) ?gb?\b/); return n ? n + ' GB' : undefined; }]]],
    ['processadores', 'Processadores', 'Mais FPS mínimo e menos travada em jogo competitivo.', /9800x3d|5800x3d/, [
      ['Fabricante', ladoCpu],
      ['Linha', (t) => um(t, [['Ryzen 9', /ryzen 9/], ['Ryzen 7', /ryzen 7/], ['Ryzen 5', /ryzen 5/], ['Ryzen 3', /ryzen 3/], ['Core i9', /\bi9/], ['Core i7', /\bi7/], ['Core i5', /\bi5/], ['Core i3', /\bi3/], ['Xeon', /xeon/]])],
      ['Encaixe', encaixe]]],
    ['monitores', 'Monitores', 'De 144 Hz para cima, o jogo parece outro.', /odyssey|ultragear|agon/, [
      ['Tamanho', (t) => faixa(num(t, /(\d{2}(?:[.,]\d)?) ?(?:"|”|''|’’|pol)/) ?? num(t, /\b(19|2[0-9]|3[0-9]|4[0-9])\b(?! ?(?:hz|w))/), [[22.9, 'Até 22"'], [25.9, '24" e 25"'], [28.9, '27"'], [99, '32" ou mais']])],
      ['Taxa', (t) => faixa(num(t, /(\d{2,3}) ?hz/), [[99, 'Até 75 Hz'], [143, '100 a 120 Hz'], [170, '144 a 165 Hz'], [239, '180 a 200 Hz'], [999, '240 Hz ou mais']])],
      ['Resolução', (t) => um(t, [['4K', /\b4k\b|\buhd\b/], ['Quad HD', /\bqhd|quad hd|\b1440p|\b2k\b|agon quad/], ['Full HD', /full ?hd|\bfhd|1080/]])],
      ['Tela', (t) => todas(t, [['IPS', /\bips\b|telaips/], ['Curva', /\bcurv[oa]/]])],
      ['Marca', marca]]],
    ['mouses', 'Mouses', 'Mira mais precisa e pulso descansado.', /attack shark|redragon|g203/, [
      ['Conexão', (t) => um(t, [['Sem fio', /sem fio|wireless|bluetooth|tri[ -]?mode|dual[ -]?mode|2\.4/], ['Com fio', /com fio|\busb\b|g203/]])],
      ['Tipo', (t) => um(t, [['Vertical', /vertical/], ['Gamer', /gamer|para jogos/]]) || 'Dia a dia'],
      ['Marca', marca]]],
    ['teclados', 'Teclados', 'Resposta rápida em cada tecla.', /aula|ajazz|fizz/, [
      ['Tipo', (t) => um(t, [['Kit com mouse', /teclado (e )?mouse/], ['Magnético', /magnetic/], ['Membrana', /membrana|semi ?mecanico/], ['Mecânico', /mecanico|switch/]])],
      ['Tamanho', (t) => um(t, [['60% e 65%', /\b6[058]%|\bx68|\b68\b|\b6[05] ?%/], ['75% e 80%', /\b(75|80) ?%|layout 75|\btkl\b/]])],
      ['Marca', marca]]],
    ['mousepads', 'Mousepads', 'Espaço de sobra para baixar a sensibilidade.', /90 ?x ?40/, [
      ['Tamanho', (t) => um(t, [['90 x 40 cm', /90 ?x ?40/], ['80 x 30 cm', /80 ?x ?30/], ['70 x 30 cm', /70 ?x ?30/]])], ['Marca', marca]]],
    ['audio', 'Headsets', 'Ouça o passo antes de ver o inimigo.', /zeus|quantum/, [
      ['Tipo', (t) => (/suporte/.test(t) ? 'Suporte' : 'Headset')],
      ['Conexão', (t) => (/suporte/.test(t) ? undefined : um(t, [['Sem fio', /bluetooth|sem fio|wireless/], ['Com fio', /com fio|\busb\b|\bp[23]\b/]]))],
      ['Marca', marca]]],
    ['memoria', 'Memória RAM', 'Adeus travada com jogo, Discord e navegador abertos.', /trident|fury beast/, [
      ['Para', (t) => um(t, [['Notebook', /notebook|sodimm|\bct\w*[sb]f/], ['PC', /desktop|\bpc\b|fury beast|trident|udimm|u-dimm|kvr\d+[nd]/]])],
      ['Tipo', (t) => ddr(t) || um(t, [['DDR4', /ddr4/]])],
      ['Tamanho', (t) => { const n = num(t, /\b(\d{1,3}) ?gb\b/); return n ? n + ' GB' : undefined; }],
      ['Marca', marca]]],
    ['armazenamento', 'SSDs', 'Windows ligando e mapa carregando num instante.', /nv3 1 ?tb/, [
      ['Capacidade', (t) => { const m = t.match(/\b(\d{1,4}) ?(gb|tb)\b/); if (!m) return; return faixa(m[2] === 'tb' ? m[1] * 1000 : +m[1], [[256, 'Até 256 GB'], [512, '500 GB'], [1024, '1 TB'], [99999, '2 TB ou mais']]); }],
      ['Tipo', (t) => um(t, [['Externo', /externo|portatil/], ['M.2 NVMe', /nvme|m\.?2/], ['SATA', /sata/]])],
      ['Marca', marca]]],
    ['placas-mae', 'Placas-mãe', 'A base certa para o processador que você quer.', /tuf|aorus|steel legend/, [
      ['Para processador', ladoCpu], ['Encaixe', encaixe],
      ['Memória', (t) => ddr(t) || { AM4: 'DDR4', AM5: 'DDR5', 'LGA 1155': 'DDR3', 'LGA 1150': 'DDR3' }[encaixe(t)]],
      ['Marca', marca]]],
    ['fontes', 'Fontes', 'Energia estável para a placa render tudo.', /corsair|core reactor/, [
      ['Potência', (t) => faixa(num(t, /(\d{3,4}) ?w\b/) ?? num(t, /\bp(\d{3})g\b/), [[500, 'Até 500 W'], [699, '600 e 650 W'], [2000, '750 W ou mais']])],
      ['Selo 80 Plus', (t) => um(t, [['Gold', /\bgold\b/], ['Bronze', /bronze/], ['White', /80 plus white/]])],
      ['Marca', marca]]],
    ['gabinetes', 'Gabinetes', 'Ventilação boa e o setup com a sua cara.', /aquario/, [
      ['Estilo', (t) => um(t, [['Aquário', /aquar/], ['Lateral de vidro', /vidro/], ['Compacto', /slim|office|compacto/]])],
      ['Cor', cor], ['Marca', marca]]],
    ['refrigeracao', 'Refrigeração', 'PC frio não perde desempenho no meio da partida.', /360/, [
      ['Tipo', (t) => um(t, [['Water cooler', /water ?cooler/], ['Air cooler', /air ?cooler|cooler/], ['Fan', /\bfan/]])],
      ['Tamanho', (t) => um(t, [['360 mm', /360/], ['240 mm', /240/], ['120 mm', /120/]])]]],
    ['cadeiras', 'Cadeiras', 'Conforto para aguentar a noite inteira.', /thunderx3|omega|tempest/, [
      ['Cor', cor],
      ['Tem', (t) => todas(t, [['Apoio para os pés', /apoio (de|para|para os|para a) ?(pes|perna)|apoio para os pes/], ['Massagem', /massag/], ['Som Bluetooth', /bluetooth/], ['LED', /\bled\b/]])],
      ['Marca', marca]]],
    ['rede', 'Internet e Wi-Fi', 'Sinal forte e ping sem susto.', /ex3000|aginet|mr80x/, [
      ['Tipo', (t) => um(t, [['Repetidor', /repetidor/], ['Kit mesh', /\bdeco\b/], ['Modem 4G', /\b4g\b/], ['Roteador', /roteador|wifi/]])],
      ['Wi-Fi', (t) => um(t, [['Wi-Fi 7', /wi-?fi ?7/], ['Wi-Fi 6', /wi-?fi ?6|\bax ?\d/]])],
      ['Marca', marca]]],
    ['cabos', 'Cabos e adaptadores', 'O cabo certo libera os Hz do seu monitor.', /displayport 1\.4/, [
      ['Tipo', (t) => todas(t, [['HDMI', /hdmi/], ['DisplayPort', /displayport/], ['USB-C', /usb-?c\b|tipo c\b/], ['VGA e DVI', /\bvga\b|\bdvi\b/], ['Áudio', /\brca\b|\bp[23]\b/]])],
      ['Comprimento', (t) => { const c = /\b\d+ ?cm\b/.test(t) ? 0.5 : num(t, /(\d+(?:[.,]\d+)?) ?(?:m\b|metros?)/); return faixa(c, [[2, 'Até 2 m'], [5, '3 a 5 m'], [99, '10 m ou mais']]); }],
      ['Marca', marca]]],
    ['notebooks-e-pcs', 'Notebooks e PCs', 'Pronto para jogar, é só ligar.', /nitro|alienware/, [
      ['Tipo', (t) => (/notebook/.test(t) ? 'Notebook' : 'PC de mesa')], ['Marca', marca]]],
  ].map(([id, nome, frase, foto, filtros]) => ({ id, nome, frase, foto, filtros: filtros.map(([n, f]) => ({ nome: n, id: slug(n), f })) }));
  const PELO_NOME = { cabos: 'cabos', audio: 'audio', monitores: 'monitores', rede: 'rede', notebooks: 'notebooks-e-pcs', computadores: 'notebooks-e-pcs', armazenamento: 'armazenamento', processadores: 'processadores', 'placas-mae': 'placas-mae', 'placas-de-video': 'placas-de-video', memoria: 'memoria', refrigeracao: 'refrigeracao', gabinetes: 'gabinetes', cadeiras: 'cadeiras', fontes: 'fontes' };

  function categoriaDe(o) {
    const t = semAcento(o.titulo); const c = slug(o.categoria);
    if (c === 'perifericos') return /^cabo\b/.test(t) ? 'cabos' : /mouse ?pad|deskpad/.test(t) ? 'mousepads' : /teclado/.test(t) ? 'teclados' : /mouse/.test(t) ? 'mouses' : /headset|fone/.test(t) ? 'audio' : c;
    return PELO_NOME[c] || c || 'outros';
  }

  const NICE = [30, 50, 100, 150, 200, 300, 400, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000, 10000];
  function faixasDePreco(itens) {
    if (itens.length < 6) return [];
    const p = itens.map((o) => o.preco).sort((a, b) => a - b); const perto = (x) => NICE.reduce((m, n) => (Math.abs(n - x) < Math.abs(m - x) ? n : m));
    const [a, b] = [perto(p[Math.floor(p.length / 3)]), perto(p[Math.floor((p.length * 2) / 3)])]; const r = (n) => 'R$ ' + n.toLocaleString('pt-BR');
    return a === b ? [[0, a, 'Até ' + r(a)], [a, Infinity, 'Acima de ' + r(a)]] : [[0, a, 'Até ' + r(a)], [a, b, `${r(a)} a ${r(b)}`], [b, Infinity, 'Acima de ' + r(b)]];
  }

  function preparar(ofertas) {
    const lista = ofertas.map((o) => { const t = semAcento(o.titulo); return { ...o, _t: t, _off: off(o), _cat: categoriaDe(o), _sec: /^suporte/.test(t) ? 1 : 0 }; }); // suporte de headset vem depois dos headsets
    const conhecidas = CATS.map((c) => ({ ...c, itens: lista.filter((o) => o._cat === c.id) }));
    const novas = [...new Set(lista.map((o) => o._cat))].filter((id) => !CATS.some((c) => c.id === id)) // categoria nova do robô aparece sozinha
      .map((id) => ({ id, nome: lista.find((o) => o._cat === id).categoria || 'Outros', frase: '', foto: null, filtros: [{ nome: 'Marca', id: 'marca', f: marca }], itens: lista.filter((o) => o._cat === id) }));
    const cats = [...conhecidas, ...novas].filter((c) => c.itens.length);
    for (const c of cats) {
      const fx = faixasDePreco(c.itens);
      c.filtros = [...c.filtros, { nome: 'Preço', id: 'preco', ordem: fx.map((x) => x[2]), f: (_t, o) => (fx.find(([a, b]) => o.preco > a && o.preco <= b) || [])[2] }];
      for (const o of c.itens) { o._f = {}; for (const f of c.filtros) { const v = f.f(o._t, o); o._f[f.id] = v == null ? [] : Array.isArray(v) ? v : [v]; } }
      const comFoto = c.itens.filter((o) => o.imagem); c.capa = (c.foto && comFoto.find((o) => c.foto.test(o._t))) || comFoto[0] || c.itens[0];
      c.itens.sort((a, b) => b._off - a._off);
    }
    return { lista, cats };
  }
  const grandeza = (v) => (parseFloat(v.replace(/^\D+/, '')) || 0) * (/ TB/.test(v) ? 1000 : 1);
  const passa = (o, sel, menos) => Object.entries(sel).every(([id, vs]) => id === menos || !vs.length || vs.some((v) => (o._f[id] || []).includes(v)));
  // opções de cada filtro com a contagem do que sobra ao clicar
  function opcoes(cat, sel) {
    return cat.filtros.map((f) => {
      const tot = {}; for (const o of cat.itens) for (const v of o._f[f.id]) tot[v] = tot[v] || 0;
      for (const o of cat.itens) if (passa(o, sel, f.id)) for (const v of o._f[f.id]) tot[v]++;
      const geral = (v) => cat.itens.filter((o) => o._f[f.id].includes(v)).length;
      let vs = Object.keys(tot);
      if (f.ordem) vs = f.ordem.filter((v) => v in tot);
      else if (f.id === 'marca') vs = vs.filter((v) => geral(v) > 1 || vs.length < 5).sort((a, b) => geral(b) - geral(a)).slice(0, 10);
      else if (/^\d+ GB$/.test(vs[0] || '')) vs.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      else if (['tamanho', 'taxa', 'capacidade', 'potencia', 'comprimento', 'resolucao'].includes(f.id)) vs.sort((a, b) => (/^Até/.test(b) - /^Até/.test(a)) || grandeza(a) - grandeza(b) || a.localeCompare(b));
      else vs.sort((a, b) => geral(b) - geral(a));
      return { id: f.id, nome: f.nome, valores: vs.map((v) => ({ v, n: tot[v], on: (sel[f.id] || []).includes(v) })).filter((x) => x.n || x.on) }; // o que daria zero nem aparece
    }).filter((f) => f.valores.length > 1 || f.valores.some((x) => x.on));
  }
  const buscar = (lista, q) => { const ps = semAcento(q).split(/\s+/).filter(Boolean); return lista.filter((o) => ps.every((p) => (o._t + ' ' + semAcento(o.categoria)).includes(p))); };
  const ORDENS = { off: (a, b) => a._sec - b._sec || b._off - a._off, low: (a, b) => a.preco - b.preco, high: (a, b) => b.preco - a.preco };

  // ---------------------------------------------------------------- tela
  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SETA = I('<path d="M5 12h14M13 6l6 6-6 6"/>'); const VOLTA = I('<path d="M19 12H5M11 6l-6 6 6 6"/>'); const LUPA = I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'); const X = I('<path d="M6 6l12 12M18 6L6 18"/>');
  // foto na versão leve do Mercado Livre; se ela falhar, volta para a original
  const leve = (u) => String(u || '').replace('NP_2X_', 'NP_').replace(/-F(-[a-z0-9-]+)?\.(webp|jpg)$/i, '-O.webp');
  const foto = (o, grande) => (o.imagem ? `<img src="${esc(grande ? o.imagem : leve(o.imagem))}" data-orig="${esc(o.imagem)}" alt="" loading="lazy" decoding="async">` : '');

  // opts: { url: guarda categoria e filtros no endereço (site), abrir(link): abre pelo app, topo(): rola para o começo }
  function montar(root, dados, opts = {}) {
    const { lista, cats } = preparar(dados); const POR_VEZ = 24;
    const est = { cat: null, sel: {}, q: '', ord: 'off', lim: POR_VEZ };
    const alvo = (o) => (opts.abrir ? `role="link" tabindex="0" data-link="${esc(o.link)}"` : `href="${esc(o.link)}" target="_blank" rel="sponsored noopener"`);
    const T = opts.abrir ? 'div' : 'a';
    const cartao = (o) => `<${T} class="lj-item" ${alvo(o)}><span class="lj-foto">${foto(o)}${o._off ? `<b class="lj-off">-${o._off}%</b>` : ''}</span>
      <span class="lj-txt"><span class="lj-tit">${esc(o.titulo)}</span><span class="lj-preco"><b>${brl(o.preco)}</b>${o.precoAntigo > o.preco ? `<s>${brl(o.precoAntigo)}</s>` : ''}</span>
      <span class="lj-ir"><span>Ver no Mercado Livre</span><span>Ver oferta</span></span></span></${T}>`;
    const grade = (itens) => `<div class="lj-grade">${itens.map(cartao).join('')}</div>`;
    const vazio = (msg) => `<div class="lj-vazio"><p>${msg}</p><button class="lj-bt" data-limpar>Limpar filtros</button></div>`;
    const mais = (n) => (n > est.lim ? `<button class="lj-bt lj-mais" data-mais>Ver mais ${Math.min(POR_VEZ, n - est.lim)}</button>` : '');
    const itensTxt = (n) => `${n} ${n === 1 ? 'oferta' : 'ofertas'}`;

    root.classList.add('lj');
    root.innerHTML = `<div class="lj-topo"><label class="lj-busca">${LUPA}<input type="search" placeholder="Ex.: RTX 5060 ou 144Hz" aria-label="Buscar nas promoções" autocomplete="off" spellcheck="false"></label>
      <label class="lj-ord">Ordenar<select><option value="off">Maior desconto</option><option value="low">Menor preço</option><option value="high">Maior preço</option></select></label></div><div class="lj-corpo"></div>`;
    const corpo = root.querySelector('.lj-corpo'); const busca = root.querySelector('input'); const ord = root.querySelector('select');

    // cartões largos: os dois primeiros e quantos faltarem para fechar as fileiras de quatro
    const nLargos = 2 + ((4 - ((cats.length + 2) % 4)) % 4); const largos = new Set([0, 1, 6, 11, 14].slice(0, nLargos));
    const inicio = () => `<div class="lj-cats" role="navigation" aria-label="Categorias">${cats.map((c, i) => `<button class="lj-cat${largos.has(i) ? ' larga' : ''}" data-cat="${c.id}"><span class="lj-corte">${foto(c.capa)}</span><span class="lj-nome"><b>${esc(c.nome)}</b><i>${itensTxt(c.itens.length)}</i></span></button>`).join('')}</div>
      ${cats.map((c) => `<section class="lj-sec"><header><div><h2>${esc(c.nome)}</h2>${c.frase ? `<p>${esc(c.frase)}</p>` : ''}</div>${c.itens.length > 4 ? `<button class="lj-bt" data-cat="${c.id}" aria-label="Ver todas de ${esc(c.nome)}">Ver todas (${c.itens.length})${SETA}</button>` : ''}</header>${grade([...c.itens].sort(ORDENS[est.ord]).slice(0, 4))}</section>`).join('')}`;

    const resultado = () => {
      const c = cats.find((x) => x.id === est.cat); const base = est.q ? buscar(c ? c.itens : lista, est.q) : c.itens;
      const itens = (c ? base.filter((o) => passa(o, est.sel)) : base).slice().sort(ORDENS[est.ord]);
      const ligados = Object.values(est.sel).flat().length;
      const filtros = c ? opcoes(c, est.sel) : [];
      return `<button class="lj-volta" data-inicio>${VOLTA}Todas as categorias</button>
        <header class="lj-cab"><h2>${c ? esc(c.nome) : `Resultados para "${esc(est.q)}"`}</h2>${c && c.frase ? `<p>${esc(c.frase)}</p>` : ''}</header>
        ${filtros.length ? `<div class="lj-filtros">${filtros.map((f) => `<div class="lj-f" role="group" aria-label="${esc(f.nome)}"><span>${esc(f.nome)}</span><div>${f.valores.map((x) => `<button class="lj-chip" aria-pressed="${x.on}" data-f="${f.id}" data-v="${esc(x.v)}">${esc(x.v)}<i>${x.n}</i></button>`).join('')}</div></div>`).join('')}</div>` : ''}
        <div class="lj-conta" aria-live="polite"><b>${itensTxt(itens.length)}</b>${ligados ? `<button class="lj-limpa" data-limpar>${X}Limpar filtros</button>` : ''}</div>
        ${itens.length ? grade(itens.slice(0, est.lim)) + mais(itens.length) : vazio(c ? 'Nada com essa combinação agora. As ofertas mudam todo dia.' : 'Não achei essa peça nas promoções de hoje.')}`;
    };
    // ao redesenhar, o foco do teclado e a rolagem lateral dos filtros continuam onde estavam
    const desenhar = () => {
      const a = document.activeElement; const chave = a && a.dataset && a.dataset.f ? [a.dataset.f, a.dataset.v] : null;
      const rol = [...corpo.querySelectorAll('.lj-f > div')].map((e) => [e.parentElement.getAttribute('aria-label'), e.scrollLeft]);
      if (opts.mudou) opts.mudou(!!(est.cat || est.q));
      corpo.innerHTML = est.cat || est.q ? resultado() : inicio();
      for (const [n, x] of rol) { const e = [...corpo.querySelectorAll('.lj-f')].find((y) => y.getAttribute('aria-label') === n); if (e) e.lastElementChild.scrollLeft = x; }
      if (chave) { const b = [...corpo.querySelectorAll('[data-f]')].find((x) => x.dataset.f === chave[0] && x.dataset.v === chave[1]); if (b) b.focus({ preventScroll: true }); }
    };
    // endereço: #placas-de-video?fabricante=NVIDIA (dá para mandar o link já filtrado)
    const endereco = (novo) => {
      if (!opts.url) return;
      const p = new URLSearchParams(); for (const [k, v] of Object.entries(est.sel)) if (v.length) p.set(k, v.join('|'));
      const h = est.cat ? '#' + est.cat + (p.toString() ? '?' + p : '') : location.pathname + location.search;
      history[novo ? 'pushState' : 'replaceState'](null, '', h);
    };
    const lerEndereco = () => {
      const [id, q] = decodeURIComponent(location.hash.slice(1).split('?')[0]) ? [location.hash.slice(1).split('?')[0], location.hash.split('?')[1] || ''] : ['', ''];
      est.cat = cats.some((c) => c.id === id) ? id : null; est.sel = {}; est.lim = POR_VEZ; est.q = ''; busca.value = '';
      if (est.cat) for (const [k, v] of new URLSearchParams(q)) est.sel[k] = v.split('|');
      desenhar();
    };
    const topo = () => (opts.topo ? opts.topo() : root.scrollIntoView({ block: 'start' }));
    const irPara = (id) => { est.cat = id; est.sel = {}; est.q = ''; busca.value = ''; est.lim = POR_VEZ; desenhar(); endereco(true); topo(); };
    const abrir = (e) => { const l = opts.abrir && e.target.closest('[data-link]'); if (l) opts.abrir(l.dataset.link); return !!l; };

    corpo.addEventListener('click', (e) => {
      if (abrir(e)) return;
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cat) irPara(b.dataset.cat);
      else if ('inicio' in b.dataset) irPara(null);
      else if ('mais' in b.dataset) { est.lim += POR_VEZ; desenhar(); }
      else if ('limpar' in b.dataset) { est.sel = {}; est.q = ''; busca.value = ''; est.lim = POR_VEZ; desenhar(); endereco(); }
      else if (b.dataset.f) {
        const s = est.sel[b.dataset.f] || []; est.sel[b.dataset.f] = s.includes(b.dataset.v) ? s.filter((x) => x !== b.dataset.v) : [...s, b.dataset.v];
        est.lim = POR_VEZ; desenhar(); endereco();
      }
    });
    corpo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-link]')) abrir(e); });
    corpo.addEventListener('error', (e) => { const i = e.target; if (i.tagName !== 'IMG') return; if (i.src !== i.dataset.orig) i.src = i.dataset.orig; else i.remove(); }, true);
    busca.addEventListener('input', () => { est.q = busca.value.trim(); est.lim = POR_VEZ; desenhar(); });
    ord.addEventListener('change', () => { est.ord = ord.value; est.lim = POR_VEZ; desenhar(); });
    if (opts.url) { addEventListener('popstate', lerEndereco); lerEndereco(); } else desenhar();
    return { lista, cats };
  }

  const Loja = { montar, preparar, opcoes, passa, buscar, categoriaDe, off, leve };
  if (typeof module !== 'undefined' && module.exports) module.exports = Loja; else globalThis.Loja = Loja;
})();
