'use strict';
const assert = require('node:assert/strict');
const { tela, livre, humor, genero, recomendar, desfazer } = require('./tela');

const recusar = '.btn-recusar-sugestao';
const drama = '#generos [value="Drama"] + span';
const curioso = '#humores [value=curioso] + span';
async function sugestoes(p) {
  const ids = await p.ids('#resultado');
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
  return ids;
}

tela('valida os dois passos e explica três sugestões em ordem de compatibilidade', async p => {
  await p.clicar(recomendar);
  assert.match(await p.texto('#erro-prefs'), /passo 1/);
  await p.clicar(humor, recomendar);
  assert.match(await p.texto('#erro-prefs'), /gênero.*passo 2/);
  assert.deepEqual(await p.ids('#resultado'), []);
  await p.clicar(genero, recomendar);
  assert.ok(await p.avaliar(() => document.querySelector('#erro-prefs').hidden));
  await p.esperar(() => [...document.querySelectorAll('#resultado .cartao')].every(c =>
    ['.compat__valor', '.cartao__motivo'].every(s => c.querySelector(s)?.checkVisibility({ opacityProperty: true }))));
  let anterior = 100;
  for (const id of await sugestoes(p)) {
    const raiz = '#resultado [data-id="' + id + '"] ';
    const selo = await p.texto(raiz + '.compat__valor');
    assert.match(selo, /^\d{1,3}% compatível$/);
    const valor = parseInt(selo, 10);
    assert.ok(valor >= 0 && valor <= anterior, selo);
    anterior = valor;
    assert.match(await p.texto(raiz + '.cartao__motivo'), /\S.+\./);
    assert.equal(await p.texto(raiz + recusar), 'Não quero ver');
  }
});

tela('recusar repõe, desfazer restaura e favoritar pela busca cancela a recusa', async p => {
  await p.clicar(humor, genero, recomendar);
  const antes = await sugestoes(p);
  const id = antes[0];
  await p.clicar(recusar);
  const depois = await sugestoes(p);
  assert.ok(!depois.includes(id) && antes.slice(1).every(x => depois.includes(x)));
  assert.deepEqual(await p.salvo('recusados'), [id]);
  assert.equal((await p.salvo('historico'))[0].id, depois.find(x => !antes.includes(x)));
  await p.clicar(desfazer);
  assert.deepEqual(await sugestoes(p), antes);
  assert.deepEqual(await p.salvo('recusados'), []);
  await p.clicar(recusar);
  await p.aba('buscar');
  await p.clicar('#buscar [data-fav-id="' + id + '"]');
  assert.deepEqual(await p.salvo('favoritos'), [id]);
  assert.deepEqual(await p.salvo('recusados'), []);
  await p.clicar(desfazer);
  assert.deepEqual(await p.salvo('recusados'), [id]);
  assert.deepEqual(await p.salvo('favoritos'), []);
});

tela('recusa permanece por várias voltas de Outras 3 e após recarregar', async p => {
  await p.clicar(livre, humor, genero, recomendar);
  const [id] = await sugestoes(p);
  await p.clicar(recusar);
  for (const recarregar of [false, true]) {
    if (recarregar) {
      await p.carregar(true);
      await p.clicar(recomendar);
    }
    assert.deepEqual(await p.salvo('recusados'), [id]);
    const vistos = new Set();
    for (let i = 0; i < 16; i++) {
      if (i) await p.clicar('#btn-outras');
      const rodada = await sugestoes(p);
      assert.ok(!rodada.includes(id), id + ' voltou na rodada ' + i);
      rodada.forEach(x => vistos.add(x));
    }
    assert.equal(vistos.size, 15);
  }
});

tela('após ver os 16, repõe sem repetir nem mesmo o melhor título ainda na tela', async p => {
  await p.clicar(livre, humor, genero, recomendar);
  const vistos = new Set(await sugestoes(p));
  await p.clicar(recusar);
  for (let i = 0; i <= 4; i++) {
    // Os três últimos inéditos incluem Interestelar. Trocar antes de iniciar a rodada
    // faz dele o melhor entre todos os 16, mesmo com o bônus aleatório.
    if (i === 4) await p.clicar(genero, drama, curioso);
    if (i) await p.clicar('#btn-outras');
    (await sugestoes(p)).forEach(id => vistos.add(id));
  }
  assert.equal(vistos.size, 16);
  const antes = await sugestoes(p);
  assert.equal(antes[0], 'interestelar');
  const alvo = antes[1];
  await p.clicar('#resultado [data-id="' + alvo + '"] ' + recusar);
  const depois = await sugestoes(p);
  assert.ok(!depois.includes(alvo) && antes.filter(x => x !== alvo).every(x => depois.includes(x)));
  assert.ok(depois.some(id => vistos.has(id) && !antes.includes(id)));
});

tela('Livre / 10 atualiza o Match imediatamente, recusa remove sugestões e Esquecer recupera o foco', async p => {
  await p.clicar(livre, humor, genero, recomendar);
  const iniciais = await sugestoes(p);
  await p.aba('match');
  assert.match(await p.texto('#match-area .sub'), /Restam 16 títulos/);
  const fila = new Set();
  for (let i = 0; i < 16; i++) {
    const [id] = await p.ids('#match-area');
    assert.match(await p.texto('#match-area .cartao__meta'), /(Livre|10\+)$/);
    fila.add(id);
    await p.clicar('#btn-recusar');
    assert.deepEqual(await p.ids('#resultado'), iniciais.filter(x => !fila.has(x)));
  }
  assert.equal(fila.size, 16);
  assert.match(await p.texto('#match-area .vazio'), /Acabaram/);
  assert.deepEqual(await p.salvo('recusados'), [...fila]);
  await p.aba('descobrir');
  await p.clicar(recomendar);
  assert.match(await p.texto('#resultado .vazio p'), /todos foram recusados/);
  const botao = '#resultado .vazio button';
  assert.equal(await p.texto(botao), 'Esquecer títulos recusados');
  await p.avaliar(s => document.querySelector(s).focus(), botao);
  await p.clicar(botao);
  assert.ok(await p.avaliar(() => document.activeElement === document.querySelector('#resultado .cartao__abrir')));
  await sugestoes(p);
  assert.deepEqual(await p.salvo('recusados'), []);
  await p.clicar('#btn-limpar-prefs');
  await p.aba('match');
  assert.match(await p.texto('#match-area .sub'), /Restam 64 títulos/);
});

tela('Livre / 10 tira só as sugestões acima do limite e Desfazer respeita a nova idade', async p => {
  await p.deixarCandidatos('matrix', 'interestelar', 'toy-story');
  await p.clicar(humor, genero, recomendar);
  const antes = await sugestoes(p);
  assert.ok(antes.includes('matrix'));
  const permitidos = antes.filter(id => id !== 'matrix');
  await p.clicar(livre);
  assert.deepEqual(await p.ids('#resultado'), permitidos);
  assert.ok(await p.avaliar(() => document.querySelector('#resultado').checkVisibility()));

  // Sem reposição, baixar a idade mantém os mesmos dois cartões até o Desfazer.
  await p.clicar('#idade [value="18"] + span', recomendar);
  assert.deepEqual(await sugestoes(p), antes);
  await p.clicar('#resultado [data-id=matrix] ' + recusar);
  assert.deepEqual(await p.ids('#resultado'), permitidos);
  assert.ok((await p.salvo('recusados')).includes('matrix'));
  await p.clicar(livre, desfazer);
  assert.ok(!(await p.salvo('recusados')).includes('matrix'));
  assert.deepEqual(await p.ids('#resultado'), permitidos);
});

tela('Livre / 10 esconde o resultado sem atribuir a falta de sugestões a recusas', async p => {
  await p.deixarCandidatos('matrix', 'dark', 'friends');
  await p.clicar(humor, genero, recomendar);
  await sugestoes(p);
  await p.clicar(livre);
  assert.deepEqual(await p.ids('#resultado'), []);
  assert.ok(await p.avaliar(() => document.querySelector('#resultado').hidden));
  assert.doesNotMatch(await p.avaliar(() => document.querySelector('#resultado').textContent), /todos foram recusados/i);
});

tela('Limpar escolhas volta a 18 e libera o único candidato no Match', async p => {
  await p.deixarCandidatos('dark');
  await p.clicar(livre);
  await p.aba('match');
  assert.match(await p.texto('#match-area .vazio'), /Acabaram/);
  await p.aba('descobrir');
  await p.clicar('#btn-limpar-prefs');
  assert.equal((await p.salvo('prefs')).idadeMax, 18);
  assert.equal(await p.avaliar(() => document.querySelector('#idade :checked').value), '18');
  await p.aba('match');
  assert.deepEqual(await p.ids('#match-area'), ['dark']);
});

tela('Não quero ver mantém porcentagens, motivos e ordem da rodada após editar humor e gênero', async p => {
  await p.deixarCandidatos('toy-story', 'shrek', 'divertida-mente', 'interestelar');
  await p.clicar(humor, genero, recomendar);
  const originais = await p.salvo('prefs');
  const antes = await sugestoes(p);
  assert.ok(!antes.includes('interestelar'));
  await p.clicar(curioso, genero, drama);
  const atuais = await p.salvo('prefs');
  assert.equal(atuais.humor, 'curioso');
  assert.deepEqual(atuais.generos, ['Drama']);
  await p.clicar(recusar);
  const depois = await sugestoes(p);
  assert.deepEqual(depois, [...antes.slice(1), 'interestelar']);

  const esperados = await p.avaliar((ids, prefs) => {
    const itens = CM.recommend.recomendar(prefs, { quantidade: CM.movies.lista.length });
    return ids.map(id => {
      const { filme, motivo } = itens.find(item => item.filme.id === id);
      return { valor: CM.recommend.compatibilidade(filme, prefs), motivo };
    });
  }, depois, originais);
  let anterior = 100;
  for (const [i, id] of depois.entries()) {
    const raiz = '#resultado [data-id="' + id + '"] ';
    const { valor, motivo } = esperados[i];
    assert.equal(await p.texto(raiz + '.compat__valor'), valor + '% compatível');
    assert.equal(await p.texto(raiz + '.cartao__motivo'), motivo);
    assert.ok(valor <= anterior);
    anterior = valor;
  }
});
