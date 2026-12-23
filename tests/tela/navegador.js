'use strict';
const { spawn } = require('node:child_process');
const { channel } = require('node:diagnostics_channel');
const { existsSync } = require('node:fs');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir, homedir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { setTimeout: aguardar } = require('node:timers/promises');

const env = process.env;
const executavel = [
  env.CINEMATCH_NAVEGADOR,
  ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
    .flatMap(dir => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
      .map(nome => join(dir, nome))),
  ...['/Applications', join(homedir(), 'Applications')].flatMap(dir =>
    ['Google Chrome', 'Microsoft Edge'].map(nome => join(dir, nome + '.app/Contents/MacOS', nome))),
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/google/chrome/chrome',
  '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable', '/opt/microsoft/msedge/msedge',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'
].find(caminho => caminho && existsSync(caminho));

async function conectar(perfil, processo, fim) {
  while (Date.now() < fim) {
    if (processo.exitCode !== null || processo.signalCode) throw Error('Navegador encerrou antes do CDP');
    const arquivo = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(e => {
      if (e.code !== 'ENOENT') throw e;
      return '';
    });
    const [porta, caminho] = arquivo.split(/\r?\n/);
    if (/^\d+$/.test(porta) && caminho?.startsWith('/devtools/browser/')) {
      // O WebSocket do Node não expõe unref(). Desvincule só o TCP do CDP.
      const conexoes = channel('undici:client:connected');
      function desvincular({ socket }) {
        if (socket.remoteAddress === '127.0.0.1' && socket.remotePort === Number(porta)) socket.unref();
      }
      let socket;
      conexoes.subscribe(desvincular);
      try {
        socket = new WebSocket('ws://127.0.0.1:' + porta + caminho);
        await once(socket, 'open', { signal: AbortSignal.timeout(Math.max(1, fim - Date.now())) });
      } catch (erro) {
        socket?.close();
        throw Error('Falha na conexão WebSocket do CDP: ' + erro.message, { cause: erro });
      } finally {
        conexoes.unsubscribe(desvincular);
      }
      return socket;
    }
    await aguardar(40); // sondagem do arquivo até o prazo
  }
  throw Error('DevToolsActivePort não apareceu no prazo');
}

function protocolo(socket, fim) {
  let sequencia = 0;
  const pendentes = new Map();
  const sessoes = new Map();
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error, sessionId } = JSON.parse(data);
    if (id) return pendentes.get(id)?.(error, result);
    const erros = sessoes.get(sessionId);
    if (!erros) return;
    if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails;
      erros.push(d.exception?.description || d.text);
    }
    if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
      erros.push('console.' + params.type + ' ' + params.args.map(a => a.value ?? a.description).join(' '));
    }
    if (method === 'Log.entryAdded' && params.entry.level === 'error') erros.push(params.entry.text);
  };
  socket.onclose = () => {
    for (const concluir of pendentes.values()) concluir({ message: 'Conexão CDP encerrada' });
  };

  function enviar(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) return reject(Error('Conexão CDP encerrada'));
      const id = ++sequencia;
      function concluir(erro, valor) {
        clearTimeout(prazo);
        pendentes.delete(id);
        if (erro) reject(Error(method + ': ' + erro.message));
        else resolve(valor);
      }
      const prazo = setTimeout(() => concluir({ message: 'prazo excedido' }), Math.min(12000, fim - Date.now()));
      pendentes.set(id, concluir);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  async function comPagina(executar) {
    const { browserContextId } = await enviar('Target.createBrowserContext', { disposeOnDetach: true });
    let sessionId, falha;
    const erros = [];
    try {
      const { targetId } = await enviar('Target.createTarget', { browserContextId, url: 'about:blank' });
      ({ sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true }));
      sessoes.set(sessionId, erros);
      const cdp = (metodo, params) => enviar(metodo, params, sessionId);
      await Promise.all(['Runtime', 'Log', 'Network', 'Page'].map(d => cdp(d + '.enable')));
      await executar(cdp, erros);
    } catch (erro) {
      falha = erro;
    } finally {
      try {
        await enviar('Target.disposeBrowserContext', { browserContextId });
      } catch (erro) {
        falha ??= erro;
      } finally {
        sessoes.delete(sessionId);
      }
    }
    if (falha) {
      if (erros.length) falha.message += '\nErros do navegador:\n' + erros.join('\n');
      throw falha;
    }
    if (erros.length) throw Error('Erros do navegador:\n' + erros.join('\n'));
  }

  async function verificar() {
    await comPagina(async cdp => {
      const { result } = await cdp('Runtime.evaluate', { expression: '1+1' });
      if (result.value !== 2) throw Error('Resposta inválida para 1+1');
    });
    fim = Infinity; // Após a sondagem, vale o limite individual de cada comando.
  }
  return { comPagina, verificar };
}

async function tentativa() {
  const perfil = await mkdtemp(join(tmpdir(), 'cinematch-'));
  const fim = Date.now() + 6000;
  let processo, socket, saida, diagnostico = '';
  function avisar(mensagem) {
    console.error(`Aviso de limpeza (PID ${processo?.pid ?? 'indisponível'}, perfil ${perfil}): ${mensagem}`);
  }
  function esperarSaida(ms) {
    return Promise.race([saida, aguardar(ms, false, { ref: false })]);
  }
  async function fechar() {
    try {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
      }
    } catch (erro) {
      avisar('Falha em Browser.close: ' + erro.message);
    }
    if (saida && !await esperarSaida(8000)) {
      try {
        processo.kill('SIGKILL');
      } catch (erro) {
        avisar('Falha ao enviar SIGKILL: ' + erro.message);
      }
      if (!await esperarSaida(20000)) avisar('Navegador não encerrou em 20 s após SIGKILL');
    }
    processo?.unref();
    processo?.stderr?.unref();
    processo?.stderr?.destroy();
    try {
      socket?.close();
    } catch (erro) {
      avisar('Falha ao fechar o WebSocket: ' + erro.message);
    }
    try {
      await rm(perfil, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    } catch (erro) {
      avisar('Falha ao apagar o perfil temporário: ' + erro.message);
    }
  }
  try {
    processo = spawn(executavel, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      // No Windows restrito, até a GPU por software pode falhar ao iniciar em outro processo.
      ...(process.platform === 'win32' ? ['--in-process-gpu'] : []),
      // Opção explícita apenas para rodar a página local em ambiente já isolado.
      ...(env.CINEMATCH_SEM_SANDBOX === '1' ? ['--no-sandbox'] : []),
      '--disable-background-networking', '--disable-sync', '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-default-apps', '--disable-component-update',
      '--user-data-dir=' + perfil, '--remote-debugging-port=0', 'about:blank'
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    processo.stderr.on('data', dados => { diagnostico = (diagnostico + dados).slice(-1200); });
    saida = new Promise(resolve => {
      processo.once('exit', () => resolve(true));
      processo.on('error', erro => {
        if (!processo.pid) resolve(true); // Falha de spawn, sem filho para esperar.
        else avisar(erro.message);
      });
    });
    await once(processo, 'spawn');
    socket = await conectar(perfil, processo, fim);
    const { verificar, comPagina } = protocolo(socket, fim);
    await verificar();
    return { comPagina, fechar };
  } catch (erro) {
    try {
      await fechar();
    } catch (limpeza) {
      diagnostico += '\nFalha ao encerrar: ' + limpeza.message;
    }
    throw Error(executavel + ' — ' + erro.message + '\n' + diagnostico, { cause: erro });
  }
}

async function abrir() {
  const falhas = [];
  for (let i = 1; i <= 2; i++) {
    try {
      return await tentativa();
    } catch (erro) {
      falhas.push('Tentativa ' + i + ': ' + erro.message);
    }
  }
  throw Error('Navegador não respondeu à sondagem CDP (6 s por abertura).\n' + falhas.join('\n'));
}

module.exports = { executavel, abrir };
