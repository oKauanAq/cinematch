'use strict';
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function carregar({ localStorage, fetch, lista } = {}) {
  const contexto = vm.createContext({ window: {}, localStorage, fetch, URL });
  for (const nome of ['storage', 'movies', 'recommend', 'stats', 'api']) {
    const arquivo = join(__dirname, '..', 'js', nome + '.js');
    vm.runInContext(readFileSync(arquivo, 'utf8'), contexto, { filename: arquivo });
    if (nome === 'movies' && lista) contexto.window.CM.movies.lista = lista;
  }
  return contexto.window.CM;
}

// Copia os resultados para o contexto do teste antes de comparar protótipos.
module.exports = { carregar, normalizar: structuredClone };
