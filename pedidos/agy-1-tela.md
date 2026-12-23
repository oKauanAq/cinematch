# REGRA DE EXECUÇÃO (leia primeiro)
Esta sessão NÃO tem terminal. Qualquer comando (Bash, PowerShell, node, npm, python, git, grep, findstr, servidor, navegador) é negado automaticamente e ENCERRA a sessão com o trabalho perdido. A tentativa anterior terminou assim, sem mudar nada.
- Use SOMENTE as ferramentas nativas de ler, procurar e editar arquivos.
- Não existe AGENTS.md neste projeto; não procure. Não rode testes, não verifique sintaxe por comando e não abra o site: o revisor faz isso depois.
- Grave cedo, nesta ordem: (1) index.html, (2) js/app.js, em edições por bloco, (3) css/style.css. Não deixe tudo para o fim.
- Para conferir, releia os arquivos com a ferramenta de leitura.
- Só termine com os TRÊS arquivos alterados e os 4 blocos completos.

# Pedido ao Antigravity: tela do CineMatch v2

HTML/CSS/JS puro, sem build, abre por file://. Leia inteiros: DECISOES.md, index.html, css/style.css, js/app.js, js/recommend.js, js/stats.js. A lógica já está pronta: USE-a, não a reescreva.

PODE mudar SOMENTE: index.html, css/style.css, js/app.js.
NÃO mexa em js/recommend.js, js/stats.js, js/movies.js, js/storage.js, js/api.js, package.json, tests/, README. Não instale nada, não use git, não use imagens externas, fontes externas ou bibliotecas.
Mantenha o estilo do código (helper `h()`, nunca innerHTML, comentários curtos em português) e TODOS os ids e recursos atuais.

API disponível:
- `CM.recommend.proximaRodada(prefs, { vistos, recusados, quantidade })` → `{ itens:[{ filme, compatibilidade, motivo }], reiniciou }`
- `CM.recommend.recomendar(prefs, { excluir, recusados, quantidade })` → itens
- `CM.recommend.surpreender(prefs, { recusados, favoritos, vistos })` → `{ filme, compatibilidade, motivo, reiniciou }` ou `null`
- `CM.stats.resumir(filmes, avaliacoes)` → `{ total, filmes, series, minutos, minutosFilmes, minutosSeries, notaMedia, generos:[{ genero, quantidade, minutos, percentual }] }`
`compatibilidade` é inteiro 0..100 ou `null` (nesse caso NÃO mostrar porcentagem).

Inclua `<script src="js/stats.js"></script>` depois de movies.js e antes de app.js.

## 1. Compatibilidade e recusa (Descobrir)
- Cada sugestão mostra um selo claro: "92% compatível" com medidor (barra fina ou anel) em dourado do tema; classe `compat`, texto num elemento `compat__valor`. O número é texto real; o medidor é decorativo (aria-hidden). O motivo continua logo abaixo, em `.cartao__motivo`.
- Cada sugestão ganha o botão "Não quero ver" (classe `btn-recusar-sugestao`, aria-label "Não quero ver: <título>"). Ao clicar: entra em `recusados` (sem duplicar, salvo no storage), sai da fila do Match e é trocado por outra sugestão não vista (`proximaRodada` com quantidade 1, passando em `vistos` também os outros dois que estão na tela; NUNCA pode duplicar um título já na tela: se só houver repetido, não repõe). O novo título entra nos vistos e no histórico. Reordene os 3 por compatibilidade decrescente. Toast com Desfazer, que tira dos recusados, devolve o título à fila do Match e volta as sugestões anteriores somente se a lista na tela ainda for a mesma que a troca produziu. Mantenha o foco do teclado num lugar útil (não pode cair no body).
- `gerarRecomendacoes` passa a usar `proximaRodada` (sem os vistos quando for pedido novo). Se `reiniciou`, limpe `vistosNaSessao` antes de adicionar os itens da rodada e avise com o toast atual.
- Título recusado em QUALQUER lugar (Match, surpresa) some também das sugestões na tela.
- Sem nenhum resultado: mostre a seção com mensagem amigável `.vazio` e botão "Esquecer títulos recusados" (mesma ação do Match).
- Favoritar em qualquer lugar um título recusado tira-o de `recusados`; o Desfazer dessa ação o devolve. Atualize a contagem do Match. Use uma única função central para recusar e outra para tirar da recusa, em vez de repetir código.
- Favoritar um título que está na fila do Match tira-o da fila.

## 2. Me surpreenda
- Botão `#btn-surpresa`, "🎁 Me surpreenda", em `.prefs__acoes`, type=button, funciona sem preencher o formulário.
- Seção `#surpresa` (hidden no início) entre o formulário e `#resultado`, com h2 "Sua surpresa". Clicar no botão sorteia, mostra o cartão DE COSTAS, rola até ele e foca o cartão.
- Costas: um `<button class="surpresa__costas" aria-label="Virar o cartão e revelar a surpresa">` do tamanho todo do cartão, com desenho de cinema em CSS (cortina ou ingresso dourado) e o texto "Toque para virar".
- Virar: giro 3D real (perspective, preserve-3d, backface-visibility) de ~0,7 s, adicionando a classe `surpresa__cartao--virado`. A face escondida fica `inert` e com aria-hidden. O conteúdo da frente só entra no DOM quando a pessoa vira, para não vazar o título. Depois de virar, o foco vai para o título da frente.
- Frente: pôster, título (abre detalhes), nota/duração/idade, gêneros, selo de compatibilidade (se não for null), motivo, sinopse, botão favoritar, "Não quero ver" e "Outra surpresa" (`#btn-outra-surpresa`: novo cartão de costas).
- Recusar a surpresa: recusa e mostra outra de costas. Desfazer só tira da recusa.
- Entra no histórico só ao virar. Vistos da surpresa num Set próprio do estado; se `reiniciou`, limpe antes. Se `null`: mensagem amigável com `.vazio`.
- Ao favoritar, o cartão continua virado, SEM repetir a animação e sem perder o foco.
- O cartão tem de caber em 360 px sem rolagem horizontal nem texto cortado (altura segue o conteúdo; use as duas faces na mesma célula de grid, não altura fixa).
- prefers-reduced-motion: troca direta, sem giro.

## 3. Gráfico dos favoritos
Troque a conta dentro de `renderEstatisticas` por `CM.stats.resumir(favs, estado.avaliacoes)`.
- Destaque para o TEMPO TOTAL (número maior, id `tempo-total`), com a explicação: "X filmes (Yh) + 1 episódio de cada uma das Z séries (Wmin)", omitindo a parte que for zero e com singular/plural certos.
- Demais números: favoritos, gênero mais salvo, sua nota média ("—" se null).
- Gráfico `<figure>` com `<figcaption>` "Favoritos por gênero" e nota "Um título pode contar em mais de um gênero". Barras horizontais com TODOS os gêneros, uma cor só (dourado; proporção pelo maior), rótulo à direita "2 títulos · 5h01min". Sem depender de cor nem de passar o mouse. As barras crescem ao entrar na aba, não a cada clique numa estrela ou filtro. Sem estourar em 360 px.

## 4. Polimento, mantendo a identidade "sala de cinema"
Não troque paleta, fontes, textos do herói nem estrutura das abas. Melhore:
- Em telas >=1100 px o pôster fica solto num vazio: componha melhor o cartão (pôster ocupando a largura com proporção mais baixa, ou lado a lado) para os 3 cartões ficarem mais baixos e a informação aparecer antes. O botão de favorito fica bem ancorado ao pôster.
- Estrelas vazias quase não se veem: contraste de pelo menos 3:1 nos dois temas.
- Botões dos cartões alinhados na base; hierarquia: compatibilidade e motivo antes da sinopse.
- Detalhe de ingresso/filme (picote, borda) discreto e consistente nas sugestões e na surpresa.
- "✓" dos gêneros marcados com espaço antes do nome.
- Refinar foco, hover e estado pressionado. Animação só com transform/opacity.
- Os cartões de sugestão não devem refazer a animação de entrada quando a pessoa só favorita algo.
- Tema claro e escuro; larguras 360, 768 e 1280; alvos de toque >=44 px; contraste de texto >=4.5:1.

Critério de pronto: os 4 blocos completos, sem erro no console, nada antigo quebrado. Pare aí. No fim, liste os arquivos mudados e o que não conseguiu fazer.
