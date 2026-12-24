import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, collection, onSnapshot, addDoc, setDoc, getDoc, getDocs, deleteDoc, writeBatch, runTransaction } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./config.js";
import * as T from "./torneio.js";

const TIPOS = {
  brasileirao: ['Brasileirão', 'idavolta'], copa_mundo: ['Copa do Mundo', 'grupos'],
  champions: ['Champions', 'champions'], copa_brasil: ['Copa do Brasil', 'mata'],
  mundial: ['Mundial de Clubes', 'mata'], turno: ['Liga de turno único', 'liga']
};

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb), db = getFirestore(fb);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const aviso = m => $('#msg').textContent = m;
const erro = e => aviso('⚠️ ' + (e.code === 'permission-denied' ? 'Ação não permitida (time já escolhido ou sem permissão).' : e.message));

let user = null, admin = false, times = [], camps = [], aberto = null;
let insc = [], vagas = [], placares = {}, parar = [];

const lista = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
onSnapshot(collection(db, 'times'), s => { times = lista(s).sort((a, b) => a.nome.localeCompare(b.nome)); desenhar(); }, erro);
onSnapshot(collection(db, 'campeonatos'), s => { camps = lista(s).sort((a, b) => b.criado - a.criado); desenhar(); }, erro);
onAuthStateChanged(auth, async u => {
  user = u; admin = false;
  if (u) admin = (await getDoc(doc(db, 'admins', u.uid))).exists();
  desenhar();
});

function abrir(id) {
  parar.forEach(f => f()); parar = []; aberto = id; insc = []; vagas = []; placares = {};
  if (id) {
    const sub = n => collection(db, 'campeonatos', id, n);
    parar = [
      onSnapshot(sub('inscricoes'), s => { insc = lista(s); desenhar(); }, erro),
      onSnapshot(sub('vagas'), s => { vagas = lista(s); desenhar(); }, erro),
      onSnapshot(sub('placares'), s => { placares = Object.fromEntries(lista(s).map(p => [p.id, p])); desenhar(); }, erro)
    ];
  }
  desenhar();
}

const logo = nome => {
  const x = times.find(t => t.nome === nome);
  return x?.logo?.startsWith('data:image/')
    ? `<img class="logo" alt="" src="${esc(x.logo)}">`
    : `<span class="logo">${esc(nome.slice(0, 2).toUpperCase())}</span>`;
};

// mantém o que foi digitado quando a tela atualiza
function desenhar() {
  const digitado = [...document.querySelectorAll('#app input[id], #app select[id]')]
    .filter(e => e.type !== 'file' && e.dataset.mudou).map(e => [e.id, e.value]);
  $('#conta').innerHTML = user
    ? `<small>${esc(user.displayName)}${admin ? ' (admin)' : ''}</small> <button class="sec" data-a="sair">Sair</button>`
    : '<button data-a="entrar">Entrar com Google</button>';
  const c = camps.find(x => x.id === aberto);
  $('#app').innerHTML = c ? telaCamp(c) : telaInicio();
  for (const [id, v] of digitado) { const e = document.getElementById(id); if (e) { e.value = v; e.dataset.mudou = 1; } }
}

function telaInicio() {
  let h = '<section><h2>Campeonatos</h2>' + (camps.map(c =>
    `<div class="linha"><span><b>${esc(c.nome)}</b><br><small>${esc(TIPOS[c.tipo]?.[0])} · ${c.status === 'inscricao' ? 'inscrições abertas' : c.status === 'fim' ? 'encerrado' : 'em andamento'}</small></span><button data-a="abrir" data-i="${esc(c.id)}">Abrir</button></div>`
  ).join('') || '<small>Nenhum campeonato ainda.</small>') + '</section>';
  if (!admin) return h + (user ? `<small>Seu ID: ${esc(user.uid)}</small>` : '');
  h += `<section><h2>Novo campeonato</h2><input id="cnome" placeholder="Nome (ex: Brasileirão 2027)" maxlength="40">
    <select id="ctipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
    <button data-a="novo">Criar</button></section>`;
  h += `<section><h2>Times e logos</h2><div class="linha"><input id="tnome" placeholder="Nome do time (ex: Santos)" maxlength="25"><button data-a="time">Adicionar</button></div>` +
    times.map(t => `<div class="linha">${logo(t.nome)}<span>${esc(t.nome)}</span><label><small>Trocar logo</small><br><input type="file" accept="image/png,image/jpeg,image/webp" data-logo="${esc(t.id)}"></label><button class="sec" data-a="deltime" data-i="${esc(t.id)}">Excluir</button></div>`).join('') + '</section>';
  return h;
}

function telaCamp(c) {
  const t = c.estado ? JSON.parse(c.estado) : null;
  let h = `<button class="sec" data-a="voltar">← Campeonatos</button><section><h2>${esc(c.nome)}</h2><small>${esc(TIPOS[c.tipo]?.[0])}</small></section>`;
  if (!t) {
    const meu = insc.find(i => i.id === user?.uid);
    const ocupados = vagas.map(v => v.id);
    if (!user) h += '<section>Entre com Google para se inscrever.</section>';
    else if (meu) h += '<section>✅ Você está inscrito.<button class="sec" data-a="desinscrever">Cancelar minha inscrição</button></section>';
    else h += `<section><h2>Inscreva-se</h2><input id="jog" maxlength="25" placeholder="Seu nick no eFootball"><select id="tm"><option value="">Escolha seu time</option>${times.filter(x => !ocupados.includes(x.id)).map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select><button data-a="inscrever">Participar</button></section>`;
    h += `<section><h2>Inscritos (${insc.length})</h2>` + insc.map(i => {
      const tm = times.find(x => x.id === i.timeId)?.nome || '?';
      return `<div class="linha">${logo(tm)}<span>${esc(tm)}<br><small>${esc(i.jogador)}</small></span>${admin ? `<button class="sec" data-a="remover" data-i="${esc(i.id)}">Remover</button>` : ''}</div>`;
    }).join('') + (admin ? '<button data-a="sortear">Encerrar inscrições e sortear</button>' : '') + '</section>';
  } else {
    const nome = i => t.times[i].nome;
    const rotulo = i => `${logo(nome(i))}${esc(nome(i))} <small>(${esc(t.times[i].jogador)})</small>`;
    if (t.fase === 'fim') h += `<section><h2>🏆 Campeão</h2><div>${rotulo(t.campeao)}</div></section>`;
    else h += '<section><h2>Rodada atual</h2>' + Object.keys(c.abertos).map(Number).sort((a, b) => a - b).map(id => {
      const g = t.jogos.find(j => j.id === id), p = placares[id];
      const pode = admin || c.abertos[id].includes(user?.uid);
      const campo = (k, rot) => `<input class="gols" type="number" min="0" max="99" id="${k}${id}" aria-label="${rot}" value="${p?.[k] ?? ''}">`;
      return `<div class="jogo"><div>${rotulo(g.a)}<br>x<br>${rotulo(g.b)}</div>
        ${p ? `<small>Placar enviado: ${p.a} x ${p.b}. Aguardando o admin.</small>` : ''}
        ${pode ? `<div class="linha">${campo('a', 'Gols do primeiro')} x ${campo('b', 'Gols do segundo')}</div>
        ${g.mata ? `<div class="linha"><small>Pênaltis, se empatar:</small>${campo('pa', 'Pênaltis do primeiro')}${campo('pb', 'Pênaltis do segundo')}</div>` : ''}
        <button data-a="${admin ? 'aprovar' : 'enviar'}" data-i="${id}">${admin ? 'Confirmar placar' : 'Enviar placar'}</button>` : ''}</div>`;
    }).join('') + '</section>';
    const ids = t.times.map((_, i) => i);
    const blocos = t.formato === 'grupos'
      ? t.grupos.map((l, n) => ['Grupo ' + String.fromCharCode(65 + n), l, t.jogos.filter(j => j.grupo === n)])
      : t.formato === 'mata' ? [] : [['Classificação', ids, t.jogos.filter(j => !j.mata)]];
    for (const [titulo, l, jogos] of blocos) h += `<section><h2>${titulo}</h2><div class="rola"><table><tr><th>#</th><th>Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr>${T.tabela(t, l, jogos).map((x, k) => `<tr><td>${k + 1}</td><td>${logo(nome(x.i))}${esc(nome(x.i))}</td><td><b>${x.p}</b></td><td>${x.j}</td><td>${x.v}</td><td>${x.e}</td><td>${x.d}</td><td>${x.gp - x.gc}</td></tr>`).join('')}</table></div></section>`;
    const feitos = t.jogos.filter(g => g.placar && g.b !== null).reverse();
    if (feitos.length) h += '<section><h2>Resultados</h2>' + feitos.map(g => `<div>${esc(nome(g.a))} <b>${g.placar[0]} x ${g.placar[1]}</b> ${esc(nome(g.b))}${g.pen ? ` (pên. ${g.pen.join(' x ')})` : ''}</div>`).join('') + '</section>';
  }
  if (admin) h += `<button class="sec" data-a="apagar">Apagar campeonato</button>`;
  return h;
}

// jogos da rodada atual e quem pode enviar placar
function rodadaAtual(t) {
  const a = t.jogos.filter(g => !g.placar);
  const r = Math.min(...a.map(g => g.rodada));
  return Object.fromEntries(a.filter(g => g.rodada === r).map(g => [g.id, [t.times[g.a].dono, t.times[g.b].dono]]));
}

function lerPlacar(id) {
  const v = k => { const e = $('#' + k + id); return e && e.value !== '' ? Number(e.value) : null; };
  const p = { a: v('a'), b: v('b'), pa: v('pa'), pb: v('pb') };
  const ok = n => Number.isInteger(n) && n >= 0 && n <= 99;
  if (!ok(p.a) || !ok(p.b)) throw new Error('Preencha os dois placares.');
  if (!ok(p.pa) || !ok(p.pb)) p.pa = p.pb = null;
  return p;
}

const ref = (...p) => doc(db, 'campeonatos', aberto, ...p);

async function tirar(uid) {
  const i = insc.find(x => x.id === uid);
  const lote = writeBatch(db);
  lote.delete(ref('inscricoes', uid));
  lote.delete(ref('vagas', i.timeId));
  await lote.commit();
}

const acoes = {
  entrar: () => signInWithPopup(auth, new GoogleAuthProvider()),
  sair: () => signOut(auth),
  abrir: id => abrir(id),
  voltar: () => abrir(null),
  async novo() {
    const nome = $('#cnome').value.trim();
    if (!nome) throw new Error('Dê um nome ao campeonato.');
    await addDoc(collection(db, 'campeonatos'), { nome, tipo: $('#ctipo').value, status: 'inscricao', criado: Date.now(), abertos: {} });
    $('#cnome').value = '';
  },
  async time() {
    const nome = $('#tnome').value.trim();
    if (!nome) throw new Error('Digite o nome do time.');
    if (times.some(x => x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Esse time já existe.');
    await addDoc(collection(db, 'times'), { nome, logo: '' });
    $('#tnome').value = '';
  },
  async deltime(id) { if (confirm('Excluir esse time?')) await deleteDoc(doc(db, 'times', id)); },
  async inscrever() {
    const jogador = $('#jog').value.trim(), timeId = $('#tm').value;
    if (!jogador || !timeId) throw new Error('Informe o nick e o time.');
    const lote = writeBatch(db);
    lote.set(ref('inscricoes', user.uid), { jogador, timeId });
    lote.set(ref('vagas', timeId), { uid: user.uid });
    await lote.commit();
  },
  desinscrever: () => tirar(user.uid),
  remover: uid => tirar(uid),
  async sortear() {
    if (!confirm('Encerrar as inscrições e sortear?')) return;
    const c = camps.find(x => x.id === aberto);
    const t = T.criar(TIPOS[c.tipo][1]);
    t.times = insc.map(i => {
      const tm = times.find(x => x.id === i.timeId);
      if (!tm) throw new Error(`O time de ${i.jogador} foi excluído. Remova essa inscrição.`);
      return { dono: i.id, nome: tm.nome, jogador: i.jogador };
    });
    T.sortear(t);
    await setDoc(ref(), { ...semId(c), status: 'jogando', estado: JSON.stringify(t), abertos: rodadaAtual(t) });
  },
  async enviar(id) {
    await setDoc(ref('placares', id), { ...lerPlacar(id), por: user.uid });
    aviso('Placar enviado. O admin vai confirmar.');
  },
  async aprovar(id) {
    const p = lerPlacar(id);
    await runTransaction(db, async tx => {
      const c = (await tx.get(ref())).data();
      const t = JSON.parse(c.estado);
      const r = T.registrar(t, Number(id), p.a, p.b, p.pa === null ? null : [p.pa, p.pb]);
      r.g.pendente = { placar: r.placar, pen: r.pen };
      T.confirmar(t, Number(id));
      tx.set(ref(), { ...c, status: t.fase === 'fim' ? 'fim' : 'jogando', estado: JSON.stringify(t), abertos: t.fase === 'fim' ? {} : rodadaAtual(t) });
      tx.delete(ref('placares', id));
    });
  },
  async apagar() {
    if (!confirm('Apagar este campeonato?')) return;
    for (const n of ['inscricoes', 'vagas', 'placares'])
      for (const d of (await getDocs(collection(db, 'campeonatos', aberto, n))).docs) await deleteDoc(d.ref);
    await deleteDoc(ref());
    abrir(null);
  }
};
const semId = ({ id, ...resto }) => resto;

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  aviso('');
  try { await acoes[b.dataset.a](b.dataset.i); } catch (x) { erro(x); }
});
document.addEventListener('input', e => { e.target.dataset.mudou = 1; });

// reduz a logo para 128px e guarda no próprio banco
document.addEventListener('change', async e => {
  const id = e.target.dataset.logo, arq = e.target.files?.[0];
  if (!id || !arq) return;
  try {
    const img = await createImageBitmap(arq);
    const k = Math.min(1, 128 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const t = times.find(x => x.id === id);
    await setDoc(doc(db, 'times', id), { nome: t.nome, logo: cv.toDataURL('image/png') });
    aviso('Logo atualizada.');
  } catch (x) { erro(x); }
});
