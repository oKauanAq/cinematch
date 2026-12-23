# Decisões da versão 2 (23/12/2026)

Decididas pelo Claude Code, com autorização do Kauãn para não consultar. Divisão: Claude desenha, revisa e roda os testes; Codex escreve lógica e testes; Antigravity escreve a tela.

## Compatibilidade em %
1. **Conta:** gênero 45, humor 30, tempo 15, nota 10 (soma 100). Critério que a pessoa não informou sai da conta e os outros são reescalados.
2. **Gênero:** acertos ÷ o menor entre "gêneros marcados" e "gêneros do título". Assim, marcar muitos gêneros não derruba a nota de ninguém.
3. **Tempo:** cabe = tudo; se passa, perde aos poucos (o dobro do tempo = zero).
4. **Sem humor e sem gênero não há porcentagem.** Mostrar um número sem saber o gosto da pessoa seria enganoso.
5. **Ordem na tela = ordem da %.** O sorteio só ajuda a variar quais títulos entram.

## Recusados
6. **O motor garante a regra**, não só a tela: `recusados` é sempre excluído, inclusive quando a lista recomeça. Se só sobrarem recusados, vêm menos títulos (ou nenhum, com aviso).
7. **Botão "Não quero ver" em cada sugestão**, além do Match; entra outro título no lugar, com Desfazer.
8. **Vale a última escolha:** favoritar um título recusado tira-o dos recusados. "Esquecer títulos recusados" continua existindo.
9. Busca e histórico continuam mostrando recusados: são consulta, não sugestão.

## Me surpreenda
10. Fica em Descobrir e **não exige preencher o formulário**; respeita a faixa etária e, se possível, o tempo.
11. O cartão aparece de costas e **a pessoa o vira** (clique, Enter ou Espaço). O título não é lido por leitor de tela antes disso e só entra no histórico depois de virado.
12. Não sorteia recusados nem favoritos, e não repete até acabar o estoque.

## Gráfico dos favoritos
13. **Barras, não pizza:** um título tem vários gêneros, então as fatias somariam mais de 100%. Mostra todos os gêneros, com quantidade e tempo.
14. **Tempo total** = filmes inteiros + um episódio de cada série (a base não tem o número de episódios), e a tela diz isso.
15. A nota média passa a contar só os favoritos atuais (antes contava também títulos já removidos).

## Testes e processo
16. **Sem dependências:** `node --test`, já incluso no Node. O site continua sem build. Testes de tela usam o Edge/Chrome instalado, pelo protocolo de depuração.
17. Lógica nova de estatística em `js/stats.js`, sem DOM, para poder ser testada.
18. Trabalho em sequência (lógica → tela → testes de tela), com commits locais no `v2` entre as etapas, porque a ponte do Antigravity exige git limpo. Sem push.
19. Os pedidos aos agentes ficam em `pedidos/`, já que o README promete o registro dos prompts; `relatorios/` fica fora do git.

## Decididas na revisão
20. **"Não quero ver" num favorito não o apaga dos favoritos:** só impede novas sugestões. Apagar algo que a pessoa salvou seria surpresa ruim.
21. **A surpresa também é sugestão:** se o título dela for recusado em outra tela, o cartão some, mesmo ainda de costas.
22. **O Match passou a respeitar a faixa etária na hora.** Era um defeito antigo: com "Livre / 10", ele mostrava 64 títulos em vez de 16 até recarregar a página.
23. A primeira ida ao Antigravity parou sem mudar nada, porque ele tentou usar o terminal, bloqueado pela ponte. As permissões não foram afrouxadas; o pedido passou a proibir comandos e a segunda ida funcionou.
24. **Um navegador só para todos os testes de tela**, com contexto separado por teste. Com três ao mesmo tempo, uma rodada falhou na abertura do Chrome. Só a abertura pode ser repetida (uma vez); teste que falha nunca é repetido.
25. **Demora para fechar o navegador vira aviso, não falha.** Neste Windows o Chrome às vezes leva mais de 20 s para sair, mesmo encerrado à força; isso não diz nada sobre o site.

## Segunda revisão (Codex, `gpt-6.3-astra`)
Quatro achados, todos reproduzidos no navegador antes de corrigir e cobertos por teste depois.
26. **Baixar a faixa etária vale na hora para o que já está na tela:** sugestões e surpresa acima do limite somem.
27. **"Não quero ver" usa o gosto da rodada**, não o que foi mexido depois no formulário; assim as três porcentagens são comparáveis. Só a idade é sempre a atual.
28. Desfazer a remoção de um favorito devolve o estado exato, inclusive a recusa que já existia.
29. Clicar de novo na mesma estrela volta a limpar a nota (defeito criado na v2).
