/* recommend.js — recomendações e sorteio sem dependência de DOM. */
(function () {
  'use strict';
  const { lista, formatarDuracao } = window.CM.movies;

  function fracaoNota(nota) {
    return Math.max(0, Math.min(1, (nota - 6) / 3));
  }

  function emComum(filme, generos) {
    return filme.generos.filter(g => generos.includes(g));
  }

  function compatibilidade(filme, { generos = [], humor, tempo }) {
    if (!generos.length && !humor) return null;

    // Só entram no denominador os critérios informados e a nota.
    let pontos = 10 * fracaoNota(filme.nota);
    let pesos = 10;
    if (generos.length) {
      const limite = Math.min(generos.length, filme.generos.length);
      if (limite) pontos += 45 * emComum(filme, generos).length / limite;
      pesos += 45;
    }
    if (humor) {
      if (filme.humores.includes(humor)) pontos += 30;
      pesos += 30;
    }
    if (tempo) {
      const excesso = Math.max(0, filme.duracao - tempo);
      pontos += 15 * Math.max(0, 1 - excesso / tempo);
      pesos += 15;
    }
    return Math.round(100 * pontos / pesos);
  }

  function rotuloTempo(minutos) {
    return minutos ? 'até ' + (minutos / 60) + ' h' : 'sem limite de tempo';
  }

  function enumerar(partes) {
    if (partes.length === 1) return partes[0];
    return partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1];
  }

  function montarMotivo(motivos, ressalva) {
    if (!motivos.length) return ressalva ? 'Este título ' + ressalva + '.' : 'Uma opção para experimentar.';
    return 'Porque ' + enumerar(motivos) + (ressalva ? ', mas ' + ressalva : '') + '.';
  }

  function explicar(filme, { generos = [], humor, tempo }) {
    const motivos = [];
    const comuns = emComum(filme, generos);
    if (comuns.length) motivos.push('combina com ' + enumerar(comuns));
    if (humor && filme.humores.includes(humor)) motivos.push('combina com seu humor');
    if (filme.nota >= 8.5) motivos.push('tem nota alta (' + filme.nota.toFixed(1).replace('.', ',') + ')');

    const duracao = (filme.tipo === 'série' ? 'cada episódio dura ' : 'dura ') + formatarDuracao(filme.duracao);
    if (tempo && filme.duracao > tempo) {
      return montarMotivo(motivos, 'passa do seu tempo (' + duracao + ')');
    }
    if (!tempo && !motivos.length) {
      return (filme.tipo === 'série' ? 'Cada episódio dura ' : 'O filme dura ') + formatarDuracao(filme.duracao) + '.';
    }
    motivos.push(tempo ? 'cabe em ' + rotuloTempo(tempo) : duracao);
    return montarMotivo(motivos);
  }

  function elegiveis({ idadeMax = 18 }, recusados = [], excluir = []) {
    const fora = new Set([...recusados, ...excluir]);
    return lista.filter(f => f.idade <= idadeMax && !fora.has(f.id));
  }

  function ordenar(a, b) {
    return b.compatibilidade - a.compatibilidade || b.filme.nota - a.filme.nota;
  }

  // O sorteio influencia a seleção, mas a tela segue a compatibilidade.
  function escolher(candidatos, prefs, quantidade, sorteio) {
    return candidatos.map(filme => {
      const percentual = compatibilidade(filme, prefs);
      const pontos = (percentual ?? 100 * fracaoNota(filme.nota)) + sorteio() * 6;
      return { filme, compatibilidade: percentual, pontos };
    }).sort((a, b) => b.pontos - a.pontos || ordenar(a, b))
      .slice(0, quantidade)
      .map(({ filme, compatibilidade }) => ({ filme, compatibilidade, motivo: explicar(filme, prefs) }));
  }

  function recomendar(prefs, { excluir, recusados, quantidade = 3, sorteio = Math.random } = {}) {
    return escolher(elegiveis(prefs, recusados, excluir), prefs, quantidade, sorteio).sort(ordenar);
  }

  function proximaRodada(prefs, { vistos, recusados, quantidade = 3, sorteio = Math.random } = {}) {
    const anteriores = new Set(vistos);
    const novos = [], repetidos = [];
    for (const filme of elegiveis(prefs, recusados)) {
      if (anteriores.has(filme.id)) repetidos.push(filme);
      else novos.push(filme);
    }
    const itens = escolher(novos, prefs, quantidade, sorteio);
    const faltam = quantidade - itens.length;
    const complemento = faltam > 0 ? escolher(repetidos, prefs, faltam, sorteio) : [];
    return { itens: itens.concat(complemento).sort(ordenar), reiniciou: complemento.length > 0 };
  }

  function surpreender(prefs, { recusados, favoritos, vistos, sorteio = Math.random } = {}) {
    const todos = elegiveis(prefs, recusados, favoritos);
    if (!todos.length) return null;
    const anteriores = new Set(vistos);
    const novos = todos.filter(f => !anteriores.has(f.id));
    const reiniciou = !novos.length;
    let candidatos = reiniciou ? todos : novos;
    if (prefs.tempo) {
      const curtos = candidatos.filter(f => f.duracao <= prefs.tempo);
      if (curtos.length) candidatos = curtos;
    }
    const bemAvaliados = candidatos.filter(f => f.nota >= 7.5);
    if (bemAvaliados.length) candidatos = bemAvaliados;
    const filme = candidatos[Math.floor(sorteio() * candidatos.length)];
    return { filme, compatibilidade: compatibilidade(filme, prefs), motivo: explicar(filme, prefs), reiniciou };
  }

  window.CM.recommend = { compatibilidade, recomendar, proximaRodada, surpreender, rotuloTempo, montarMotivo };
})();
