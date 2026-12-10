// Caçador de ofertas: todo dia entra no Mercado Livre, vasculha cada segmento do cacador.json,
// escolhe as melhores ofertas (maior desconto, boa nota, muitas avaliações) e coloca no ofertas.json
// já com o seu link de afiliado. Roda sozinho no GitHub (.github/workflows/ofertas-diarias.yml)
// e também pode ser rodado à mão:  node scripts/cacar-ofertas.mjs
//
// Regras de segurança:
//  - nunca publica link sem a sua marcação de afiliado (matt_word / matt_tool);
//  - as ofertas que você colocou à mão nunca são mexidas (só as marcadas com "auto": true);
//  - se um segmento não puder ser lido hoje, as ofertas de ontem desse segmento continuam;
//  - se o Mercado Livre não responder a nada, nada é alterado.
import fs from 'node:fs';

const FILE = new URL('../ofertas.json', import.meta.url);
const CONF = new URL('../cacador.json', import.meta.url);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const DEBUG = process.env.DEBUG_HTML === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);
const decode = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const brl = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const conf = JSON.parse(fs.readFileSync(CONF, 'utf8'));
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const log = [];

// ---------- marcação de afiliado ----------
async function findAffiliate() {
  const a = conf.afiliado || {};
  if (a.matt_word && a.matt_tool) return { matt_word: String(a.matt_word), matt_tool: String(a.matt_tool), de: 'cacador.json' };
  // descobre sozinho abrindo um dos seus links meli.la (o redirecionamento carrega a sua marcação)
  const mine = [...(data.ofertas || []).map((o) => o.link), ...Object.values(data.upgrades || {}).map((v) => (typeof v === 'string' ? v : v && v.link))]
    .filter((l) => /^https:\/\/meli\.la\//.test(l || ''));
  for (const start of mine.slice(0, 6)) {
    let url = start;
    for (let hop = 0; hop < 8; hop++) {
      const p = new URL(url).searchParams;
      if (p.get('matt_word') && p.get('matt_tool')) return { matt_word: p.get('matt_word'), matt_tool: p.get('matt_tool'), de: start };
      let r;
      try { r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR' } }); } catch { break; }
      const loc = r.headers.get('location');
      if (!loc) {
        const h = r.status === 200 ? await r.text() : '';
        const w = /matt_word=([A-Za-z0-9_.-]+)/.exec(h); const t = /matt_tool=(\d+)/.exec(h);
        if (w && t) return { matt_word: w[1], matt_tool: t[1], de: start + ' (página)' };
        break;
      }
      url = new URL(loc, url).toString();
    }
    await sleep(2000);
  }
  return null;
}

// ---------- leitura da busca ----------
const slug = (t) => norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const money = (s) => { const m = /(\d[\d.]*) reais(?: com (\d+) centavos?)?/.exec(s); return m ? Number(m[1].replace(/\./g, '')) + (m[2] ? Number(m[2]) / 100 : 0) : null; };

function parseCards(html) {
  let starts = [...html.matchAll(/class="[^"]*\bpoly-card\b/g)].map((m) => m.index);
  if (!starts.length) starts = [...html.matchAll(/poly-component__title/g)].map((m) => m.index - 1500).filter((i, k, a) => k === 0 || i - a[k - 1] > 2000);
  const cards = [];
  for (let k = 0; k < starts.length; k++) {
    const chunk = html.slice(Math.max(0, starts[k]), starts[k + 1] ?? starts[k] + 12000);
    const tag = /<a\b[^>]*poly-component__title[^>]*>([\s\S]*?)<\/a>/.exec(chunk) || /<a\b[^>]*href="[^"]+"[^>]*>(?=[^<]*<\/a>)[\s\S]*?poly-component__title/.exec(chunk);
    if (!tag) continue;
    const href = (/href="([^"]+)"/.exec(tag[0]) || [])[1];
    const titulo = decode(tag[1] || '');
    if (!href || !titulo) continue;
    const labels = [...chunk.matchAll(/aria-label="([^"]*reais[^"]*)"/g)].map((m) => m[1]);
    const before = labels.find((l) => /^antes/i.test(l));
    const now = labels.find((l) => !/^antes/i.test(l) && !/\d+x\b|parcela/i.test(l)) || labels.find((l) => !/^antes/i.test(l));
    const img = (/<img\b[^>]*poly-component__picture[^>]*>/.exec(chunk) || /<img\b[^>]*>/.exec(chunk) || [''])[0];
    const imgUrl = [/data-src="([^"]+)"/, /\bsrc="(https:[^"]+)"/].map((re) => (re.exec(img) || [])[1]).find((u) => u && /mlstatic\.com/.test(u)) || '';
    const nota = Number(((/poly-reviews__rating[^>]*>\s*([\d.,]+)/.exec(chunk) || [])[1] || '').replace(',', '.')) || null;
    const aval = Number(((/poly-reviews__total[^>]*>\s*\(?\s*([\d.]+)/.exec(chunk) || [])[1] || '').replace(/\./g, '')) || 0;
    const vendidos = (/(\+?\s?[\d.]+\s?(?:mil)?) vendidos/.exec(decode(chunk)) || [])[1] || '';
    cards.push({
      titulo, href: href.replace(/&amp;/g, '&'), preco: now ? money(now) : null, precoAntigo: before ? money(before) : null,
      imagem: imgUrl.replace(/&amp;/g, '&'), nota, aval, vendidos: vendidos.trim(),
      freteGratis: /frete gr[aá]tis|envio gr[aá]tis/i.test(chunk), patrocinado: /patrocinad/i.test(chunk) || /click1\.mercadolivre|mclics/.test(href),
    });
  }
  return cards;
}

// link limpo do produto (sem rastreio de terceiros), só domínios do Mercado Livre
function productUrl(href) {
  let u; try { u = new URL(href, 'https://www.mercadolivre.com.br'); } catch { return null; }
  if (!/(^|\.)mercadolivre\.com\.br$/i.test(u.hostname) || /^click/i.test(u.hostname)) return null;
  const id = (/\/p\/(MLB\d+)/i.exec(u.pathname) || /(MLB-?\d+)/i.exec(u.pathname) || [])[1];
  if (!id) return null;
  return { url: u.origin + u.pathname, id: id.toUpperCase().replace('-', '') };
}

async function search(termo) {
  const url = `https://lista.mercadolivre.com.br/${slug(termo)}`;
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Accept: 'text/html' }, redirect: 'follow' });
      const h = r.ok ? await r.text() : '';
      if (DEBUG) { fs.mkdirSync(new URL('../debug/', import.meta.url), { recursive: true }); const i = Math.max(0, h.search(/poly-card|poly-component__title/) - 200); fs.writeFileSync(new URL(`../debug/${slug(termo)}.html`, import.meta.url), `<!-- ${r.status} ${r.url} len=${h.length} -->\n` + h.slice(i, i + 15000)); }
      const cards = parseCards(h);
      if (cards.length) return { cards };
      log.push(`  tentativa ${t + 1} em "${termo}": HTTP ${r.status}, ${h.length} bytes, nenhum produto lido`);
    } catch (e) { log.push(`  tentativa ${t + 1} em "${termo}": ${e.message}`); }
    await sleep(15000 + t * 15000);
  }
  return { cards: [], erro: true };
}

// ---------- escolha ----------
function pick(cards, b, usados) {
  const p = { ...conf.padrao, ...b };
  const exigir = (p.exigir || []).map(norm); const evitar = (p.evitar || []).map(norm);
  const ok = [];
  for (const c of cards) {
    if (c.patrocinado || !c.preco) continue;
    const prod = productUrl(c.href); if (!prod || usados.has(prod.id)) continue;
    const off = c.precoAntigo > c.preco ? Math.round((1 - c.preco / c.precoAntigo) * 100) : 0;
    const t = norm(c.titulo);
    if (off < (p.descontoMinimo ?? 0) || off > 85) continue; // > 85% costuma ser preço "de" inflado
    if (p.precoMin && c.preco < p.precoMin) continue;
    if (p.precoMax && c.preco > p.precoMax) continue;
    if (c.nota && p.notaMinima && c.nota < p.notaMinima) continue;
    if (exigir.some((w) => !t.includes(w)) || evitar.some((w) => t.includes(w))) continue;
    if (!/mlstatic\.com/.test(c.imagem)) continue;
    const score = off + (c.nota ? (c.nota - 4) * 10 : -3) + Math.log10(c.aval + 1) * 4 + (c.freteGratis ? 2 : 0);
    ok.push({ ...c, ...prod, off, score });
  }
  return ok.sort((a, b2) => b2.score - a.score).slice(0, p.quantidade ?? 3);
}

function describe(c) {
  const parts = [`${c.off}% OFF: de R$ ${brl(c.precoAntigo)} por R$ ${brl(c.preco)}`];
  if (c.nota) parts.push(`nota ${String(c.nota).replace('.', ',')}${c.aval ? ` (${c.aval.toLocaleString('pt-BR')} avaliações)` : ''}`);
  if (c.freteGratis) parts.push('frete grátis');
  return parts.join(' · ') + '.';
}

// ---------- execução ----------
const af = await findAffiliate();
if (!af) {
  console.log('Não achei a sua marcação de afiliado (matt_word e matt_tool). Preencha o bloco "afiliado" do cacador.json. Nada foi alterado.');
  process.exit(1);
}
log.push(`Afiliado: matt_word=${af.matt_word} matt_tool=${af.matt_tool} (de ${af.de})`);
const affLink = (url) => `${url}?matt_word=${encodeURIComponent(af.matt_word)}&matt_tool=${encodeURIComponent(af.matt_tool)}`;

const manuais = (data.ofertas || []).filter((o) => !o.auto);
const antigos = (data.ofertas || []).filter((o) => o.auto);
const usados = new Set(manuais.map((o) => (productUrl(o.link) || {}).id).filter(Boolean));
const novos = []; let lidos = 0;
for (const b of conf.buscas || []) {
  const nome = b.nome || b.termo;
  const { cards, erro } = await search(b.termo);
  if (erro) {
    const keep = antigos.filter((o) => o.busca === nome);
    novos.push(...keep); log.push(`SEM LEITURA ${nome}: mantidas ${keep.length} oferta(s) de antes`);
  } else {
    lidos++;
    const best = pick(cards, b, usados);
    for (const c of best) {
      usados.add(c.id);
      novos.push({ titulo: c.titulo, categoria: b.categoria || nome, preco: c.preco, precoAntigo: c.precoAntigo, descricao: describe(c), imagem: c.imagem, link: affLink(c.url), auto: true, busca: nome, encontrado: today });
    }
    log.push(`${nome}: ${cards.length} produtos lidos, ${best.length} escolhido(s)` + best.map((c) => `\n    - ${c.off}% R$ ${brl(c.preco)} ${c.titulo.slice(0, 70)}`).join(''));
  }
  await sleep(6000);
}

if (!lidos) { console.log('O Mercado Livre não respondeu a nenhuma busca. Nada foi alterado.\n' + log.join('\n')); process.exit(1); }
const limite = conf.limiteTotal ?? 30;
data.ofertas = [...manuais, ...novos.slice(0, limite)];
data.atualizado = today;
fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
const resumo = `${lidos}/${(conf.buscas || []).length} segmentos lidos · ${Math.min(novos.length, limite)} ofertas automáticas · ${manuais.length} manuais mantidas`;
console.log(resumo + '\n' + log.join('\n'));
const sum = process.env.GITHUB_STEP_SUMMARY;
if (sum) fs.appendFileSync(sum, `### Ofertas do dia\n\n${resumo}\n\n\`\`\`\n${log.join('\n')}\n\`\`\`\n`);
