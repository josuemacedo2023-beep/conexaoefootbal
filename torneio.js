// Regras do campeonato (sem nada de WhatsApp aqui)
const FORMATOS = { liga: 'Pontos corridos', idavolta: 'Pontos corridos ida e volta',
  mata: 'Mata-mata', grupos: 'Grupos + mata-mata', suico: 'Sistema suíço', champions: 'Fase de liga + mata-mata' };

function criar(formato) {
  if (!FORMATOS[formato]) throw new Error('Formatos: ' + Object.keys(FORMATOS).join(', '));
  return { formato, times: [], jogos: [], rodada: 0, fase: 'inscricao', campeao: null, grupos: [], proxId: 1 };
}

function inscrever(t, dono, nome) {
  nome = nome.trim().slice(0, 25);
  if (t.fase !== 'inscricao') throw new Error('Inscrições encerradas.');
  if (!nome) throw new Error('Use: !inscrever Nome do time');
  if (t.times.some(x => x.dono === dono)) throw new Error('Você já está inscrito.');
  if (t.times.some(x => x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Esse nome já existe.');
  t.times.push({ dono, nome });
}

const embaralhar = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function novoJogo(t, a, b, extra) {
  t.jogos.push({ id: t.proxId++, a, b, placar: null, pendente: null, ...extra });
}

// Todos contra todos (método do círculo)
function todosContraTodos(t, ids, idaVolta, extra) {
  const l = [...ids];
  if (l.length % 2) l.push(null);
  const n = l.length;
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = l[i], b = l[n - 1 - i];
      if (a === null || b === null) continue;
      novoJogo(t, a, b, { ...extra, rodada: r + 1 });
      if (idaVolta) novoJogo(t, b, a, { ...extra, rodada: r + n });
    }
    l.splice(1, 0, l.pop());
  }
}

function tabela(t, ids, jogos) {
  const s = new Map(ids.map(i => [i, { i, p: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }]));
  for (const g of jogos) {
    if (!g.placar) continue;
    const lados = [[g.a, g.placar[0], g.placar[1]], [g.b, g.placar[1], g.placar[0]]];
    for (const [id, pro, contra] of lados) {
      const x = s.get(id);
      if (!x) continue;
      if (g.b === null) { x.p += 3; continue; } // folga no suíço
      x.j++; x.gp += pro; x.gc += contra;
      if (pro > contra) { x.v++; x.p += 3; } else if (pro === contra) { x.e++; x.p++; } else x.d++;
    }
  }
  return [...s.values()].sort((a, b) =>
    b.p - a.p || b.v - a.v || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp || a.i - b.i);
}

// Chave do mata-mata. ids em ordem de cabeça de chave; null = passa direto
function mataMata(t, ids) {
  let ordem = [1];
  while (ordem.length < ids.length) {
    const s = ordem.length * 2 + 1;
    ordem = ordem.flatMap(x => [x, s - x]);
  }
  t.chave = ordem.map(p => ids[p - 1] ?? null);
  t.fase = 'mata';
  rodadaMata(t);
}

function rodadaMata(t) {
  t.rodada++;
  for (let i = 0; i < t.chave.length; i += 2) {
    const [a, b] = [t.chave[i], t.chave[i + 1]];
    if (a !== null && b !== null) novoJogo(t, a, b, { rodada: t.rodada, mata: true });
  }
}

function rodadaSuica(t) {
  t.rodada++;
  const ids = t.times.map((_, i) => i);
  const ordem = tabela(t, ids, t.jogos).map(x => x.i);
  const jogaram = (a, b) => t.jogos.some(g => (g.a === a && g.b === b) || (g.a === b && g.b === a));
  let folga = null;
  if (ordem.length % 2) {
    folga = [...ordem].reverse().find(i => !t.jogos.some(g => g.a === i && g.b === null)) ?? ordem.at(-1);
    ordem.splice(ordem.indexOf(folga), 1);
  }
  // procura pares sem repetir; se não der, permite repetir
  const parear = (l, repetir) => {
    if (!l.length) return [];
    const [a, ...resto] = l;
    for (const b of resto) {
      if (!repetir && jogaram(a, b)) continue;
      const r = parear(resto.filter(x => x !== b), repetir);
      if (r) return [[a, b], ...r];
    }
    return null;
  };
  for (const [a, b] of parear(ordem, false) || parear(ordem, true)) novoJogo(t, a, b, { rodada: t.rodada });
  if (folga !== null) novoJogo(t, folga, null, { rodada: t.rodada, placar: [0, 0] });
}

function sortear(t) {
  if (t.fase !== 'inscricao') throw new Error('Já foi sorteado.');
  const min = t.formato === 'grupos' ? 6 : (t.formato === 'suico' || t.formato === 'champions') ? 4 : 2;
  if (t.times.length < min) throw new Error(`Mínimo de ${min} inscritos.`);
  if (t.times.length > 64) throw new Error('Máximo de 64 inscritos.');
  const ids = embaralhar(t.times.map((_, i) => i));
  if (t.formato === 'mata') return mataMata(t, ids);
  if (t.formato === 'suico' || t.formato === 'champions') {
    t.fase = 'suico';
    t.totalRodadas = Math.ceil(Math.log2(ids.length));
    return rodadaSuica(t);
  }
  if (t.formato === 'grupos') {
    const q = Math.max(2, Math.floor(ids.length / 4));
    t.grupos = Array.from({ length: q }, (_, g) => ids.filter((_, i) => i % q === g));
    t.grupos.forEach((l, g) => todosContraTodos(t, l, false, { grupo: g }));
    t.fase = 'grupos';
    return;
  }
  todosContraTodos(t, ids, t.formato === 'idavolta', {});
  t.fase = 'liga';
}

function registrar(t, id, a, b, pen) {
  const g = t.jogos.find(x => x.id === id);
  if (!g || g.b === null) throw new Error('Jogo não encontrado.');
  if (g.placar) throw new Error('Esse jogo já foi confirmado.');
  if (g.mata && a === b && (!pen || pen[0] === pen[1]))
    throw new Error('Mata-mata não tem empate. Ex: !resultado ' + id + ' 2x2 p5x4');
  return { g, placar: [a, b], pen: g.mata && a === b ? pen : null };
}

function confirmar(t, id) {
  const g = t.jogos.find(x => x.id === id);
  if (!g?.pendente) throw new Error('Não há resultado pendente nesse jogo.');
  g.placar = g.pendente.placar;
  g.pen = g.pendente.pen;
  g.pendente = null;
  avancar(t);
}

const vencedor = g => {
  const [a, b] = g.placar[0] !== g.placar[1] ? g.placar : g.pen;
  return a > b ? g.a : g.b;
};

function avancar(t) {
  if (t.jogos.some(g => !g.placar)) return;
  const ids = t.times.map((_, i) => i);
  if (t.fase === 'liga') return fim(t, tabela(t, ids, t.jogos)[0].i);
  if (t.fase === 'suico') {
    if (t.rodada < t.totalRodadas) return rodadaSuica(t);
    const ordem = tabela(t, ids, t.jogos).map(x => x.i);
    if (t.formato !== 'champions') return fim(t, ordem[0]);
    const n = ordem.length, corte = n >= 24 ? 16 : n >= 12 ? 8 : 4;
    return mataMata(t, ordem.slice(0, corte));
  }
  if (t.fase === 'grupos') {
    const tabs = t.grupos.map((l, g) => tabela(t, l, t.jogos.filter(j => j.grupo === g)));
    const primeiros = tabs.map(x => x[0].i), segundos = tabs.map(x => x[1].i);
    // com 2 grupos: 1A x 2B e 1B x 2A
    if (t.grupos.length > 2) segundos.push(segundos.shift());
    return mataMata(t, [...primeiros, ...segundos]);
  }
  if (t.fase === 'mata') {
    const proxima = [];
    for (let i = 0; i < t.chave.length; i += 2) {
      const [a, b] = [t.chave[i], t.chave[i + 1]];
      if (a === null || b === null) proxima.push(a ?? b);
      else proxima.push(vencedor(t.jogos.find(g => g.mata && g.rodada === t.rodada && g.a === a && g.b === b)));
    }
    t.chave = proxima;
    if (proxima.length === 1) return fim(t, proxima[0]);
    rodadaMata(t);
  }
}

function fim(t, id) { t.fase = 'fim'; t.campeao = id; }

export { FORMATOS, criar, sortear, registrar, confirmar, tabela };
