'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { setTimeout: aguardar } = require('node:timers/promises');
const { abrir, executavel } = require('./navegador');
const url = pathToFileURL(resolve(__dirname, '../../index.html')).href;

let navegador, falhaDeInicializacao;
before(async () => { if (executavel) navegador = await abrir(); });
after(async () => { await navegador?.fechar(); });

function pagina(cdp) {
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
      if (navegador.erros.length) throw Error(navegador.erros.join('\n'));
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

  const clicar = (...seletores) => avaliar(lista => {
    for (const seletor of lista) {
      const el = document.querySelector(seletor);
      if (!el?.checkVisibility() || el.disabled || el.closest('[inert]')) {
        throw Error('Controle indisponível — ' + seletor);
      }
      el.click();
    }
  }, seletores);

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
  return { cdp, avaliar, esperar, clicar, aba, tecla, movimento, texto, ids, salvo, carregar };
}

function tela(nome, executar) {
  const skip = executavel ? false : 'Chrome/Edge não encontrado. Defina CINEMATCH_NAVEGADOR com o caminho do executável.';
  test(nome, { skip }, async () => {
    if (falhaDeInicializacao) throw falhaDeInicializacao;
    const { enviar, erros } = navegador;
    const { browserContextId } = await enviar('Target.createBrowserContext', { disposeOnDetach: true });
    try {
      const { targetId } = await enviar('Target.createTarget', { browserContextId, url: 'about:blank' });
      const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
      const p = pagina((metodo, params) => enviar(metodo, params, sessionId));
      try {
        await Promise.all(['Runtime', 'Log', 'Network', 'Page'].map(d => p.cdp(d + '.enable')));
      } catch (erro) {
        falhaDeInicializacao = erro;
        throw erro;
      }
      await p.cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
      await p.movimento('reduce');
      await p.carregar();
      await executar(p);
    } finally {
      await enviar('Target.disposeBrowserContext', { browserContextId });
      assert.deepEqual(erros.splice(0), [], 'Erros do navegador');
    }
  });
}

const livre = '#idade [value="10"] + span';
const humor = '#humores [value="animado"] + span';
const genero = '#generos [value="Animação"] + span';
const recomendar = '#form-prefs [type=submit]';
const desfazer = '#toasts .toast:last-child .toast__btn';
module.exports = { tela, livre, humor, genero, recomendar, desfazer };
