/* stats.js — estatísticas dos favoritos atuais. */
(function () {
  'use strict';

  function resumir(filmes, avaliacoes = {}) {
    const total = filmes.length;
    const porGenero = new Map();
    let series = 0, minutosFilmes = 0, minutosSeries = 0;
    let soma = 0, avaliados = 0;

    for (const filme of filmes) {
      if (filme.tipo === 'série') {
        series++;
        minutosSeries += filme.duracao; // Um episódio por série.
      } else {
        minutosFilmes += filme.duracao;
      }

      const nota = avaliacoes[filme.id];
      if (Number.isFinite(nota)) {
        soma += nota;
        avaliados++;
      }
      for (const genero of filme.generos) {
        if (!porGenero.has(genero)) porGenero.set(genero, { genero, quantidade: 0, minutos: 0 });
        const grupo = porGenero.get(genero);
        grupo.quantidade++;
        grupo.minutos += filme.duracao;
      }
    }

    const generos = [...porGenero.values()];
    for (const grupo of generos) grupo.percentual = Math.round(100 * grupo.quantidade / total);
    generos.sort((a, b) => b.quantidade - a.quantidade || b.minutos - a.minutos ||
      a.genero.localeCompare(b.genero, 'pt-BR'));

    return {
      total, filmes: total - series, series, minutos: minutosFilmes + minutosSeries,
      minutosFilmes, minutosSeries, notaMedia: avaliados ? Math.round(10 * soma / avaliados) / 10 : null,
      generos
    };
  }

  window.CM = window.CM || {};
  window.CM.stats = { resumir };
})();
