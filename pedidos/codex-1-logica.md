# Pedido ao Codex: lógica e testes do CineMatch v2

Projeto: HTML/CSS/JS puro, sem build, abre por file://. Cada js/*.js é uma IIFE que publica em `window.CM`. Mantenha estilo, comentários curtos em português e nomes em português. Leia DECISOES.md, js/*.js antes.

PODE criar/mudar SOMENTE: js/recommend.js, js/stats.js (novo), package.json (novo), tests/** (novo).
NÃO mexa em index.html, css, js/app.js, README, js/movies.js, js/storage.js, js/api.js. Não use git. Não instale nada. Não crie dependências. Se achar bug fora do seu escopo, relate no final.

## 1. js/recommend.js (API pública em window.CM.recommend)
Mantenha compatível com o js/app.js atual (`recomendar(prefs, {excluir, quantidade})` → array com `filme` e `motivo`). `prefs = { humor:'', generos:[], tempo:0|60|120, idadeMax }`.

- `compatibilidade(filme, prefs)` → inteiro 0..100, ou `null` se não há humor NEM gênero informado.
  Pesos: gênero 45, humor 30, tempo 15, nota 10. Critério não informado (sem gêneros / sem humor / tempo 0) sai da conta e reescala: 100 * soma(peso*fração) / soma(pesos usados). Nota sempre conta.
  Frações: gênero = emComum / min(prefs.generos.length, filme.generos.length); humor = 1 ou 0; tempo = 1 se duracao<=tempo, senão max(0, 1-(duracao-tempo)/tempo); nota = (nota-6)/3 limitado a 0..1.
- `recomendar(prefs, { excluir, recusados, quantidade=3, sorteio=Math.random })` → [{ filme, compatibilidade, motivo }].
  `excluir` e `recusados` aceitam Set ou array. Filtra idade, excluir e recusados. Escolhe pelos maiores (compatibilidade ?? pontuação só da nota) + sorteio()*6, e devolve os escolhidos em ordem DECRESCENTE de compatibilidade (empate: maior nota). Não altera os argumentos. Substitua a pontuação antiga; não deixe código morto (`pontuar` pode sair, nada fora do arquivo usa).
- `proximaRodada(prefs, { vistos, recusados, quantidade=3, sorteio })` → { itens, reiniciou }.
  Primeiro títulos não vistos. Se faltarem, completa com já vistos (nunca recusados, sem duplicar na rodada) e reiniciou=true somente se de fato completou com vistos. Itens finais também em ordem decrescente de compatibilidade. Não altera `vistos`.
- `surpreender(prefs, { recusados, favoritos, vistos, sorteio })` → { filme, compatibilidade, motivo, reiniciou } ou null.
  Elegíveis: idade ok, não recusado, não favorito. Tira os vistos; se zerar, volta a usar vistos e reiniciou=true. Entre os restantes, prefere os que cabem no tempo e, desses, nota>=7.5; cada preferência só vale se sobrar alguém. Sorteio uniforme com `sorteio()`.
- Motivo: frase legível como hoje, coerente com a porcentagem. Quando o título passa do tempo, diga honestamente, ex.: "Porque combina com Drama, mas passa do seu tempo (dura 2h49min)." Quando não há motivo positivo, frase natural em português, sem mentir. Para tempo 0, pode dizer quanto dura. Nada de "undefined" nem gramática quebrada em nenhuma combinação.
- `rotuloTempo` e `montarMotivo` continuam exportados se fizer sentido.

## 2. js/stats.js → window.CM.stats
`resumir(filmes, avaliacoes)` puro, sem DOM:
{ total, filmes, series, minutos, minutosFilmes, minutosSeries, notaMedia, generos }
- filmes/series: quantidades por `tipo` ('filme' / 'série'); minutosSeries = um episódio de cada série; minutos = soma.
- notaMedia: média só das avaliações dos títulos recebidos, número com 1 casa, ou null.
- generos: [{ genero, quantidade, minutos, percentual }] com TODOS os gêneros, ordem: quantidade desc, minutos desc, nome pt-BR. percentual = inteiro, % dos títulos recebidos que têm o gênero.
- Lista vazia: zeros, null e [].

## 3. Testes
package.json: private, sem dependências, engines node >=22, script `test` = `node --test` apontando para os testes (tem de funcionar no Windows/PowerShell).
tests/ com um auxiliar que carrega os scripts reais por node:vm com window falso (cuidado: objetos de outro realm falham em deepStrictEqual de protótipo; normalize). Use sorteio fixo/semeado, nada instável.
Cubra: todas as regras acima com valores calculados à mão; propriedades sobre os 64 títulos em todas as combinações de humor/idade/tempo e vários gêneros (0..100 inteiro, idade respeitada, motivo bem formado, ordem decrescente); recusados nunca voltam em recomendar, proximaRodada (muitas rodadas até esgotar e reiniciar) nem surpreender; tudo recusado → vazio/null; storage (gravar, ler, corrompido, localStorage bloqueado → memória); movies (64 títulos, ids únicos, campos válidos, formatarDuracao); api com fetch falso (sem chave não chama rede, 401 com mensagem clara, cache do pôster).
Teste o comportamento pedido, não copie a implementação para o teste.

Rode `npm test` antes de terminar. No fim, liste arquivos mudados, resultado dos testes e qualquer desvio do pedido.
