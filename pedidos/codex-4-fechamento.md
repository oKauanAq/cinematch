# Pedido ao Codex: fechamento do navegador nos testes de tela

PODE mudar SOMENTE tests/tela/navegador.js (e tests/tela/tela.js se for indispensável). Não use git, não instale nada, não mude o site nem os casos de teste.

A abertura ficou estável: em 5 rodadas no computador do revisor (sandbox padrão), 36/36 casos passaram em todas. Mas todas terminaram com erro, porque o `after` lançou "Navegador não encerrou" em `fechar()` (1,5 s após Browser.close + 3 s após SIGKILL).

Medido nesse computador, tempo até o evento `exit`: Chrome com Browser.close 4,6 s e 2,0 s; Chrome com SIGKILL 1,8 s e 4,4 s; Edge com Browser.close 2,0 s e 2,8 s; Edge com SIGKILL 0,3 s e mais de 15 s. Logo depois nenhum processo nem pasta sobrou: é só o Windows demorando.

Faça:
1. Fechamento: Browser.close e espera de até 8 s; se não sair, SIGKILL e espera de até 20 s. Segue assim que o processo sair, sem pausa fixa.
2. Se ainda assim não sair, NÃO reprove a suíte: escreva um aviso claro em stderr com o PID e a pasta do perfil. Limpeza não é comportamento do site. O mesmo para falha ao apagar a pasta temporária.
3. Garanta que o processo do Node termine mesmo nesse caso (`unref` no filho e nos canais; nada pendurado).
4. Falhas de teste, erros de console e falha de ABERTURA continuam reprovando como hoje.

Rode `npm test` 2 vezes e relate os resultados reais.
