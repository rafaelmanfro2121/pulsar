// Traz para este app os produtos aprovados no Robô de Ofertas
// (https://rafaelmanfro2121.github.io/robo-ofertas/). Cada aprovado já teve o link de afiliado
// conferido: o meli.la abre exatamente aquele produto.
//
// Só ACRESCENTA: nunca mexe nem apaga o que já está na lista. Pula o que já existe (mesmo link ou
// mesmo código MLB) e o que já foi removido antes (link morto não volta).
// Em seguida o robô de preços do app confere o preço de tudo, inclusive dos novos.
//
// Uso: node scripts/importar-aprovados.mjs <app> <arquivo-da-lista> <arquivo-dos-removidos>
//   ex.: node scripts/importar-aprovados.mjs trupace public/ofertas.json data/ofertas-removidas.json
import fs from 'node:fs';

const [app, ARQ, REMOVIDOS] = process.argv.slice(2);
if (!app || !ARQ) { console.error('uso: node scripts/importar-aprovados.mjs <app> <lista.json> [removidos.json]'); process.exit(1); }
const FONTE = `https://raw.githubusercontent.com/rafaelmanfro2121/robo-ofertas/main/aprovados/${app}.json`;
const hoje = new Date().toISOString().slice(0, 10);

let aprovados = [];
try {
  const r = await fetch(`${FONTE}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  aprovados = await r.json();
  if (!Array.isArray(aprovados)) throw new Error('formato inesperado');
} catch (e) {
  console.log(`Robô de Ofertas indisponível (${e.message}): nada importado desta vez.`);
  process.exit(0);
}

const data = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
data.ofertas = data.ofertas || [];
let removidos = [];
try { removidos = REMOVIDOS ? JSON.parse(fs.readFileSync(REMOVIDOS, 'utf8')) : []; } catch {}
const links = new Set([...data.ofertas.map((o) => o.link), ...removidos.map((r) => r.oferta && r.oferta.link).filter(Boolean)]);
const mlbs = new Set(data.ofertas.map((o) => o.mlb).filter(Boolean));

// texto curto que aparece embaixo do título: o resumo do catálogo, ou os fatos que fizeram o robô escolher
function descricao(a) {
  const r = (a.resumoCatalogo || '').replace(/\s+/g, ' ').trim();
  if (r) { const frase = r.split(/(?<=[.!?])\s/)[0]; return frase.length <= 180 ? frase : frase.slice(0, 177).replace(/\s+\S*$/, '') + '…'; }
  const fatos = [];
  if (a.avaliacao) fatos.push(`Nota ${a.avaliacao.toFixed(1).replace('.', ',')} de quem comprou${a.avaliacoes ? ` (${a.avaliacoes.toLocaleString('pt-BR')} avaliações)` : ''}`);
  if (a.posicao) fatos.push(`entre os mais vendidos da categoria`);
  if (a.freteGratis) fatos.push('frete grátis');
  if (a.lojaOficial) fatos.push('loja oficial');
  return fatos.length ? fatos.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.' : undefined;
}

const novos = [];
for (const a of aprovados) {
  if (!a || !a.link || !a.titulo || !(a.preco > 0)) continue;
  if (links.has(a.link) || (a.mlb && mlbs.has(a.mlb))) continue;
  const o = { titulo: a.titulo.trim(), link: a.link, preco: a.preco };
  if (a.precoDe && a.precoDe > a.preco) o.precoAntigo = a.precoDe;
  if (a.imagem) o.imagem = a.imagem;
  const d = descricao(a); if (d) o.descricao = d;
  if (a.categoria) o.categoria = a.categoria;
  if (a.mlb) o.mlb = a.mlb;
  o.entrouEm = hoje;
  novos.push(o); links.add(a.link); if (a.mlb) mlbs.add(a.mlb);
}

if (novos.length) {
  data.ofertas.push(...novos);
  data.atualizado = hoje;
  fs.writeFileSync(ARQ, JSON.stringify(data, null, 2) + '\n');
}
const msg = `${novos.length} produto(s) novo(s) do Robô de Ofertas · ${data.ofertas.length} na lista`;
console.log(msg + (novos.length ? '\n' + novos.map((n) => `  + ${n.titulo}`).join('\n') : ''));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Robô de Ofertas\n\n${msg}\n\n`);
