'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar, normalizar } = require('./auxiliar');
const { movies, recommend } = carregar();
const { lista, porId } = movies;
const { compatibilidade, recomendar, proximaRodada, surpreender } = recommend;
const sorteio = () => 0;
const livre = { humor: '', generos: [], tempo: 0, idadeMax: 18 };
const prefs = { ...livre, humor: 'curioso', generos: ['Drama', 'Crime'], tempo: 60 };
const exemplo = { ...porId('matrix'), generos: ['Drama', 'Ação'], duracao: 90, nota: 7.5 };
const ids = itens => Array.from(itens, i => i.filme.id);

test('pesos, acertos parciais, limites de tempo e nota', () => {
  // 22,5 de gênero + 30 de humor + 7,5 de tempo + 5 de nota.
  assert.equal(compatibilidade(exemplo, prefs), 65);
  assert.equal(compatibilidade({ ...exemplo, duracao: 60 }, prefs), 73);
  assert.equal(compatibilidade({ ...exemplo, duracao: 120 }, prefs), 58);
  assert.equal(compatibilidade({ ...exemplo, duracao: 180, nota: 4 }, prefs), 53);
  assert.equal(compatibilidade({ ...exemplo, nota: 10, duracao: 30 },
    { ...prefs, generos: ['Drama', 'Ação', 'Crime'] }), 100);
  assert.equal(compatibilidade({ ...exemplo, duracao: 180, nota: 5 },
    { ...prefs, generos: ['Crime'], humor: 'triste' }), 0);
});

test('critérios ausentes saem da conta', () => {
  assert.equal(compatibilidade(exemplo, livre), null);
  assert.equal(compatibilidade(exemplo, { ...livre, tempo: 120 }), null);
  assert.equal(compatibilidade(exemplo, { ...livre, humor: 'curioso' }), 88); // 35/40
  assert.equal(compatibilidade(exemplo, { ...livre, generos: ['Drama'] }), 91); // 50/55
  assert.equal(compatibilidade(exemplo, { ...prefs, tempo: 0 }), 68); // 57,5/85
  assert.equal(compatibilidade(exemplo, { ...prefs, humor: '' }), 50); // 35/70
  assert.equal(compatibilidade(exemplo, { ...prefs, generos: [] }), 77); // 42,5/55
});

test('sorteio soma até seis pontos só na seleção e a nota desempata na tela', () => {
  const filmes = [9, 8.4, 8.28, 9.5].map((nota, i) => ({ ...exemplo, id: String(i), nota }));
  const motor = carregar({ lista: filmes }).recommend;
  const gosto = { ...livre, humor: 'curioso' }; // 100, 95, 94, 100
  const selecionar = valores => ids(motor.recomendar(gosto, { sorteio: () => valores.shift() }));
  assert.deepEqual(selecionar([0, 0, 0.16, 0]), ['3', '0', '1']);
  assert.deepEqual(selecionar([0.1, 0, 0.17, 0]), ['3', '0', '2']);
  assert.deepEqual(selecionar([0, 0.99, 0, 0]), ['3', '0', '1']);
  assert.deepEqual(ids(motor.recomendar(gosto, { quantidade: 1, sorteio: () => 0 })), ['3']);
  const valores = [0, 0.99, 0, 0];
  assert.deepEqual(ids(motor.recomendar(livre, { sorteio: () => valores.shift(), quantidade: 2 })), ['3', '0']);
});

test('motivo informa a duração excedida mesmo sem acerto positivo', () => {
  const motor = carregar({ lista: [porId('hereditario')] }).recommend;
  const motivo = opcoes => motor.recomendar({ ...prefs, ...opcoes }, { sorteio })[0].motivo;
  assert.equal(motivo({}), 'Este título passa do seu tempo (dura 2h07min).');
  assert.match(motivo({ generos: ['Terror'] }), /Terror, mas passa do seu tempo/);
  assert.equal(motivo({ tempo: 0 }), 'O filme dura 2h07min.');
  assert.match(motivo({ humor: 'tenso' }), /seu humor/);
  assert.equal(recommend.rotuloTempo(0), 'sem limite de tempo');
});

function conferirOrdem(itens) {
  for (let i = 1; i < itens.length; i++) {
    const a = itens[i - 1], b = itens[i];
    if (a.compatibilidade === b.compatibilidade) assert.ok(a.filme.nota >= b.filme.nota);
    else assert.ok(a.compatibilidade > b.compatibilidade);
  }
}

test('catálogo inteiro em cada humor, classificação, tempo e seleção de gêneros', () => {
  for (const humor of ['', ...Object.keys(movies.humores)])
  for (const idadeMax of [0, 10, 12, 14, 16, 18])
  for (const tempo of [0, 60, 120])
  for (const generos of [[], ['Drama'], ['Ação', 'Crime'], movies.generos]) {
    const p = { humor, idadeMax, tempo, generos };
    const itens = recomendar(p, { quantidade: 64, sorteio });
    assert.deepEqual(new Set(ids(itens)), new Set(lista.filter(f => f.idade <= idadeMax).map(f => f.id)));
    conferirOrdem(itens);
    for (const { filme, compatibilidade: valor, motivo } of itens) {
      assert.equal(valor, compatibilidade(filme, p));
      if (humor || generos.length) assert.ok(Number.isInteger(valor) && valor >= 0 && valor <= 100);
      else assert.equal(valor, null);
      assert.match(motivo, /^[A-Z].+\.$/);
      assert.doesNotMatch(motivo, /undefined|null|NaN|  | ,| e [,.]|Porque ,|\.\./);
      assert.equal(motivo.includes('passa do seu tempo'), tempo > 0 && filme.duracao > tempo);
      assert.equal(motivo.includes('cabe em'), tempo > 0 && filme.duracao <= tempo);
    }
    const surpresa = surpreender(p, { sorteio });
    assert.ok(surpresa.filme.idade <= idadeMax);
    assert.equal(surpresa.compatibilidade, compatibilidade(surpresa.filme, p));
  }
});

test('exclusões e recusas aceitam conjuntos e listas sem alterar entradas', () => {
  const excluir = ['matrix'], recusados = new Set(['dark']);
  const opcoes = { excluir, recusados, quantidade: 64, sorteio };
  const copia = normalizar({ prefs, excluir, recusados });
  const esperados = lista.filter(f => !['matrix', 'dark'].includes(f.id)).map(f => f.id);
  assert.deepEqual(new Set(ids(recomendar(prefs, opcoes))), new Set(esperados));
  assert.deepEqual(new Set(ids(recomendar(prefs, { ...opcoes, excluir: recusados, recusados: excluir }))), new Set(esperados));
  assert.deepEqual({ prefs, excluir, recusados }, copia);
});

test('rodadas esgotam os inéditos antes de repetir e preservam os vistos', () => {
  const vistos = new Set(), recusados = ['interestelar', 'dark']; // 62 disponíveis
  for (let rodada = 0; rodada < 21; rodada++) {
    const antes = new Set(vistos);
    const { itens, reiniciou } = proximaRodada(prefs, { vistos, recusados, sorteio });
    assert.deepEqual(vistos, antes);
    assert.equal(reiniciou, rodada === 20);
    assert.equal(itens.length, 3);
    assert.equal(new Set(ids(itens)).size, 3);
    conferirOrdem(itens);
    for (const id of ids(itens)) {
      assert.ok(!recusados.includes(id));
      vistos.add(id);
    }
    assert.equal(vistos.size, Math.min(62, (rodada + 1) * 3));
  }
  const rodada = proximaRodada(prefs, { vistos: [...vistos], recusados, sorteio, quantidade: 5 });
  assert.equal(rodada.reiniciou, true);
  assert.equal(rodada.itens.length, 5);
  assert.ok(ids(rodada.itens).every(id => vistos.has(id)));
});

test('estoque insuficiente não implica reinício e recusados nunca voltam', () => {
  const recusados = new Set(lista.map(f => f.id));
  const opcoes = { recusados, vistos: [...recusados], sorteio };
  assert.deepEqual(normalizar(recomendar(prefs, opcoes)), []);
  assert.deepEqual(normalizar(proximaRodada(prefs, opcoes)), { itens: [], reiniciou: false });
  assert.equal(surpreender(prefs, opcoes), null);
  recusados.delete('matrix');
  const rodada = proximaRodada(prefs, { recusados, sorteio });
  assert.deepEqual(ids(rodada.itens), ['matrix']);
  assert.equal(rodada.reiniciou, false);
  assert.equal(surpreender(prefs, { ...opcoes, favoritos: ['matrix'] }), null);
  assert.equal(proximaRodada({ ...prefs, idadeMax: 10 }, opcoes).itens.length, 0);
});

test('surpresa prioriza inéditos, depois tempo, depois nota mínima inclusiva', () => {
  const motor = carregar({ lista: ['hereditario', 'um-lugar-silencioso', '3', 'dark'].map(porId) }).recommend;
  const opcoes = { recusados: ['dark'], favoritos: new Set(['hereditario']), sorteio };
  const curto = motor.surpreender(prefs, opcoes);
  assert.equal(curto.filme.id, '3');
  assert.equal(curto.reiniciou, false);
  const longo = motor.surpreender(prefs, { ...opcoes, vistos: ['3'] });
  assert.equal(longo.filme.id, 'um-lugar-silencioso');
  assert.equal(longo.reiniciou, false);
  assert.match(longo.motivo, /passa do seu tempo/);
  const volta = motor.surpreender(prefs, { ...opcoes, vistos: new Set(['3', longo.filme.id]) });
  assert.equal(volta.filme.id, '3');
  assert.equal(volta.reiniciou, true);
  assert.equal(motor.surpreender(livre, { sorteio }).filme.id, 'um-lugar-silencioso');
  assert.equal(motor.surpreender({ ...livre, idadeMax: 10 }, { sorteio }), null);
});

test('surpresa distribui intervalos iguais e percorre todos os elegíveis', () => {
  const motor = carregar({ lista: lista.slice(0, 4) }).recommend;
  const amostras = [[0, 0], [0.249, 0], [0.25, 1], [0.499, 1], [0.5, 2], [0.749, 2], [0.75, 3], [0.999, 3]];
  for (const [valor, indice] of amostras) {
    const item = motor.surpreender(livre, { sorteio: () => valor });
    assert.equal(item.filme.id, lista[indice].id);
    assert.equal(item.compatibilidade, null);
  }
  const vistos = new Set(), favoritos = ['dark'], recusados = new Set(['matrix']);
  for (let i = 0; i <= 62; i++) {
    const item = surpreender(livre, { vistos, favoritos, recusados, sorteio });
    assert.equal(item.reiniciou, i === 62);
    assert.ok(!['dark', 'matrix'].includes(item.filme.id));
    assert.equal(vistos.has(item.filme.id), i === 62);
    vistos.add(item.filme.id);
  }
});
