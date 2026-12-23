/* app.js — interface e estado do CineMatch.
   Organização: 1) estado  2) utilidades de DOM  3) componentes (pôster, cartão, toast)
   4) telas (descobrir, match, buscar, favoritos, histórico)  5) tema/configurações  6) início. */
(function () {
  'use strict';
  const { storage, movies, recommend, stats, api } = window.CM;
  const { lista, generos: TODOS_GENEROS, humores: HUMORES, porId, formatarDuracao } = movies;

  /* ---------- 1) ESTADO (tudo vem do LocalStorage ao abrir) ---------- */
  const PREFS_PADRAO = { humor: '', generos: [], tempo: 120, idadeMax: 18 };
  const copiarPrefs = p => Object.assign({}, p, { generos: Array.isArray(p.generos) ? p.generos.slice() : [] });
  const estado = {
    prefs: copiarPrefs(Object.assign({}, PREFS_PADRAO, storage.ler('prefs', {}))),
    prefsRodada: null,                           // cópia das preferências usadas na rodada atual
    favoritos: storage.ler('favoritos', []),     // [id]
    historico: storage.ler('historico', []),     // [{ id, data }]
    avaliacoes: storage.ler('avaliacoes', {}),   // { id: 1..5 }
    recusados: storage.ler('recusados', []),     // [id] — não voltam nas recomendações
    vistosNaSessao: new Set(),                   // para "Outras 3" não repetir
    atuais: [],                                  // sugestões na tela
    resultadoAberto: false,                      // mantém #resultado aberto quando fica vazio
    fila: [],                                    // fila do modo Match
    surpresaVistos: new Set(),                   // vistos exclusivos da seção Me surpreenda
    surpresaAtual: null,                         // { filme, compatibilidade, motivo } | null
    surpresaVirada: false,                       // se o cartão da surpresa já foi virado
    surpresaAberta: false                        // se #surpresa está visível
  };
  const LIMITE_HISTORICO = 30;

  /* ---------- 2) UTILIDADES DE DOM ---------- */
  const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
  const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

  /** Cria elemento: h('div', {class:'x', onclick: fn}, 'texto', outroNo). Sempre textContent (sem innerHTML). */
  function h(tag, attrs = {}, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    // ignora null/false/undefined (antes virava o texto "null" na tela)
    filhos.flat().forEach(f => {
      if (f == null || f === false) return;
      el.append(f instanceof Node ? f : document.createTextNode(f));
    });
    return el;
  }

  const reduzMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ehFavorito = id => estado.favoritos.includes(id);

  /* ---------- 3) COMPONENTES ---------- */

  /** Toast de feedback (heurística: visibilidade do estado). `desfazer` é opcional. */
  function toast(mensagem, desfazer) {
    const caixa = $('#toasts');
    const item = h('div', { class: 'toast' }, h('span', {}, mensagem));
    const remover = () => item.remove();
    if (desfazer) {
      item.append(h('button', { type: 'button', class: 'toast__btn', onclick: () => { desfazer(); remover(); } }, 'Desfazer'));
    }
    caixa.append(item);
    setTimeout(remover, desfazer ? 6000 : 3200);
  }

  /** Matiz (0–359) estável calculado do título: cada pôster tem sua cor. */
  function matiz(texto) {
    let n = 0;
    for (const c of texto) n = (n * 31 + c.charCodeAt(0)) % 360;
    return n;
  }

  /** Pôster gerado em CSS. Se houver chave do TMDb, troca pela imagem real. */
  function posterEl(filme) {
    const m = matiz(filme.titulo);
    const el = h('div', {
      class: 'poster',
      style: '--m:' + m,
      role: 'img',
      'aria-label': 'Pôster de ' + filme.titulo
    },
      h('span', { class: 'poster__tipo' }, filme.tipo),
      h('span', { class: 'poster__titulo' }, filme.titulo),
      h('span', { class: 'poster__ano' }, String(filme.ano))
    );
    if (api.temChave()) {
      api.posterDe(filme).then(url => {
        if (!url) return;
        const img = h('img', { src: url, alt: 'Pôster de ' + filme.titulo, loading: 'lazy' });
        el.replaceChildren(img);
        el.classList.add('poster--real');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
      });
    }
    return el;
  }

  /** Estrelas de avaliação (1–5). Clicar na mesma nota remove a avaliação. */
  function estrelasEl(id) {
    const nota = estado.avaliacoes[id] || 0;
    const grupo = h('div', { class: 'estrelas', role: 'group', 'aria-label': 'Sua avaliação' });
    for (let i = 1; i <= 5; i++) {
      grupo.append(h('button', {
        type: 'button', class: 'estrela' + (i <= nota ? ' estrela--on' : ''),
        'aria-label': i + (i === 1 ? ' estrela' : ' estrelas'), 'aria-pressed': String(i === nota),
        onclick: () => avaliar(id, i === (estado.avaliacoes[id] || 0) ? 0 : i)
      }, '★'));
    }
    return grupo;
  }

  /** Selo de compatibilidade (0..100). Se null, não exibe porcentagem. */
  function compatEl(valor) {
    if (valor == null) return null;
    const pct = Math.max(0, Math.min(100, Math.round(valor)));
    return h('div', { class: 'compat' },
      h('span', { class: 'compat__valor' }, pct + '% compatível'),
      h('span', { class: 'compat__trilho', 'aria-hidden': 'true' },
        h('span', { class: 'compat__barra', style: 'width:' + pct + '%' })
      )
    );
  }

  /** Botão de favoritar reutilizável (atualizado no lugar ao favoritar). */
  function botaoFavEl(filme) {
    const fav = ehFavorito(filme.id);
    return h('button', {
      type: 'button',
      class: 'btn-fav' + (fav ? ' btn-fav--on' : ''),
      'data-fav-id': filme.id,
      'aria-pressed': String(fav),
      'aria-label': (fav ? 'Remover dos favoritos: ' : 'Adicionar aos favoritos: ') + filme.titulo,
      onclick: () => alternarFavorito(filme.id)
    }, fav ? '♥' : '♡');
  }

  /** Cartão de título. opcoes: { motivo, compatibilidade, estrelas, aoRecusar, classeExtra, semAnimacao } */
  function cartaoEl(filme, opcoes = {}) {
    const classes = ['cartao'];
    if (opcoes.classeExtra) classes.push(opcoes.classeExtra);
    if (opcoes.semAnimacao) classes.push('cartao--estatico');

    return h('article', { class: classes.join(' '), 'data-id': filme.id },
      h('div', { class: 'cartao__poster' }, posterEl(filme), botaoFavEl(filme)),
      h('div', { class: 'cartao__corpo' },
        h('h3', { class: 'cartao__titulo' },
          h('button', { type: 'button', class: 'cartao__abrir', 'aria-haspopup': 'dialog', onclick: () => abrirDetalhe(filme.id) }, filme.titulo)),
        h('p', { class: 'cartao__meta' },
          h('span', { class: 'nota', title: 'Nota de referência' }, '★ ' + filme.nota.toFixed(1)),
          ' · ' + formatarDuracao(filme.duracao) + (filme.tipo === 'série' ? '/ep' : '') +
          ' · ' + (filme.idade ? filme.idade + '+' : 'Livre')),
        h('p', { class: 'cartao__cat' }, filme.generos.join(' · ')),
        compatEl(opcoes.compatibilidade),
        opcoes.motivo ? h('p', { class: 'cartao__motivo' }, opcoes.motivo) : null,
        h('p', { class: 'cartao__sinopse' }, filme.sinopse),
        opcoes.estrelas ? estrelasEl(filme.id) : null,
        opcoes.aoRecusar ? h('div', { class: 'cartao__acoes' },
          h('button', {
            type: 'button',
            class: 'btn btn--fantasma btn-recusar-sugestao',
            'aria-label': 'Não quero ver: ' + filme.titulo,
            onclick: opcoes.aoRecusar
          }, 'Não quero ver')
        ) : null
      )
    );
  }

  /** Janela com os detalhes do título (abre ao clicar no nome). Esc fecha. */
  function abrirDetalhe(id) {
    const f = porId(id);
    if (!f) return;
    const dlg = $('#dlg-detalhe');
    const fav = ehFavorito(id);
    $('#det-conteudo').replaceChildren(
      h('div', { class: 'det' },
        posterEl(f),
        h('div', { class: 'det__corpo' },
          h('h2', { id: 'det-titulo' }, f.titulo),
          h('p', { class: 'cartao__meta' },
            f.tipo + ' · ' + f.ano + ' · ★ ' + f.nota.toFixed(1) + ' · ' + formatarDuracao(f.duracao) +
            (f.tipo === 'série' ? '/ep' : '') + ' · ' + (f.idade ? f.idade + '+' : 'Livre')),
          h('p', { class: 'cartao__cat' }, f.generos.join(' · ')),
          h('p', {}, f.sinopse),
          h('p', { class: 'cartao__cat' },
            'Combina com quem está: ' + f.humores.map(x => HUMORES[x].rotulo.toLowerCase()).join(', ') + '.'),
          h('button', {
            type: 'button', class: 'btn btn--primario',
            onclick: () => { alternarFavorito(id); abrirDetalhe(id); }
          }, fav ? '♥ Nos favoritos (remover)' : '♡ Adicionar aos favoritos'))));
    if (!dlg.open) dlg.showModal();
  }

  /** Baixa a lista de favoritos como arquivo .txt (funciona em file:// e no Pages). */
  function exportarFavoritos() {
    const favs = estado.favoritos.map(porId).filter(Boolean);
    if (!favs.length) return toast('Nada para exportar ainda.');
    const linhas = ['CineMatch — meus favoritos', ''].concat(favs.map((f, i) =>
      (i + 1) + '. ' + f.titulo + ' (' + f.ano + ') — ' + f.generos.join(', ') + ' — ★ ' + f.nota.toFixed(1) +
      (estado.avaliacoes[f.id] ? ' — minha nota: ' + estado.avaliacoes[f.id] + '/5' : '')));
    const url = URL.createObjectURL(new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const a = h('a', { href: url, download: 'meus-favoritos-cinematch.txt' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Lista exportada: meus-favoritos-cinematch.txt');
  }

  /* ---------- AÇÕES SOBRE OS DADOS ---------- */

  /** Devolve um título à fila do Match se ainda for elegível e não estiver nela. */
  function recolocarNaFilaMatch(id) {
    const filme = porId(id);
    if (!filme || ehFavorito(id) || estado.recusados.includes(id)) return;
    if (filme.idade > estado.prefs.idadeMax) return;
    if (!estado.fila.some(f => f.id === id)) estado.fila.unshift(filme);
  }

  /** Função central para recusar um título: salva sem duplicar, tira do Match e das sugestões. */
  function recusarTitulo(id) {
    const jaEstava = estado.recusados.includes(id);
    if (!jaEstava) {
      estado.recusados.push(id);
      storage.salvar('recusados', estado.recusados);
    }
    estado.fila = estado.fila.filter(f => f.id !== id);
    const estavaNasSugestoes = estado.atuais.some(p => p.filme.id === id);
    if (estavaNasSugestoes) {
      estado.atuais = estado.atuais.filter(p => p.filme.id !== id);
    }
    if (estado.surpresaAtual && estado.surpresaAtual.filme.id === id) {
      fecharSurpresa();
    }
    renderMatchInfo();
    return { jaEstava, estavaNasSugestoes };
  }

  /** Função central para tirar um título da lista de recusados. */
  function tirarRecusa(id, { recolocarNaFila = true } = {}) {
    if (!estado.recusados.includes(id)) return false;
    estado.recusados = estado.recusados.filter(x => x !== id);
    storage.salvar('recusados', estado.recusados);
    if (recolocarNaFila) recolocarNaFilaMatch(id);
    renderMatchInfo();
    return true;
  }

  /** Limpa todos os títulos recusados (usada no Match e no estado vazio de Descobrir/Surpresa). */
  function esquecerRecusados({ focarResultado = false } = {}) {
    estado.recusados = [];
    storage.salvar('recusados', []);
    montarFila();
    renderMatch();
    if (estado.resultadoAberto && !estado.atuais.length && !validarPrefs(estado.prefs)) {
      gerarRecomendacoes(false);
    }
    if (focarResultado) {
      const alvo = $('#grade-resultado .cartao__abrir') || $('#btn-surpresa');
      if (alvo) alvo.focus({ preventScroll: true });
    }
    toast('Títulos recusados voltaram para a fila.');
  }

  /** Atualiza fila do Match, surpresa e sugestões na tela quando a faixa etária muda. */
  function aoMudarIdade() {
    montarFila();
    if (abaDoHash() === 'match') renderMatch();
    if (estado.surpresaAtual && estado.surpresaAtual.filme.idade > estado.prefs.idadeMax) {
      fecharSurpresa();
    }
    const filtrados = estado.atuais.filter(p => p.filme.idade <= estado.prefs.idadeMax);
    if (filtrados.length !== estado.atuais.length) {
      estado.atuais = filtrados;
      if (!estado.atuais.length) estado.resultadoAberto = false;
      renderResultado({ animar: false });
    }
  }

  /** Atualiza botões de favorito no lugar, sem recriar cartões nem perder o foco. */
  function sincronizarBotoesFavorito(id) {
    const filme = porId(id);
    if (!filme) return;
    const fav = ehFavorito(id);
    $$('[data-fav-id]').forEach(btn => {
      if (btn.dataset.favId !== id) return;
      btn.setAttribute('aria-pressed', String(fav));
      btn.textContent = fav ? '♥' : '♡';
      if (btn.hasAttribute('data-fav-hist')) {
        btn.setAttribute('aria-label', (fav ? 'Remover dos favoritos: ' : 'Favoritar: ') + filme.titulo);
      } else {
        btn.classList.toggle('btn-fav--on', fav);
        btn.setAttribute('aria-label', (fav ? 'Remover dos favoritos: ' : 'Adicionar aos favoritos: ') + filme.titulo);
      }
    });
  }

  /** Atualiza telas após favoritar sem reanimar sugestões, surpresa ou barras de estatística. */
  function sincronizarAposFavorito(id) {
    $('#cont-fav').textContent = estado.favoritos.length;
    if (ehFavorito(id) && estado.surpresaAtual && !estado.surpresaVirada && estado.surpresaAtual.filme.id === id) {
      fecharSurpresa();
    }
    sincronizarBotoesFavorito(id);
    renderFavoritos({ animarBarras: false });
    renderMatchInfo();
    if (abaDoHash() === 'match') renderMatch();
  }

  /** Adiciona/remove favorito (RF03/RF04), com toast e "Desfazer". */
  function alternarFavorito(id) {
    const filme = porId(id);
    if (!filme) return;
    const estavaFav = ehFavorito(id);
    const eraRecusado = estado.recusados.includes(id);
    let estavaNaFila = false;

    if (estavaFav) {
      estado.favoritos = estado.favoritos.filter(f => f !== id);
    } else {
      estado.favoritos.push(id);
      if (eraRecusado) tirarRecusa(id, { recolocarNaFila: false });
      estavaNaFila = estado.fila.some(f => f.id === id);
      if (estavaNaFila) estado.fila = estado.fila.filter(f => f.id !== id);
    }
    storage.salvar('favoritos', estado.favoritos);
    sincronizarAposFavorito(id);

    toast(estavaFav ? filme.titulo + ' saiu dos favoritos.' : filme.titulo + ' foi para os favoritos!', () => {
      if (estavaFav) {
        if (!ehFavorito(id)) estado.favoritos.push(id);
        if (!eraRecusado) tirarRecusa(id, { recolocarNaFila: false });
        estado.fila = estado.fila.filter(f => f.id !== id);
      } else {
        estado.favoritos = estado.favoritos.filter(f => f !== id);
        if (eraRecusado) {
          const { estavaNasSugestoes } = recusarTitulo(id);
          if (estavaNasSugestoes) renderResultado({ animar: false });
        } else if (estavaNaFila) {
          recolocarNaFilaMatch(id);
        }
      }
      storage.salvar('favoritos', estado.favoritos);
      sincronizarAposFavorito(id);
    });
  }

  function avaliar(id, nota) {
    if (nota) estado.avaliacoes[id] = nota; else delete estado.avaliacoes[id];
    storage.salvar('avaliacoes', estado.avaliacoes);
    const grupo = $$('#grade-fav .cartao').find(c => c.dataset.id === id);
    if (grupo) {
      $$('.estrela', grupo).forEach((btn, idx) => {
        const i = idx + 1;
        btn.classList.toggle('estrela--on', i <= nota);
        btn.setAttribute('aria-pressed', String(i === nota));
      });
    }
    renderEstatisticas(estado.favoritos.map(porId).filter(Boolean), { animarBarras: false });
  }

  /** Registra no histórico (RF05): mais recente primeiro, sem duplicar, máx. 30. */
  function registrarHistorico(ids) {
    const agora = new Date().toISOString();
    ids.forEach(id => {
      estado.historico = estado.historico.filter(x => x.id !== id);
      estado.historico.unshift({ id, data: agora });
    });
    estado.historico = estado.historico.slice(0, LIMITE_HISTORICO);
    storage.salvar('historico', estado.historico);
  }

  /** Re-renderiza todas as telas (ex.: quando a chave do TMDb muda). */
  function atualizarTudo() {
    $('#cont-fav').textContent = estado.favoritos.length;
    renderResultado({ animar: false });
    renderBusca();
    renderFavoritos({ animarBarras: false });
    renderMatchInfo();
    if (estado.surpresaVirada && estado.surpresaAtual) {
      const caixaPoster = $('#surpresa .surpresa__frente .cartao__poster');
      if (caixaPoster) {
        const posterAntigo = $('.poster', caixaPoster);
        if (posterAntigo) posterAntigo.replaceWith(posterEl(estado.surpresaAtual.filme));
      }
    }
  }

  /* ---------- 4) TELAS ---------- */

  /* --- Navegação por abas (hash na URL) --- */
  const ABAS = ['descobrir', 'match', 'buscar', 'favoritos', 'historico'];
  function irParaAba(nome, mover) {
    if (!ABAS.includes(nome)) nome = 'descobrir';
    ABAS.forEach(a => { $('#' + a).hidden = a !== nome; });
    $$('.abas a').forEach(a => {
      const ativa = a.dataset.aba === nome;
      a.classList.toggle('ativa', ativa);
      if (ativa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (nome === 'historico') renderHistorico();
    if (nome === 'favoritos') renderFavoritos({ animarBarras: true });
    if (nome === 'match') renderMatch();
    document.title = 'CineMatch — ' + nome.charAt(0).toUpperCase() + nome.slice(1);
    if (mover) { window.scrollTo({ top: 0 }); $('#conteudo').focus({ preventScroll: true }); }
  }
  const abaDoHash = () => location.hash.replace('#', '') || 'descobrir';

  /* --- DESCOBRIR: formulário de preferências (RF01) --- */
  function montarFormulario() {
    // Humores como cartões clicáveis (radios estilizados)
    const caixaHumor = $('#humores');
    Object.entries(HUMORES).forEach(([chave, info]) => {
      caixaHumor.append(h('label', { class: 'humor' },
        h('input', { type: 'radio', name: 'humor', value: chave }),
        h('span', { class: 'humor__icone', 'aria-hidden': 'true' }, info.icone),
        h('span', { class: 'humor__nome' }, info.rotulo)));
    });
    // Gêneros como "chips" (checkboxes estilizados)
    const caixaGen = $('#generos');
    TODOS_GENEROS.forEach(g => {
      caixaGen.append(h('label', { class: 'chip' },
        h('input', { type: 'checkbox', name: 'genero', value: g }), h('span', {}, g)));
    });
    // Mesmos gêneros no filtro da busca
    TODOS_GENEROS.forEach(g => $('#busca-genero').append(h('option', { value: g }, g)));
    TODOS_GENEROS.forEach(g => $('#fav-genero').append(h('option', { value: g }, g)));
    aplicarPrefsNoFormulario();
  }

  function aplicarPrefsNoFormulario() {
    const p = estado.prefs;
    $$('input[name="humor"]').forEach(i => { i.checked = i.value === p.humor; });
    $$('input[name="genero"]').forEach(i => { i.checked = p.generos.includes(i.value); });
    $$('input[name="tempo"]').forEach(i => { i.checked = Number(i.value) === p.tempo; });
    $$('input[name="idade"]').forEach(i => { i.checked = Number(i.value) === p.idadeMax; });
  }

  function lerPrefsDoFormulario() {
    const humor = $('input[name="humor"]:checked');
    return {
      humor: humor ? humor.value : '',
      generos: $$('input[name="genero"]:checked').map(i => i.value),
      tempo: Number($('input[name="tempo"]:checked').value),
      idadeMax: Number($('input[name="idade"]:checked').value)
    };
  }

  /** Validação com mensagem clara (heurística: prevenção de erros). */
  function validarPrefs(p) {
    if (!p.humor) return 'Escolha como você está agora (passo 1).';
    if (!p.generos.length) return 'Marque pelo menos um gênero (passo 2).';
    return '';
  }

  function mostrarErro(msg) {
    const e = $('#erro-prefs');
    e.textContent = msg;
    e.hidden = !msg;
  }

  function ordenarSugestoes(itens) {
    return itens.sort((a, b) =>
      ((b.compatibilidade ?? -1) - (a.compatibilidade ?? -1)) || (b.filme.nota - a.filme.nota)
    );
  }

  /** Gera 3 recomendações (RF02). `novas` = true é o botão "Outras 3". */
  function gerarRecomendacoes(novas) {
    if (!novas) estado.vistosNaSessao.clear();
    const prefsUsadas = copiarPrefs(estado.prefs);
    estado.prefsRodada = prefsUsadas;
    const { itens, reiniciou } = recommend.proximaRodada(prefsUsadas, {
      vistos: novas ? estado.vistosNaSessao : [],
      recusados: estado.recusados,
      quantidade: 3
    });
    if (reiniciou) {
      estado.vistosNaSessao.clear();
      toast('Você já viu tudo que combina — recomeçando a lista.');
    }
    estado.atuais = itens;
    estado.resultadoAberto = true;
    itens.forEach(p => estado.vistosNaSessao.add(p.filme.id));
    if (itens.length) registrarHistorico(itens.map(p => p.filme.id));
    renderResultado({ animar: true });
  }

  /** Recusa uma sugestão na tela, tenta repor por outra não vista e mantém o foco útil. */
  function recusarSugestao(id) {
    const filme = porId(id);
    if (!filme) return;
    const idx = estado.atuais.findIndex(p => p.filme.id === id);
    const anteriores = estado.atuais.slice();

    recusarTitulo(id);

    const idsNaTela = estado.atuais.map(p => p.filme.id);
    const prefsReposicao = Object.assign(copiarPrefs(estado.prefsRodada || estado.prefs), {
      idadeMax: estado.prefs.idadeMax
    });
    const rodada = recommend.proximaRodada(prefsReposicao, {
      vistos: estado.vistosNaSessao,
      recusados: [...estado.recusados, ...idsNaTela],
      quantidade: 1
    });
    const novo = rodada.itens[0] || null;
    if (novo) {
      estado.vistosNaSessao.add(novo.filme.id);
      registrarHistorico([novo.filme.id]);
      estado.atuais.push(novo);
      ordenarSugestoes(estado.atuais);
    }

    const idsAposTroca = estado.atuais.map(p => p.filme.id).join(',');
    renderResultado({ animar: false, destacarId: novo ? novo.filme.id : null });

    // Mantém o foco em um controle útil dentro de #resultado (nunca cai no body)
    const grade = $('#grade-resultado');
    let alvoFoco = null;
    if (novo) {
      const cartaoNovo = $$('.cartao', grade).find(c => c.dataset.id === novo.filme.id);
      if (cartaoNovo) alvoFoco = $('.cartao__abrir', cartaoNovo);
    }
    if (!alvoFoco && estado.atuais.length) {
      const cartoes = $$('.cartao', grade);
      const alvo = cartoes[Math.min(Math.max(idx, 0), cartoes.length - 1)];
      if (alvo) alvoFoco = $('.cartao__abrir', alvo);
    }
    if (!alvoFoco) alvoFoco = $('button', grade) || $('#btn-outras');
    if (alvoFoco) alvoFoco.focus({ preventScroll: true });

    toast(filme.titulo + ' recusado. Não vai mais aparecer.', () => {
      tirarRecusa(id);
      if (estado.atuais.map(p => p.filme.id).join(',') === idsAposTroca) {
        estado.atuais = anteriores.filter(p => p.filme.idade <= estado.prefs.idadeMax);
        if (!estado.atuais.length) estado.resultadoAberto = false;
        renderResultado({ animar: false });
      }
      if (abaDoHash() === 'match') renderMatch();
    });
  }

  function renderResultado({ animar = false, destacarId = null } = {}) {
    const caixa = $('#resultado');
    const grade = $('#grade-resultado');
    if (!estado.resultadoAberto && !estado.atuais.length) {
      grade.replaceChildren();
      caixa.hidden = true;
      return;
    }
    caixa.hidden = false;
    $('#btn-outras').disabled = estado.atuais.length === 0;

    if (!estado.atuais.length) {
      grade.replaceChildren(
        h('div', { class: 'vazio' },
          h('p', {}, 'Nenhum título disponível com esses filtros — todos foram recusados.'),
          h('button', { type: 'button', class: 'btn btn--secundario', onclick: () => esquecerRecusados({ focarResultado: true }) }, 'Esquecer títulos recusados')
        )
      );
      return;
    }
    grade.replaceChildren(
      ...estado.atuais.map(p => cartaoEl(p.filme, {
        motivo: p.motivo,
        compatibilidade: p.compatibilidade,
        aoRecusar: () => recusarSugestao(p.filme.id),
        classeExtra: 'cartao--sugestao',
        semAnimacao: !animar && p.filme.id !== destacarId
      }))
    );
  }

  /* --- ME SURPREENDA --- */
  function fecharSurpresa() {
    estado.surpresaAberta = false;
    estado.surpresaAtual = null;
    estado.surpresaVirada = false;
    $('#surpresa-palco').replaceChildren();
    renderSurpresa();
  }

  function sortearSurpresa({ rolar = true } = {}) {
    mostrarErro('');
    const idadeAnterior = estado.prefs.idadeMax;
    const prefs = lerPrefsDoFormulario();
    estado.prefs = prefs;
    storage.salvar('prefs', prefs);
    if (prefs.idadeMax !== idadeAnterior) aoMudarIdade();

    const sorteado = recommend.surpreender(prefs, {
      recusados: estado.recusados,
      favoritos: estado.favoritos,
      vistos: estado.surpresaVistos
    });

    estado.surpresaAberta = true;
    estado.surpresaVirada = false;

    if (!sorteado) {
      estado.surpresaAtual = null;
      renderSurpresa({ rolar });
      return;
    }

    if (sorteado.reiniciou) estado.surpresaVistos.clear();
    estado.surpresaVistos.add(sorteado.filme.id);
    estado.surpresaAtual = sorteado;
    renderSurpresa({ rolar });
  }

  function renderSurpresa({ rolar = false } = {}) {
    const secao = $('#surpresa');
    if (!estado.surpresaAberta) { secao.hidden = true; return; }
    secao.hidden = false;

    const palco = $('#surpresa-palco');
    if (!estado.surpresaAtual) {
      const btnEsquecer = estado.recusados.length
        ? h('button', {
            type: 'button',
            class: 'btn btn--secundario',
            onclick: () => { esquecerRecusados(); sortearSurpresa({ rolar: false }); }
          }, 'Esquecer títulos recusados')
        : null;
      palco.replaceChildren(
        h('div', { class: 'vazio' },
          h('p', {}, 'Não há mais títulos novos para surpreender com os filtros atuais.'),
          btnEsquecer
        )
      );
      if (rolar) secao.scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'start' });
      (btnEsquecer || $('#btn-surpresa')).focus({ preventScroll: true });
      return;
    }

    const costas = h('button', {
      type: 'button',
      class: 'surpresa__costas',
      'aria-label': 'Virar o cartão e revelar a surpresa',
      onclick: virarSurpresa
    },
      h('span', { class: 'surpresa__etiqueta', 'aria-hidden': 'true' }, 'Sessão Surpresa · CineMatch'),
      h('span', { class: 'surpresa__emblema', 'aria-hidden': 'true' }, '★'),
      h('span', { class: 'surpresa__chamada' }, 'Toque para virar'),
      h('span', { class: 'surpresa__sub', 'aria-hidden': 'true' }, 'Ingresso especial — revele seu próximo play')
    );

    // Frente entra vazia no DOM para não vazar o título antes da virada
    const frente = h('article', {
      class: 'surpresa__frente',
      inert: true,
      'aria-hidden': 'true'
    });

    const cartao = h('div', { class: 'surpresa__cartao' }, costas, frente);
    palco.replaceChildren(h('div', { class: 'surpresa__cena' }, cartao));

    if (rolar) secao.scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'start' });
    costas.focus({ preventScroll: true });
  }

  function virarSurpresa() {
    if (estado.surpresaVirada || !estado.surpresaAtual) return;
    const cartao = $('#surpresa .surpresa__cartao');
    const costas = $('#surpresa .surpresa__costas');
    const frente = $('#surpresa .surpresa__frente');
    if (!cartao || !costas || !frente) return;

    estado.surpresaVirada = true;
    const { filme, compatibilidade, motivo } = estado.surpresaAtual;
    registrarHistorico([filme.id]);

    const btnTitulo = h('button', {
      type: 'button',
      class: 'cartao__abrir',
      'aria-haspopup': 'dialog',
      onclick: () => abrirDetalhe(filme.id)
    }, filme.titulo);

    frente.dataset.id = filme.id;
    frente.replaceChildren(
      h('div', { class: 'cartao__poster' }, posterEl(filme), botaoFavEl(filme)),
      h('div', { class: 'cartao__corpo' },
        h('h3', { class: 'cartao__titulo' }, btnTitulo),
        h('p', { class: 'cartao__meta' },
          h('span', { class: 'nota', title: 'Nota de referência' }, '★ ' + filme.nota.toFixed(1)),
          ' · ' + formatarDuracao(filme.duracao) + (filme.tipo === 'série' ? '/ep' : '') +
          ' · ' + (filme.idade ? filme.idade + '+' : 'Livre')),
        h('p', { class: 'cartao__cat' }, filme.generos.join(' · ')),
        compatEl(compatibilidade),
        motivo ? h('p', { class: 'cartao__motivo' }, motivo) : null,
        h('p', { class: 'cartao__sinopse' }, filme.sinopse),
        h('div', { class: 'cartao__acoes surpresa__acoes' },
          h('button', {
            type: 'button',
            class: 'btn btn--fantasma btn-recusar-surpresa',
            'aria-label': 'Não quero ver: ' + filme.titulo,
            onclick: () => recusarSurpresa(filme.id)
          }, 'Não quero ver'),
          h('button', {
            type: 'button',
            id: 'btn-outra-surpresa',
            class: 'btn btn--primario',
            onclick: () => sortearSurpresa({ rolar: false })
          }, 'Outra surpresa')
        )
      )
    );

    frente.inert = false;
    frente.removeAttribute('inert');
    frente.removeAttribute('aria-hidden');
    costas.inert = true;
    costas.setAttribute('inert', '');
    costas.setAttribute('aria-hidden', 'true');
    cartao.classList.add('surpresa__cartao--virado');
    btnTitulo.focus({ preventScroll: true });
  }

  function recusarSurpresa(id) {
    const filme = porId(id);
    if (!filme) return;
    const { estavaNasSugestoes } = recusarTitulo(id);
    if (estavaNasSugestoes) renderResultado({ animar: false });
    toast(filme.titulo + ' recusado. Não vai mais aparecer.', () => {
      tirarRecusa(id);
      if (abaDoHash() === 'match') renderMatch();
    });
    sortearSurpresa({ rolar: false });
  }

  /* --- MATCH --- */
  function montarFila() {
    const fora = new Set([...estado.recusados, ...estado.favoritos]);
    const candidatos = lista.filter(f => !fora.has(f.id) && f.idade <= estado.prefs.idadeMax);
    // embaralha (Fisher–Yates)
    for (let i = candidatos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidatos[i], candidatos[j]] = [candidatos[j], candidatos[i]];
    }
    estado.fila = candidatos;
  }

  function renderMatchInfo() {
    $('#info-recusados').textContent = estado.recusados.length
      ? '(' + estado.recusados.length + ' recusado' + (estado.recusados.length > 1 ? 's' : '') + ')' : '';
  }

  function renderMatch() {
    renderMatchInfo();
    const area = $('#match-area');
    const disponivel = estado.fila.length > 0;
    $('#btn-aceitar').disabled = !disponivel;
    $('#btn-recusar').disabled = !disponivel;
    if (!disponivel) {
      area.replaceChildren(h('p', { class: 'vazio' }, 'Acabaram os títulos do Match. Use "Esquecer títulos recusados" para recomeçar.'));
      return;
    }
    const filme = estado.fila[0];
    const cartao = cartaoEl(filme);
    cartao.classList.add('cartao--match');
    cartao.querySelector('.btn-fav').remove(); // aqui as ações são os botões grandes
    ativarArrastar(cartao);
    area.replaceChildren(cartao, h('p', { class: 'sub sub--pequeno' }, 'Restam ' + estado.fila.length + ' títulos nesta rodada.'));
  }

  function decidirMatch(aceitou) {
    if (!estado.fila.length) return;
    const filme = estado.fila.shift();
    if (aceitou) {
      if (!ehFavorito(filme.id)) { estado.favoritos.push(filme.id); storage.salvar('favoritos', estado.favoritos); }
      tirarRecusa(filme.id, { recolocarNaFila: false });
      if (estado.surpresaAtual && !estado.surpresaVirada && estado.surpresaAtual.filme.id === filme.id) {
        fecharSurpresa();
      }
      sincronizarBotoesFavorito(filme.id);
      renderFavoritos({ animarBarras: false });
      toast(filme.titulo + ' → favoritos ♥');
    } else {
      const { estavaNasSugestoes } = recusarTitulo(filme.id);
      if (estavaNasSugestoes) renderResultado({ animar: false });
      toast(filme.titulo + ' recusado. Não vai mais aparecer.', () => {
        tirarRecusa(filme.id);
        renderMatch();
      });
    }
    $('#cont-fav').textContent = estado.favoritos.length;
    renderMatch();
  }

  /** Gesto de arrastar (mouse e toque) no cartão do Match. */
  function ativarArrastar(cartao) {
    let inicioX = null, dx = 0;
    cartao.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      inicioX = e.clientX; dx = 0; cartao.setPointerCapture(e.pointerId);
      cartao.classList.add('arrastando');
    });
    cartao.addEventListener('pointermove', e => {
      if (inicioX === null) return;
      dx = e.clientX - inicioX;
      cartao.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 20 + 'deg)';
      cartao.dataset.lado = dx > 40 ? 'aceitar' : dx < -40 ? 'recusar' : '';
    });
    const soltar = () => {
      if (inicioX === null) return;
      const limite = 90;
      inicioX = null;
      cartao.classList.remove('arrastando');
      if (dx > limite) decidirMatch(true);
      else if (dx < -limite) decidirMatch(false);
      else { cartao.style.transform = ''; cartao.dataset.lado = ''; }
    };
    cartao.addEventListener('pointerup', soltar);
    cartao.addEventListener('pointercancel', soltar);
  }

  /* --- BUSCAR --- */
  function renderBusca() {
    const texto = $('#busca-texto').value.trim().toLowerCase();
    const genero = $('#busca-genero').value;
    const tipo = $('#busca-tipo').value;
    const achados = lista.filter(f =>
      (!texto || f.titulo.toLowerCase().includes(texto) || f.sinopse.toLowerCase().includes(texto)) &&
      (!genero || f.generos.includes(genero)) &&
      (!tipo || f.tipo === tipo));
    $('#busca-info').textContent = achados.length
      ? achados.length + (achados.length === 1 ? ' título encontrado.' : ' títulos encontrados.')
      : 'Nenhum título com esses filtros. Tente outro termo ou limpe o gênero.';
    $('#grade-busca').replaceChildren(...achados.map(f => cartaoEl(f)));
  }

  /* --- FAVORITOS + ESTATÍSTICAS + DECIDE POR MIM --- */
  /** Critérios de ordenação da lista de favoritos. */
  const ORDENS = {
    nota: (a, b) => b.nota - a.nota,
    duracao: (a, b) => a.duracao - b.duracao,
    ano: (a, b) => b.ano - a.ano,
    nome: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')
  };

  function renderListaFavoritos(todos) {
    const genero = $('#fav-genero').value;
    const ordem = $('#fav-ordem').value;
    const filtrados = genero ? todos.filter(f => f.generos.includes(genero)) : todos.slice();
    if (ORDENS[ordem]) filtrados.sort(ORDENS[ordem]); else filtrados.reverse(); // "recente" = último salvo primeiro

    $('#grade-fav').replaceChildren(...(filtrados.length || !todos.length
      ? filtrados.map(f => cartaoEl(f, { estrelas: true, semAnimacao: true }))
      : [h('p', { class: 'vazio' }, 'Nenhum favorito nesse gênero. Escolha "Todos" para ver a lista completa.')]));
  }

  function renderFavoritos({ animarBarras = false } = {}) {
    const todos = estado.favoritos.map(porId).filter(Boolean);
    $('#vazio-fav').hidden = todos.length > 0;
    $('#fav-barra').hidden = todos.length === 0;
    $('#btn-decide').disabled = todos.length < 2;

    renderListaFavoritos(todos);
    renderEstatisticas(todos, { animarBarras });
  }

  function renderEstatisticas(favs, { animarBarras = false } = {}) {
    const caixa = $('#estatisticas');
    caixa.hidden = favs.length === 0;
    if (!favs.length) return;

    const resumo = stats.resumir(favs, estado.avaliacoes);
    const maximo = resumo.generos.length ? resumo.generos[0].quantidade : 1;

    const partesTempo = [];
    if (resumo.filmes > 0) {
      partesTempo.push(
        resumo.filmes + (resumo.filmes === 1 ? ' filme' : ' filmes') +
        ' (' + formatarDuracao(resumo.minutosFilmes) + ')'
      );
    }
    if (resumo.series > 0) {
      partesTempo.push(
        (resumo.series === 1
          ? '1 episódio de 1 série'
          : '1 episódio de cada uma das ' + resumo.series + ' séries') +
        ' (' + formatarDuracao(resumo.minutosSeries) + ')'
      );
    }
    const explicacaoTempo = partesTempo.join(' + ');

    const numero = (valor, rotulo) => h('div', { class: 'stat' }, h('strong', {}, valor), h('span', {}, rotulo));
    const animar = animarBarras && !reduzMovimento();

    const barras = h('ul', {
      class: 'barras' + (animar ? ' barras--animar' : ''),
      'aria-label': 'Favoritos por gênero'
    },
      resumo.generos.map(g => {
        const pct = Math.max(0, Math.min(100, (g.quantidade / maximo) * 100));
        const rotulo = g.quantidade + (g.quantidade === 1 ? ' título' : ' títulos') + ' · ' + formatarDuracao(g.minutos);
        return h('li', {},
          h('span', { class: 'barras__nome' }, g.genero),
          h('span', { class: 'barras__trilho', 'aria-hidden': 'true' },
            h('span', { class: 'barras__valor', style: 'width:' + pct + '%' })
          ),
          h('span', { class: 'barras__meta' }, rotulo)
        );
      })
    );

    const grafico = h('figure', { class: 'grafico' },
      h('figcaption', { class: 'grafico__titulo' }, 'Favoritos por gênero'),
      h('p', { class: 'grafico__nota' }, 'Um título pode contar em mais de um gênero.'),
      barras
    );

    caixa.replaceChildren(
      h('h3', {}, 'Suas estatísticas'),
      h('div', { class: 'stat stat--destaque' },
        h('span', { class: 'stat__rotulo' }, 'Tempo total'),
        h('strong', { id: 'tempo-total', class: 'stat__tempo' }, formatarDuracao(resumo.minutos)),
        h('p', { class: 'stat__detalhe' }, explicacaoTempo)
      ),
      h('div', { class: 'stats__nums' },
        numero(String(resumo.total), 'favoritos'),
        numero(resumo.generos.length ? resumo.generos[0].genero : '—', 'gênero mais salvo'),
        numero(resumo.notaMedia === null ? '—' : resumo.notaMedia.toFixed(1) + ' ★', 'sua nota média')
      ),
      grafico
    );
  }

  /** "Decide por mim": embaralha os nomes e para num sorteado. */
  let sorteando = false;
  function decidirPorMim() {
    const favs = estado.favoritos.map(porId).filter(Boolean);
    if (favs.length < 2 || sorteando) return;
    const caixa = $('#sorteio');
    const escolhido = favs[Math.floor(Math.random() * favs.length)];
    caixa.hidden = false;
    caixa.classList.remove('sorteio--fim');

    const finalizar = () => {
      caixa.classList.add('sorteio--fim');
      caixa.replaceChildren(h('p', {}, 'Hoje você assiste:'), h('strong', {}, escolhido.titulo),
        h('p', { class: 'sub sub--pequeno' }, formatarDuracao(escolhido.duracao) + (escolhido.tipo === 'série' ? ' por episódio' : '') + ' · ' + escolhido.generos.join(' · ')));
      sorteando = false;
      registrarHistorico([escolhido.id]);
    };
    if (reduzMovimento()) return finalizar();

    sorteando = true;
    let ciclos = 0;
    const timer = setInterval(() => {
      const f = favs[ciclos % favs.length];
      caixa.replaceChildren(h('strong', { class: 'sorteio__roleta' }, f.titulo));
      if (++ciclos > 18) { clearInterval(timer); finalizar(); }
    }, 110);
  }

  /* --- HISTÓRICO --- */
  function renderHistorico() {
    const itens = estado.historico.filter(x => porId(x.id));
    $('#vazio-hist').hidden = itens.length > 0;
    $('#btn-limpar-hist').disabled = itens.length === 0;
    const fmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    $('#lista-hist').replaceChildren(...itens.map(({ id, data }) => {
      const f = porId(id);
      return h('li', { class: 'hist-item' },
        h('time', { datetime: data }, fmt.format(new Date(data))),
        h('div', {},
          h('strong', {}, f.titulo),
          h('span', { class: 'hist-item__meta' }, ' · ' + f.generos.join(' · ') + ' · ★ ' + f.nota.toFixed(1))),
        h('button', {
          type: 'button', class: 'btn btn--fantasma btn--pequeno',
          'data-fav-id': id,
          'data-fav-hist': '1',
          'aria-label': (ehFavorito(id) ? 'Remover dos favoritos: ' : 'Favoritar: ') + f.titulo,
          'aria-pressed': String(ehFavorito(id)),
          onclick: () => alternarFavorito(id)
        }, ehFavorito(id) ? '♥' : '♡'));
    }));
  }

  /* ---------- 5) TEMA E CONFIGURAÇÕES ---------- */
  function aplicarTema(tema) {
    document.documentElement.dataset.tema = tema;
    $('#icone-tema').textContent = tema === 'escuro' ? '🌙' : '☀️';
    // rótulo fixo + aria-pressed (mudar os dois ao mesmo tempo confunde leitores de tela)
    $('#btn-tema').setAttribute('aria-pressed', String(tema === 'claro'));
    $('#btn-tema').setAttribute('aria-label', 'Tema claro');
  }

  function alternarTema() {
    const novo = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    storage.salvar('tema', novo);
    aplicarTema(novo);
  }

  function msgConfig(texto, ehErro) {
    const m = $('#cfg-msg');
    m.textContent = texto; m.hidden = !texto;
    m.classList.toggle('erro--ok', !ehErro);
  }

  function ligarConfiguracoes() {
    const dlg = $('#dlg-config');
    $('#btn-config').addEventListener('click', () => {
      $('#cfg-chave').value = storage.ler('tmdbKey', '');
      msgConfig('');
      dlg.showModal();
    });
    $('#cfg-salvar').addEventListener('click', () => {
      const valor = $('#cfg-chave').value.trim();
      if (valor) storage.salvar('tmdbKey', valor); else storage.remover('tmdbKey');
      dlg.close();
      toast(valor ? 'Chave salva. Carregando pôsteres reais…' : 'Chave removida. Usando a base local.');
      atualizarTudo();
      if (abaDoHash() === 'match') renderMatch();
    });
    $('#cfg-testar').addEventListener('click', async () => {
      const valor = $('#cfg-chave').value.trim();
      if (!valor) return msgConfig('Cole uma chave para testar.', true);
      const antiga = storage.ler('tmdbKey', '');
      storage.salvar('tmdbKey', valor);
      msgConfig('Testando…', false);
      try { await api.testarChave(); msgConfig('Chave válida! Clique em Salvar.', false); }
      catch (e) { msgConfig(e.message, true); }
      finally { if (antiga) storage.salvar('tmdbKey', antiga); else storage.remover('tmdbKey'); }
    });
    $('#cfg-apagar').addEventListener('click', () => {
      if (!confirm('Apagar favoritos, histórico, avaliações, preferências e chave deste navegador?')) return;
      ['prefs', 'favoritos', 'historico', 'avaliacoes', 'recusados', 'tmdbKey', 'posters', 'tema'].forEach(storage.remover);
      location.reload();
    });
  }

  /* ---------- 6) INÍCIO ---------- */
  function ligarEventos() {
    $('#form-prefs').addEventListener('submit', e => {
      e.preventDefault();
      const prefs = lerPrefsDoFormulario();
      const erro = validarPrefs(prefs);
      mostrarErro(erro);
      if (erro) return;
      const idadeAnterior = estado.prefs.idadeMax;
      estado.prefs = prefs;
      storage.salvar('prefs', prefs);
      if (prefs.idadeMax !== idadeAnterior) aoMudarIdade();
      estado.vistosNaSessao.clear();
      gerarRecomendacoes(false);
      $('#resultado').scrollIntoView({ behavior: reduzMovimento() ? 'auto' : 'smooth', block: 'start' });
    });
    // Salva as escolhas assim que mudam (não se perde ao recarregar)
    $('#form-prefs').addEventListener('change', () => {
      mostrarErro('');
      const idadeAnterior = estado.prefs.idadeMax;
      const p = lerPrefsDoFormulario();
      estado.prefs = p; storage.salvar('prefs', p);
      if (p.idadeMax !== idadeAnterior) aoMudarIdade();
    });
    $('#btn-limpar-prefs').addEventListener('click', () => {
      const idadeAnterior = estado.prefs.idadeMax;
      estado.prefs = copiarPrefs(PREFS_PADRAO);
      storage.salvar('prefs', estado.prefs);
      aplicarPrefsNoFormulario(); mostrarErro('');
      if (estado.prefs.idadeMax !== idadeAnterior) aoMudarIdade();
      toast('Escolhas limpas.');
    });
    $('#btn-surpresa').addEventListener('click', () => sortearSurpresa({ rolar: true }));
    $('#btn-outras').addEventListener('click', () => gerarRecomendacoes(true));

    $('#btn-aceitar').addEventListener('click', () => decidirMatch(true));
    $('#btn-recusar').addEventListener('click', () => decidirMatch(false));
    $('#btn-zerar-recusados').addEventListener('click', esquecerRecusados);
    document.addEventListener('keydown', e => {
      if (abaDoHash() !== 'match' || e.target.closest('input, select, textarea, dialog')) return;
      if (e.key === 'ArrowRight') decidirMatch(true);
      if (e.key === 'ArrowLeft') decidirMatch(false);
    });

    ['#busca-texto', '#busca-genero', '#busca-tipo'].forEach(s => $(s).addEventListener('input', renderBusca));
    $('#form-busca').addEventListener('submit', e => e.preventDefault());

    $('#btn-decide').addEventListener('click', decidirPorMim);
    $('#fav-ordem').addEventListener('change', () => renderListaFavoritos(estado.favoritos.map(porId).filter(Boolean)));
    $('#fav-genero').addEventListener('change', () => renderListaFavoritos(estado.favoritos.map(porId).filter(Boolean)));
    $('#btn-exportar').addEventListener('click', exportarFavoritos);
    $('#btn-fechar-dica').addEventListener('click', () => {
      $('#dica').hidden = true;
      storage.salvar('dicaVista', true);
    });
    $('#btn-limpar-hist').addEventListener('click', () => {
      const copia = estado.historico.slice();
      estado.historico = []; storage.salvar('historico', []);
      renderHistorico();
      toast('Histórico limpo.', () => { estado.historico = copia; storage.salvar('historico', copia); renderHistorico(); });
    });
    $('#btn-tema').addEventListener('click', alternarTema);
    window.addEventListener('hashchange', () => irParaAba(abaDoHash(), true));
  }

  function iniciar() {
    aplicarTema(document.documentElement.dataset.tema || 'escuro');
    montarFormulario();
    ligarEventos();
    ligarConfiguracoes();
    montarFila();
    $('#cont-fav').textContent = estado.favoritos.length;
    $('#dica').hidden = storage.ler('dicaVista', false); // dica só no primeiro acesso
    renderBusca();
    renderFavoritos();
    irParaAba(abaDoHash(), false);
  }

  iniciar();
})();
