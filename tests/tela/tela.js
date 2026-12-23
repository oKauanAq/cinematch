'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { setTimeout: aguardar } = require('node:timers/promises');
const { abrir, executavel } = require('./navegador');
const url = pathToFileURL(resolve(__dirname, '../../index.html')).href;

let navegador;
function medir(etapa, inicio) {
  if (process.env.CINEMATCH_TEMPOS) console.log(etapa, Math.round(performance.now() - inicio), 'ms');
}
before(async () => {
  const inicio = performance.now();
  if (executavel) navegador = await abrir();
  medir('abrir', inicio);
});
after(async () => { await navegador?.fechar(); });

function pagina(cdp, erros, tempos) {
  async function avaliar(fn, ...args) {
    const expression = '(' + fn + ')(...' + JSON.stringify(args) + ')';
    const { result, exceptionDetails } = await cdp('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true
    });
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }

  async function esperar(fn, ...args) {
    const fim = Date.now() + 4000;
    do {
      if (erros.length) throw Error(erros.join('\n'));
      try {
        if (await avaliar(fn, ...args)) return;
      } catch (e) {
        if (!/Cannot find context|Execution context was destroyed/.test(e.message)) throw e;
      }
      await aguardar(25);
    } while (Date.now() < fim);
    assert.fail('Condição não atendida — ' + fn + ' ' + JSON.stringify(args));
  }

  async function carregar(recarregar = false) {
    const anterior = await avaliar(() => performance.timeOrigin);
    if (recarregar) await cdp('Page.reload');
    else {
      const { errorText } = await cdp('Page.navigate', { url });
      assert.ifError(errorText);
    }
    await esperar(origem => performance.timeOrigin !== origem &&
      document.readyState === 'complete' && !!document.querySelector('#humores input'), anterior);
  }

  const clicar = (...seletores) => {
    const inicio = performance.now();
    return avaliar(lista => {
      for (const seletor of lista) {
        const el = document.querySelector(seletor);
        if (!el?.checkVisibility() || el.disabled || el.closest('[inert]')) {
          throw Error('Controle indisponível — ' + seletor);
        }
        el.click();
      }
    }, seletores).finally(() => {
      tempos.cliques++;
      tempos.ms += performance.now() - inicio;
    });
  };

  async function aba(nome) {
    await clicar('[data-aba="' + nome + '"]');
    await esperar(id => location.hash === '#' + id && document.getElementById(id).checkVisibility() &&
      document.querySelectorAll('.tela:not([hidden])').length === 1 &&
      document.querySelector('[data-aba][aria-current=page]')?.dataset.aba === id, nome);
  }

  async function tecla(key) {
    const codigo = { Enter: 13, ' ': 32, ArrowLeft: 37, ArrowRight: 39, Escape: 27 }[key];
    for (const type of ['keyDown', 'keyUp']) {
      await cdp('Input.dispatchKeyEvent', {
        type, key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codigo,
        text: type === 'keyDown' && key === 'Enter' ? '\r' : ''
      });
    }
  }

  const movimento = valor => cdp('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: valor }]
  });
  const texto = seletor => avaliar(s => {
    const el = document.querySelector(s);
    if (!el?.checkVisibility()) throw Error('Texto invisível — ' + s);
    return el.innerText.trim();
  }, seletor);
  const ids = raiz => avaliar(s => [...document.querySelectorAll(s + ' [data-id]')].map(e => e.dataset.id), raiz);
  const salvo = chave => avaliar(k => JSON.parse(localStorage.getItem('cinematch:' + k)), chave);
  async function deixarCandidatos(...ids) {
    await avaliar(ids => {
      const recusados = CM.movies.lista.map(f => f.id).filter(id => !ids.includes(id));
      CM.storage.salvar('recusados', recusados);
    }, ids);
    await carregar(true);
  }
  return { cdp, avaliar, esperar, clicar, aba, tecla, movimento, texto, ids, salvo, carregar, deixarCandidatos };
}

function tela(nome, executar) {
  const skip = executavel ? false : 'Chrome/Edge não encontrado. Defina CINEMATCH_NAVEGADOR com o caminho do executável.';
  test(nome, { skip }, async () => {
    const inicio = performance.now();
    const tempos = { cliques: 0, ms: 0 };
    await navegador.comPagina(async (cdp, erros) => {
      const p = pagina(cdp, erros, tempos);
      await Promise.all([
        cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] }),
        p.movimento('reduce')
      ]);
      medir('contexto+aba+CDP', inicio);
      const carga = performance.now();
      await p.carregar();
      medir('carregar', carga);
      await executar(p);
      if (process.env.CINEMATCH_TEMPOS) console.log(nome, tempos.cliques, 'lotes de cliques', Math.round(tempos.ms), 'ms');
    });
  });
}

const livre = '#idade [value="10"] + span';
const humor = '#humores [value="animado"] + span';
const genero = '#generos [value="Animação"] + span';
const recomendar = '#form-prefs [type=submit]';
const desfazer = '#toasts .toast:last-child .toast__btn';
module.exports = { tela, livre, humor, genero, recomendar, desfazer };
