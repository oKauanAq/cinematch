'use strict';
const assert = require('node:assert/strict');
const { tela, humor, genero, recomendar, desfazer } = require('./tela');

const salvar = id => '#buscar [data-fav-id="' + id + '"]';

tela('favoritos somam filmes e episódios, mostram cada gênero e atualizam a média', async p => {
  await p.aba('buscar');
  await p.clicar(salvar('interestelar'), salvar('dark'));
  await p.aba('favoritos');
  assert.equal(await p.texto('#tempo-total'), '3h49min');
  assert.equal(await p.texto('.stat__detalhe'), '1 filme (2h49min) + 1 episódio de 1 série (1h)');
  await p.aba('buscar');
  await p.clicar(salvar('matrix'), salvar('friends'));
  await p.aba('favoritos');
  // Interestelar 169 + Matrix 136 + Dark 60 + Friends 22 = 387 minutos.
  assert.equal(await p.texto('#tempo-total'), '6h27min');
  assert.equal(await p.texto('.stat__detalhe'), '2 filmes (5h05min) + 1 episódio de cada uma das 2 séries (1h22min)');
  assert.equal(await p.texto('.grafico figcaption'), 'Favoritos por gênero');
  const barras = await p.avaliar(() => [...document.querySelectorAll('.barras li')].map(li => {
    const barra = li.querySelector('.barras__valor');
    const proporcao = barra.offsetWidth / barra.parentElement.offsetWidth;
    return [li.querySelector('.barras__nome').innerText, li.querySelector('.barras__meta').innerText,
      Math.round(proporcao * 100)];
  }));
  assert.deepEqual(barras, [
    ['Ficção Científica', '3 títulos · 6h05min', 100],
    ['Drama', '2 títulos · 3h49min', 67],
    ['Aventura', '1 título · 2h49min', 33],
    ['Ação', '1 título · 2h16min', 33],
    ['Suspense', '1 título · 1h', 33],
    ['Comédia', '1 título · 22min', 33],
    ['Romance', '1 título · 22min', 33]
  ]);
  const media = '.stats__nums .stat:last-child strong';
  assert.equal(await p.texto(media), '—');
  await p.clicar('#grade-fav [data-id=dark] .estrela:nth-child(5)');
  assert.equal(await p.texto(media), '5.0 ★');
  await p.clicar('#grade-fav [data-id=matrix] .estrela:nth-child(2)');
  assert.equal(await p.texto(media), '3.5 ★');
  await p.clicar('#grade-fav [data-fav-id=dark]');
  assert.equal(await p.texto(media), '2.0 ★');
});

tela('busca, detalhes, desfazer, decisão entre favoritos e histórico', async p => {
  await p.aba('buscar');
  await p.avaliar(() => document.querySelector('#busca-texto').focus());
  await p.cdp('Input.insertText', { text: 'MaTrIx' });
  assert.deepEqual(await p.ids('#buscar'), ['matrix']);
  await p.clicar('#buscar .cartao__abrir');
  assert.equal(await p.texto('#dlg-detalhe[open] #det-titulo'), 'Matrix');
  assert.match(await p.texto('#det-conteudo'), /1999.*2h16min/);
  await p.tecla('Escape');
  await p.esperar(() => !document.querySelector('#dlg-detalhe').open);
  await p.clicar(salvar('matrix'), desfazer);
  assert.equal(await p.texto('#cont-fav'), '0');
  await p.clicar(salvar('matrix'));
  await p.avaliar(() => document.querySelector('#busca-texto').focus());
  await p.tecla('Escape');
  await p.esperar(() => document.querySelectorAll('#grade-busca .cartao').length === 64);
  await p.clicar(salvar('friends'));
  await p.aba('favoritos');
  assert.deepEqual(await p.ids('#grade-fav'), ['friends', 'matrix']);
  await p.clicar('#btn-decide');
  const sorteado = await p.texto('#sorteio.sorteio--fim strong');
  assert.ok(['Friends', 'Matrix'].includes(sorteado));
  await p.aba('historico');
  assert.equal(await p.texto('#lista-hist strong'), sorteado);
  await p.clicar('#btn-limpar-hist');
  assert.match(await p.texto('#vazio-hist'), /Nada por aqui/);
  await p.clicar(desfazer);
  assert.equal(await p.texto('#lista-hist strong'), sorteado);
});

tela('setas do Match recusam à esquerda e salvam à direita', async p => {
  await p.aba('match');
  const [primeiro] = await p.ids('#match-area');
  await p.tecla('ArrowLeft');
  assert.deepEqual(await p.salvo('recusados'), [primeiro]);
  const [segundo] = await p.ids('#match-area');
  assert.notEqual(primeiro, segundo);
  await p.tecla('ArrowRight');
  await p.aba('favoritos');
  assert.deepEqual(await p.ids('#grade-fav'), [segundo]);
});

const tema = p => p.avaliar(() => document.documentElement.dataset.tema);
tela('tema escolhido persiste após recarregar', async p => {
  const esperado = await tema(p) === 'claro' ? 'escuro' : 'claro';
  await p.clicar('#btn-tema');
  assert.equal(await tema(p), esperado);
  await p.carregar(true);
  assert.equal(await tema(p), esperado);
});

tela('cinco abas sem rolagem horizontal nos dois temas a 360, 768 e 1280 px', async p => {
  await p.clicar(humor, genero, recomendar, '#btn-surpresa', '.surpresa__costas');
  await p.aba('buscar');
  // Reservar um cartão para o Match.
  await p.avaliar(() => {
    for (const botao of [...document.querySelectorAll('#buscar .btn-fav')].slice(1)) botao.click();
  });
  assert.equal((await p.ids('#grade-fav')).length, 63);
  const falhas = [];
  for (const cor of ['claro', 'escuro']) {
    if (await tema(p) !== cor) await p.clicar('#btn-tema');
    assert.equal(await tema(p), cor);
    for (const width of [360, 768, 1280]) {
      await p.cdp('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false });
      for (const aba of ['descobrir', 'match', 'buscar', 'favoritos', 'historico']) {
        await p.aba(aba);
        if (aba === 'descobrir') assert.ok(await p.texto('.surpresa__cartao--virado .cartao__abrir'));
        if (aba === 'favoritos') {
          const nomes = await p.avaliar(() => [...document.querySelectorAll('.barras__nome')].map(e => e.innerText));
          assert.deepEqual(nomes.sort(), ['Aventura', 'Ação', 'Animação', 'Comédia', 'Crime', 'Drama',
            'Fantasia', 'Ficção Científica', 'Romance', 'Suspense', 'Terror'].sort());
        }
        const medidas = await p.avaliar(() => ({
          janela: innerWidth, area: document.documentElement.clientWidth, pagina: document.documentElement.scrollWidth
        }));
        assert.equal(medidas.janela, width);
        if (medidas.pagina > medidas.area) falhas.push({ cor, aba, ...medidas });
      }
    }
  }
  assert.deepEqual(falhas, []);
});
