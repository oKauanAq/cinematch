# Pedido ao Codex: testes dos 4 defeitos da segunda revisão

PODE mudar SOMENTE tests/tela/*.test.js e tests/tela/tela.js. Não use git, não instale nada, não mude o site. Leia pedidos/agy-3-segunda-revisao.md e js/app.js antes.

Acrescente testes de tela, pela interface, no estilo dos atuais:
1. Estrelas: num favorito sem nota, clicar 4 e clicar 4 de novo limpa (avaliações salvas vazias, botões e média voltam a "—"); clicar 4, depois 2, depois 4 salva 4.
2. Idade: surpresa de costas e surpresa virada com título acima do novo limite somem ao marcar "Livre / 10"; surpresa permitida fica. Sugestões acima do limite somem na hora e nenhuma permitida é tirada; se todas saem, #resultado fica escondido, sem a mensagem "todos foram recusados". Desfazer um "Não quero ver" depois de baixar a idade não traz de volta título acima do limite. "Limpar escolhas" também aplica a idade (volta a 18). Garanta por construção (recusas salvas, preferências) que o cenário tem título acima do limite; nada que dependa da sorte.
3. Rodada: recomendar, trocar humor e gênero SEM recomendar de novo e clicar "Não quero ver": a porcentagem e o motivo do título novo são os calculados com as preferências da rodada original (compare com `CM.recommend.compatibilidade` nas preferências originais) e as três seguem em ordem decrescente.
4. Desfazer: título que é favorito E recusado; tirar dos favoritos e Desfazer deixa os dois como antes.

O teste "após ver os 16, repõe sem repetir nem mesmo o melhor título ainda na tela" muda o formulário no meio da rodada para tornar Interestelar o melhor. Se com a correção 3 isso deixou de exercitar o caso, monte-o de outro jeito, mantendo a intenção: com tudo já visto, o melhor candidato está na tela e mesmo assim entra outro título. Não enfraqueça verificações.

No seu ambiente o Chrome pode não abrir; o revisor roda. Diga com clareza o que rodou de verdade.
