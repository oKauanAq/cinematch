# REGRA DE EXECUÇÃO (leia primeiro)
Esta sessão NÃO tem terminal. Qualquer comando (Bash, PowerShell, node, git, grep...) é negado e ENCERRA a sessão com o trabalho perdido. Use SOMENTE as ferramentas nativas de ler e editar arquivos. Não existe AGENTS.md; não procure. Não rode testes: o revisor faz isso.

# Correções da segunda revisão (CineMatch v2)
PODE mudar SOMENTE js/app.js. Leia-o inteiro antes. Mudanças pequenas e localizadas, no estilo do arquivo; não refatore o resto. Os 4 defeitos foram reproduzidos no navegador.

1. **Estrelas.** `avaliar` atualiza os botões no lugar, mas o `onclick` criado em `estrelasEl` guarda a nota antiga. Clicar 4 estrelas duas vezes salva 4 em vez de limpar. Leia `estado.avaliacoes[id]` na hora do clique.

2. **Idade e o que já está na tela.** Baixar a faixa etária só refaz a fila do Match: uma surpresa de costas sorteada em 18+ ainda pode ser virada em "Livre / 10", e as sugestões acima do limite continuam na tela. Crie UMA função central chamada sempre que `idadeMax` mudar (change do formulário, Limpar escolhas, envio, surpresa), no lugar das chamadas soltas de `montarFila()`. Ela: refaz a fila; fecha a surpresa (de costas ou virada) se o título passa do novo limite; tira de `estado.atuais` os títulos acima do limite e redesenha sem animar. Se não sobrar nenhuma sugestão por causa disso, esconda `#resultado` (`resultadoAberto = false`), pois a mensagem "todos foram recusados" seria falsa. Não mude foco nem rolagem. O Desfazer de "Não quero ver" não pode trazer de volta títulos acima do limite atual: filtre `anteriores` pela idade.

3. **Troca de sugestão com preferências misturadas.** O formulário muda `estado.prefs` na hora, então "Não quero ver" calcula o título novo com o gosto novo enquanto os outros dois mostram a porcentagem do gosto antigo, e a ordem compara números incomparáveis. Guarde no estado uma cópia das preferências usadas na rodada (`prefsRodada`, cópia também da lista de gêneros), gravada em `gerarRecomendacoes`, e use-a na reposição de `recusarSugestao`, sempre com `idadeMax` igual ao ATUAL (`estado.prefs.idadeMax`). "Outras 3" e "Recomendar" continuam usando as preferências atuais e gravam nova cópia.

4. **Desfazer ao remover favorito.** Um título pode ser favorito e recusado ao mesmo tempo (decisão 20). Em `alternarFavorito`, remover dos favoritos e clicar em Desfazer chama `tirarRecusa` e apaga a recusa que já existia. O Desfazer tem de voltar exatamente ao estado anterior: capture antes se era recusado e, ao desfazer a remoção, mantenha a recusa.

Critério de pronto: os 4 itens feitos. Pare aí e liste o que mudou.
