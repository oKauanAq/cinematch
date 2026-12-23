'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar, normalizar } = require('./auxiliar');
const { stats, movies } = carregar();

test('sem favoritos ou sem avaliações atuais não há média', () => {
  const antigas = { matrix: 5 };
  assert.deepEqual(normalizar(stats.resumir([], antigas)), {
    total: 0, filmes: 0, series: 0, minutos: 0, minutosFilmes: 0,
    minutosSeries: 0, notaMedia: null, generos: []
  });
  assert.equal(stats.resumir([movies.porId('dark')], antigas).notaMedia, null);
});

test('soma filmes e episódios, conta cada gênero e desempata por minutos e nome pt-BR', () => {
  const filmes = [
    { id: 'a', tipo: 'filme', duracao: 120, generos: ['Drama', 'Crime'] },
    { id: 'b', tipo: 'série', duracao: 30, generos: ['Drama', 'Árvore', 'Ação', 'Comédia'] },
    { id: 'c', tipo: 'série', duracao: 45, generos: ['Comédia', 'Romance'] }
  ];
  const avaliacoes = { a: 5, b: 3, removido: 1 };
  const antes = normalizar({ filmes, avaliacoes });
  assert.deepEqual(normalizar(stats.resumir(filmes, avaliacoes)), {
    total: 3, filmes: 1, series: 2, minutos: 195, minutosFilmes: 120, minutosSeries: 75,
    notaMedia: 4,
    generos: [
      { genero: 'Drama', quantidade: 2, minutos: 150, percentual: 67 },
      { genero: 'Comédia', quantidade: 2, minutos: 75, percentual: 67 },
      { genero: 'Crime', quantidade: 1, minutos: 120, percentual: 33 },
      { genero: 'Romance', quantidade: 1, minutos: 45, percentual: 33 },
      { genero: 'Ação', quantidade: 1, minutos: 30, percentual: 33 },
      { genero: 'Árvore', quantidade: 1, minutos: 30, percentual: 33 }
    ]
  });
  assert.deepEqual({ filmes, avaliacoes }, antes);
  assert.equal(stats.resumir(filmes, { ...avaliacoes, c: 3 }).notaMedia, 3.7);
});

test('inclui todos os gêneros do catálogo, mesmo além dos seis primeiros', () => {
  const resumo = stats.resumir(movies.lista, {});
  assert.deepEqual(new Set(resumo.generos.map(g => g.genero)), new Set(movies.generos));
});
