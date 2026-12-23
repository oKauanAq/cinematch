'use strict';
const assert = require('node:assert/strict');
const { tela, livre, humor, genero, recomendar, desfazer } = require('./tela');

const recusar = '.btn-recusar-sugestao';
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
    if (i) await p.clicar('#btn-outras');
    (await sugestoes(p)).forEach(id => vistos.add(id));
  }
  assert.equal(vistos.size, 16);
  const antes = await sugestoes(p);
  assert.ok(antes.includes('interestelar'));
  // Interestelar passa a ser o único com Drama e humor curioso.
  const alvo = antes.find(id => id !== 'interestelar');
  await p.clicar(genero, '#generos [value="Drama"] + span', '#humores [value=curioso] + span',
    '#resultado [data-id="' + alvo + '"] ' + recusar);
  const depois = await sugestoes(p);
  assert.ok(!depois.includes(alvo) && antes.filter(x => x !== alvo).every(x => depois.includes(x)));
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
