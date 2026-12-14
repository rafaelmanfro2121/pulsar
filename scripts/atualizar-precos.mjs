// Atualiza os preços do ofertas.json lendo cada link de afiliado no Mercado Livre.
// Roda sozinho no GitHub a cada 12 horas (.github/workflows/precos.yml) e também pode ser rodado à mão:
//   node scripts/atualizar-precos.mjs
//
// Regras de segurança (nunca coloca um preço errado no ar):
//  - só aceita o preço se o anúncio aberto for o mesmo produto (nome confere com o título salvo);
//  - ignora mudanças absurdas (preço novo menor que 40% ou maior que 250% do anterior);
//  - se o link abrir o perfil vazio 3 vezes seguidas, o produto sai das listas e vai para removidos.json
//    (com tudo o que tinha, para poder voltar depois);
//  - se o Mercado Livre não responder, nada é alterado.
import fs from 'node:fs';

const FILE = new URL('../ofertas.json', import.meta.url);
const REMOVED = new URL('../removidos.json', import.meta.url);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const linkOf = (v) => (typeof v === 'string' ? v : v && v.link) || '';

async function readPage(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Accept: 'text/html' }, redirect: 'follow' });
  if (!r.ok) return { status: 'erro', why: 'HTTP ' + r.status };
  const h = await r.text();
  if (/perfil ainda est[aá] vazio/i.test(h) || /\/social\/[^/?"]+\/lists/.test(r.url)) return { status: 'vazio' };
  const i = h.indexOf('poly-component__title');
  if (i < 0) return { status: 'erro', why: 'página sem produto (bloqueio ou mudança no site)' };
  const title = (/poly-component__title[^>]*>([^<]+)/.exec(h.slice(i - 200)) || [])[1] || '';
  const end = h.indexOf('Ir para produto', i);
  const card = h.slice(i, end > i ? end : i + 8000);
  // lê o valor pela estrutura da página (parte inteira + centavos), não pelo texto do aria-label,
  // que o Mercado Livre já trocou de idioma ("reais" -> "reales") e quebrou a leitura
  const amount = (html) => {
    if (!html) return null;
    const f = /andes-money-amount__fraction[^>]*>([\d.]+)</.exec(html);
    if (!f) return null;
    const c = /andes-money-amount__cents[^>]*>(\d+)</.exec(html);
    return Number(f[1].replace(/\./g, '')) + (c ? Number(c[1]) / 100 : 0);
  };
  const block = (cls) => { const k = card.indexOf(cls); return k < 0 ? '' : card.slice(k, k + 1500); };
  const prev = block('andes-money-amount--previous');
  const curIdx = card.indexOf('poly-price__current');
  const now = amount(curIdx >= 0 ? card.slice(curIdx, curIdx + 1500) : card.replace(/<s [\s\S]*?<\/s>/, ''));
  return { status: 'ok', title: decode(title.trim()), preco: now, precoAntigo: amount(prev.split('</s>')[0]) };
}
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");

// tokens com número (modelo, capacidade, frequência), sem pontos: "3.600mhz" -> "3600mhz"
// unidades saem do token ("512gb" -> "512"), porque o anúncio às vezes escreve só o número
const tokens = (s) => String(s).toLowerCase().replace(/\./g, '').split(/[^a-z0-9]+/).filter((t) => /\d/.test(t) && t.length > 1)
  .map((t) => t.replace(/(gb|tb|mhz|ghz|hz|mb)$/, '')).filter((t) => t.length > 0);
function sameProduct(expected, got) {
  const want = tokens(expected); if (!want.length) return true;
  const compact = got.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]/g, '');
  const hit = want.filter((t) => compact.includes(t)).length;
  return hit / want.length >= 0.6;
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const links = new Map(); // link -> { titulo, preco }
for (const o of data.ofertas || []) if (o.link) links.set(o.link, { titulo: o.titulo, preco: o.preco });
for (const [k, v] of Object.entries(data.upgrades || {})) { const l = linkOf(v); if (l && !links.has(l)) links.set(l, { titulo: k, preco: v && v.preco }); }

const log = [];
let changed = 0; let failed = 0;
const gone = new Set();
for (const [link, ref] of links) {
  let res;
  for (let t = 0; t < 3; t++) {
    try { res = await readPage(link); } catch (e) { res = { status: 'erro', why: e.message }; }
    if (res.status === 'ok') break;
    await sleep(20000 + t * 20000); // espera antes de tentar de novo
  }
  if (res.status === 'vazio') { gone.add(link); log.push(`REMOVIDO  ${ref.titulo} (${link}): o link abre o perfil vazio`); continue; }
  if (res.status !== 'ok' || res.preco == null) { failed++; log.push(`SEM LEITURA ${ref.titulo}: ${res.why || 'preço não encontrado'}`); continue; }
  if (!sameProduct(ref.titulo, res.title)) { failed++; log.push(`IGNORADO  ${ref.titulo}: o link abriu "${res.title}"`); continue; }
  if (ref.preco && (res.preco < ref.preco * 0.4 || res.preco > ref.preco * 2.5)) { failed++; log.push(`IGNORADO  ${ref.titulo}: preço ${res.preco} muito diferente de ${ref.preco}`); continue; }
  for (const o of data.ofertas || []) if (o.link === link) {
    if (o.preco !== res.preco) { log.push(`PREÇO     ${o.titulo}: ${o.preco ?? '—'} -> ${res.preco}`); o.preco = res.preco; changed++; }
    if (res.precoAntigo && res.precoAntigo > res.preco) o.precoAntigo = res.precoAntigo; else delete o.precoAntigo;
  }
  for (const [k, v] of Object.entries(data.upgrades || {})) if (linkOf(v) === link) {
    const cur = typeof v === 'object' ? v.preco : null;
    if (cur !== res.preco) { data.upgrades[k] = { link, preco: res.preco }; if (!(data.ofertas || []).some((o) => o.link === link)) changed++; }
  }
  await sleep(8000); // devagar, para o Mercado Livre não bloquear
}

if (gone.size) {
  const removed = fs.existsSync(REMOVED) ? JSON.parse(fs.readFileSync(REMOVED, 'utf8')) : [];
  for (const o of (data.ofertas || []).filter((x) => gone.has(x.link))) removed.push({ quando: new Date().toISOString().slice(0, 10), oferta: o });
  for (const [k, v] of Object.entries(data.upgrades || {})) if (gone.has(linkOf(v))) { removed.push({ quando: new Date().toISOString().slice(0, 10), upgrade: k, valor: v }); data.upgrades[k] = ''; }
  data.ofertas = (data.ofertas || []).filter((x) => !gone.has(x.link));
  fs.writeFileSync(REMOVED, JSON.stringify(removed, null, 2) + '\n');
}
// se nada pôde ser lido (bloqueio geral), não mexe em nada
if (failed === links.size) { console.log('O Mercado Livre não respondeu a nenhum link. Nada foi alterado.\n' + log.join('\n')); process.exit(1); }
if (changed || gone.size) { data.atualizado = new Date().toISOString().slice(0, 10); fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n'); }
const resumo = `${links.size} links lidos · ${changed} preço(s) alterado(s) · ${gone.size} removido(s) · ${failed} sem leitura`;
console.log(resumo + '\n' + log.join('\n'));
const sum = process.env.GITHUB_STEP_SUMMARY;
if (sum) fs.appendFileSync(sum, `### Preços do Mercado Livre\n\n${links.size} links lidos · ${changed} preço(s) alterado(s) · ${gone.size} removido(s) · ${failed} sem leitura\n\n\`\`\`\n${log.join('\n') || 'nenhuma mudança'}\n\`\`\`\n`);
// leitura falhando em mais da metade: provavelmente o site mudou. Marca a execução como falha para alguém ver.
if (failed > links.size / 2) { console.log('Mais da metade dos links sem leitura: confira se o Mercado Livre mudou a página.'); process.exit(1); }
