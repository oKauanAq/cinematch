'use strict';
const assert = require('node:assert/strict');
const { tela, livre } = require('./tela');

const costas = '.surpresa__costas';
const titulo = '.surpresa__frente .cartao__abrir';

async function conferirCostas(p) {
  assert.match(await p.texto(costas), /Toque para virar/);
  assert.ok(await p.avaliar(() => {
    const frente = document.querySelector('.surpresa__frente');
    const verso = document.querySelector('.surpresa__costas');
    return frente.inert && frente.ariaHidden === 'true' && !frente.hasChildNodes() &&
      !frente.dataset.id && !verso.inert && document.activeElement === verso &&
      !document.querySelector('.surpresa__cartao--virado');
  }));
}

async function conferirFrente(p) {
  assert.ok(await p.avaliar(s => {
    const verso = document.querySelector('.surpresa__costas');
    const frente = document.querySelector('.surpresa__cartao--virado .surpresa__frente');
    return verso.inert && verso.ariaHidden === 'true' && !frente.inert &&
      frente.ariaHidden !== 'true' && document.activeElement === document.querySelector(s);
  }, titulo));
  const [id] = await p.ids('#surpresa');
  assert.ok(id);
  assert.equal((await p.salvo('historico'))[0].id, id);
  return id;
}

tela('surpresa sem escolhas preserva segredo e foco, favoritar mantém a frente e Outra volta de costas', async p => {
  await p.movimento('no-preference');
  await p.clicar('#btn-surpresa');
  await conferirCostas(p);
  // A busca oculta já contém o catálogo inteiro. Inspecionamos a seção da surpresa.
  const antes = await p.avaliar(() => document.querySelector('#surpresa').outerHTML);
  assert.deepEqual(await p.salvo('historico') ?? [], []);
  await p.clicar(costas);
  const id = await conferirFrente(p);
  const nome = await p.texto(titulo);
  assert.ok(nome && !antes.includes(nome));
  assert.equal(await p.avaliar(() => document.querySelector('#surpresa .compat')), null);
  await p.esperar(() => !document.querySelector('.surpresa__cartao').getAnimations().length);
  await p.clicar('#surpresa .btn-fav');
  assert.deepEqual(await p.salvo('favoritos'), [id]);
  assert.equal(await p.texto('.surpresa__cartao--virado .cartao__abrir'), nome);
  await p.clicar('#btn-outra-surpresa');
  await conferirCostas(p);
  await p.aba('historico');
  assert.equal(await p.texto('#lista-hist strong'), nome);
  assert.equal((await p.salvo('historico')).length, 1);
});

for (const [nome, tecla] of [['Enter', 'Enter'], ['Espaço', ' ']]) {
  tela('virada por ' + nome + ' com movimento reduzido mostra só a frente, sem giro', async p => {
    await p.clicar('#btn-surpresa');
    await conferirCostas(p);
    await p.tecla(tecla);
    await conferirFrente(p);
    assert.ok(await p.avaliar(() => {
      const estilo = getComputedStyle(document.querySelector('.surpresa__cartao'));
      return matchMedia('(prefers-reduced-motion: reduce)').matches &&
        estilo.transform === 'none' && estilo.transitionProperty === 'none' &&
        !document.querySelector('.surpresa__costas').checkVisibility() &&
        document.querySelector('.surpresa__frente').checkVisibility();
    }));
  });
}

tela('recusar a surpresa sorteia outra e exclui a recusada mesmo após reiniciar', async p => {
  await p.clicar(livre, '#btn-surpresa', costas);
  const id = await conferirFrente(p);
  await p.clicar('.btn-recusar-surpresa');
  assert.deepEqual(await p.salvo('recusados'), [id]);
  const vistos = new Set();
  for (let i = 0; i < 30; i++) {
    if (i) await p.clicar('#btn-outra-surpresa');
    await conferirCostas(p);
    await p.clicar(costas);
    const novo = await conferirFrente(p);
    assert.notEqual(novo, id);
    vistos.add(novo);
    if (i === 14) assert.equal(vistos.size, 15);
  }
});

for (const virada of [false, true]) {
  tela('recusa no Match fecha a surpresa ' + (virada ? 'virada' : 'de costas'), async p => {
    // Deixar um único candidato identifica a surpresa até quando está oculta.
    await p.clicar(livre);
    await p.aba('match');
    await p.clicar(...Array(15).fill('#btn-recusar'));
    const [ultimo] = await p.ids('#match-area');
    assert.ok(ultimo);
    await p.aba('descobrir');
    await p.clicar('#btn-surpresa');
    await conferirCostas(p);
    if (virada) {
      await p.clicar(costas);
      assert.equal(await conferirFrente(p), ultimo);
    }
    await p.aba('match');
    await p.clicar('#btn-recusar');
    await p.aba('descobrir');
    assert.ok(await p.avaliar(() => document.querySelector('#surpresa').hidden &&
      !document.querySelector('#surpresa-palco').hasChildNodes()));
  });
}

for (const virada of [false, true]) {
  const lado = virada ? 'virada' : 'de costas';
  tela('Livre / 10 fecha a surpresa ' + lado + ' acima do limite', async p => {
    await p.deixarCandidatos('dark');
    await p.clicar('#btn-surpresa');
    await conferirCostas(p);
    if (virada) {
      await p.clicar(costas);
      assert.equal(await conferirFrente(p), 'dark');
    }
    await p.clicar(livre);
    assert.ok(await p.avaliar(() => document.querySelector('#surpresa').hidden &&
      !document.querySelector('#surpresa-palco').hasChildNodes()));
  });

  tela('Livre / 10 mantém a surpresa permitida ' + lado, async p => {
    await p.deixarCandidatos('interestelar');
    await p.clicar('#btn-surpresa');
    await conferirCostas(p);
    if (virada) await p.clicar(costas);
    await p.clicar(livre);
    if (!virada) await p.clicar(costas);
    assert.deepEqual(await p.ids('#surpresa'), ['interestelar']);
    assert.equal(await p.texto(titulo), 'Interestelar');
  });
}
