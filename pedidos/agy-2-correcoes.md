# REGRA DE EXECUÇÃO (leia primeiro)
Esta sessão NÃO tem terminal. Qualquer comando (Bash, PowerShell, node, git, grep...) é negado e ENCERRA a sessão com o trabalho perdido. Use SOMENTE as ferramentas nativas de ler e editar arquivos. Não existe AGENTS.md; não procure. Não rode testes: o revisor faz isso.

# Correções da revisão (CineMatch v2)
PODE mudar SOMENTE js/app.js e css/style.css. Leia js/app.js inteiro antes. Mudanças pequenas e localizadas, no estilo do arquivo; não refatore o resto.

1. **js/app.js, recusarSugestao: a reposição falha quando tudo já foi visto.** `proximaRodada` com quantidade 1 pode devolver um título que está na tela, e o código então não repõe nada, embora haja outros disponíveis. Passe os ids da tela junto dos recusados nessa chamada (`recusados: [...estado.recusados, ...idsNaTela]`), para que nunca voltem e outro título seja escolhido. `vistos` continua sendo os vistos da sessão. Com isso o `find` deixa de ser necessário: use `rodada.itens[0] || null`.

2. **js/app.js: surpresa recusada em outro lugar ainda aparece.** Se `estado.surpresaAtual` é recusada no Match ou nas sugestões (de costas OU já virada), ela tem de sair. Faça isso dentro de `recusarTitulo` (a função central): se o id é o da surpresa atual, feche a seção (surpresaAberta=false, surpresaAtual=null, surpresaVirada=false), esvazie `#surpresa-palco` e chame `renderSurpresa()` para escondê-la. Não role a página nem mude o foco nesse caso. `recusarSurpresa` continua mostrando outra surpresa de costas, com foco nela. O Desfazer não precisa trazer a surpresa de volta. Da mesma forma, se a surpresa AINDA DE COSTAS vira favorita em outro lugar, feche a seção (a surpresa nunca é um favorito já salvo); se já estava virada, ela fica.

3. **js/app.js: o Match ignora a faixa etária escolhida.** No evento `change` do formulário, a fila só é refeita se a aba aberta é o Match, mas o formulário fica em Descobrir, então nunca é refeita: com "Livre / 10" o Match segue mostrando títulos 18+. Refaça a fila (`montarFila()`) sempre que `idadeMax` mudar, inclusive em "Limpar escolhas". Tire a condição da aba.

4. **js/app.js, esquecerRecusados:** quando o botão clicado some da tela, o foco cai no body. Se foi clicado no aviso vazio de `#resultado`, leve o foco ao primeiro `.cartao__abrir` novo; se não houver, a `#btn-surpresa`. No link do Match não mude nada.

5. **css/style.css:** `.cartao--sugestao` anula a sombra do hover de `.cartao:hover`. Faça a sombra do hover valer também nas sugestões.

Critério de pronto: os 5 itens feitos. Pare aí e liste o que mudou.
