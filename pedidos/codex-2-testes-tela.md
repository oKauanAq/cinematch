# Pedido ao Codex: testes de tela do CineMatch v2

Leia DECISOES.md, pedidos/agy-1-tela.md, pedidos/agy-2-correcoes.md, index.html, js/*.js, css/style.css e tests/ antes.
PODE criar/mudar SOMENTE: tests/** e package.json. NÃO mude o código do site: se um teste revelar defeito real, deixe o teste falhando e relate. Não use git, não instale nada, sem dependências.

Crie tests/tela/ com testes que abrem o index.html real (file://) no Edge ou Chrome instalado, sem janela, pelo Chrome DevTools Protocol usando só o Node (child_process, fetch e WebSocket nativos).
- Procure o navegador nos caminhos comuns de Windows, macOS e Linux e na variável CINEMATCH_NAVEGADOR. Sem navegador: `skip` com motivo claro, nunca aprovado em silêncio.
- Perfil temporário próprio, `--remote-debugging-port=0`, lendo DevToolsActivePort. Encerre SOMENTE o processo que abriu e apague só a pasta temporária que criou, também em falha. Cuidado com o caminho "Kauãn Aquino" (acento e espaço): use pathToFileURL.
- Um navegador por arquivo de teste e contexto isolado por teste (Target.createBrowserContext), para um teste não ver o localStorage do outro. Espere condições com prazo, nunca pausas fixas. A suíte toda deve levar menos de 1 minuto. Limite a 3 navegadores ao mesmo tempo.
- Bloqueie rede externa e falhe em qualquer exceção ou erro de console.

Scripts: `npm test` (tudo), `npm run test:logica`, `npm run test:tela`.

Cubra pela interface:
1. Validação do formulário; 3 sugestões com % visível entre 0 e 100, em ordem decrescente, e motivo.
2. "Não quero ver": some, salva em `cinematch:recusados`, entra outro sem duplicar; não volta depois de muitas rodadas de "Outras 3" NEM depois de recarregar; Desfazer restaura; recusar no Match tira da tela de sugestões; tudo recusado mostra aviso e "Esquecer" funciona; favoritar recusado tira da recusa.
3. Surpresa: funciona sem formulário; antes de virar o título não está no DOM nem no histórico; vira por clique e por teclado (eventos reais de tecla do CDP); face escondida inert; foco no título; entra no histórico; favoritar mantém virado; outra surpresa volta de costas; recusar não deixa voltar; movimento reduzido funciona.
4. Favoritos: gráfico com todos os gêneros, números certos conforme calculado à mão, tempo total e texto com singular/plural; avaliação altera a média.
5. Regressão: abas, busca, decidir por mim, desfazer favorito, histórico, tema persistente, detalhes, setas no Match.
6. Sem rolagem horizontal em 360, 768 e 1280 px nos dois temas, em todas as abas, com surpresa virada e favoritos cheios.

7. Defeitos já corrigidos que não podem voltar: mudar a idade para "Livre / 10" limita o Match aos 16 títulos permitidos; surpresa ainda de costas ou já virada, se recusada no Match, some; com todos os títulos já vistos, "Não quero ver" ainda repõe com outro que não está na tela; depois de "Esquecer" no aviso vazio o foco não cai no body.

Cuidado prático: `Browser.close` pode não responder; não fique esperando a resposta dele. Só comece a clicar depois que o formulário foi montado (existe `#humores input`), nunca só depois de um tempo fixo.

Você talvez não consiga abrir o navegador no seu ambiente. Nesse caso, diga isso claramente; o revisor roda. No fim, liste arquivos, resultados reais e desvios.
