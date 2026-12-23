'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar, normalizar } = require('./auxiliar');

test('64 títulos com ids únicos e campos válidos', () => {
  const { movies } = carregar();
  assert.equal(movies.lista.length, 64);
  assert.equal(new Set(movies.lista.map(f => f.id)).size, 64);
  for (const f of movies.lista) {
    assert.match(f.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(movies.porId(f.id), f);
    assert.ok(f.titulo.trim() && f.sinopse.trim());
    assert.ok(['filme', 'série'].includes(f.tipo));
    assert.ok(Number.isInteger(f.ano) && f.ano >= 1888 && f.ano <= 2026);
    assert.ok([0, 10, 12, 14, 16, 18].includes(f.idade));
    assert.ok(Number.isInteger(f.duracao) && f.duracao > 0);
    assert.ok(Number.isFinite(f.nota) && f.nota >= 0 && f.nota <= 10);
    assert.ok(f.generos.length && f.generos.every(g => g.trim() && movies.generos.includes(g)));
    assert.equal(new Set(f.generos).size, f.generos.length);
    assert.ok(f.humores.length && f.humores.every(h => movies.humores[h]?.rotulo && movies.humores[h].icone));
  }
});

test('duração em minutos, horas inteiras e minutos com zero à esquerda', () => {
  const { formatarDuracao } = carregar().movies;
  assert.deepEqual([0, 22, 60, 65, 120, 169].map(formatarDuracao),
    ['0min', '22min', '1h', '1h05min', '2h', '2h49min']);
});

function armazenamento() {
  const dados = new Map();
  return {
    getItem: chave => dados.get(chave) ?? null,
    setItem: (chave, valor) => dados.set(chave, String(valor)),
    removeItem: chave => dados.delete(chave)
  };
}

test('grava, relê em nova sessão, remove e trata JSON corrompido', () => {
  const localStorage = armazenamento();
  const { storage } = carregar({ localStorage });
  const valor = { generos: ['Ação'], tempo: 60 };
  assert.equal(storage.ler('prefs', false), false);
  assert.equal(storage.salvar('prefs', valor), true);
  const nova = carregar({ localStorage }).storage;
  assert.deepEqual(normalizar(nova.ler('prefs')), valor);
  nova.remover('prefs');
  assert.equal(storage.ler('prefs', null), null);
  localStorage.setItem('cinematch:prefs', '{');
  assert.equal(nova.ler('prefs', 'padrão'), 'padrão');
});

test('com localStorage bloqueado, grava, lê e remove em memória', () => {
  function bloquear() { throw new Error('Bloqueado'); }
  const { storage } = carregar({ localStorage: { getItem: bloquear, setItem: bloquear, removeItem: bloquear } });
  assert.equal(storage.salvar('favoritos', ['dark']), false);
  assert.deepEqual(normalizar(storage.ler('favoritos')), ['dark']);
  storage.remover('favoritos');
  assert.equal(storage.ler('favoritos', null), null);
});

test('sem chave não busca pôster na rede', async () => {
  let chamadas = 0;
  const { api, movies } = carregar({ fetch: async () => { chamadas++; } });
  assert.equal(api.temChave(), false);
  assert.equal(await api.posterDe(movies.lista[0]), null);
  assert.equal(chamadas, 0);
});

test('401 explica que a chave é inválida e onde corrigi-la', async () => {
  const { storage, api } = carregar({ fetch: async () => ({ status: 401, ok: false }) });
  storage.salvar('tmdbKey', 'teste');
  await assert.rejects(api.testarChave(), /chave.*inválida.*configurações/i);
});

test('pôster compartilha pedido simultâneo e reutiliza cache em nova sessão', async () => {
  const chamadas = [];
  const opcoes = {
    localStorage: armazenamento(),
    fetch: async url => {
      chamadas.push(url);
      return { ok: true, status: 200, json: async () => ({ results: [{ poster_path: '/dark.jpg' }] }) };
    }
  };
  const { storage, api, movies } = carregar(opcoes);
  storage.salvar('tmdbKey', 'teste');
  const serie = movies.porId('dark');
  const poster = 'https://image.tmdb.org/t/p/w342/dark.jpg';
  assert.deepEqual(await Promise.all([api.posterDe(serie), api.posterDe(serie)]), [poster, poster]);
  assert.equal(await carregar(opcoes).api.posterDe(serie), poster);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].pathname, '/3/search/tv');
  assert.equal(chamadas[0].searchParams.get('query'), 'Dark');
});
