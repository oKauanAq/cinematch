# Pedido ao Codex: estabilizar os testes de tela

PODE mudar SOMENTE tests/tela/** e package.json. Não use git, não instale nada, não mude o site.

Problema observado pelo revisor (Windows 11, 16 núcleos, ~2,5 GB de RAM livre, sem CINEMATCH_SEM_SANDBOX): em 3 rodadas completas, 2 deram 36/36 (~50 s) e 1 deu 30/36. Na que falhou, o primeiro teste de surpresa.test.js levou 38,5 s até falhar e os outros 5 do arquivo caíram na hora, pelo `falhaDeInicializacao`. Ou seja: um navegador abriu, mas travou nos primeiros comandos do CDP. Testes simples também levam de 2 a 12 s, o que é lento demais.

Corrija a causa, não o sintoma:
1. Meça onde o tempo vai (abrir navegador, criar contexto, carregar, clicar) e reduza. Suspeitos: três navegadores disputando a máquina, opções de abertura (`--in-process-gpu`, `--headless`), contexto por teste, ida e volta por clique.
2. Considere um único navegador para toda a tela, com contextos isolados e, no máximo, poucas abas em paralelo, se isso for mais rápido e estável. Mantenha o isolamento do localStorage e o registro de erros do console POR TESTE (hoje `erros` é do navegador inteiro).
3. A preparação (`before`) deve provar que o navegador responde (criar contexto, abrir página, avaliar 1+1) com prazo curto. Se não responder, encerre esse processo e abra outro UMA vez; se falhar de novo, erro claro com o diagnóstico. Repetir só a ABERTURA: nunca repita um teste que falhou nem afrouxe uma verificação.
4. Mantenha todos os casos e verificações atuais. Continue sem dependências, sem pausas fixas e encerrando só o que abriu.

Critério: `npm test` 5 vezes seguidas com 36/36, cada uma bem abaixo de 1 minuto. No fim, relate os 5 resultados reais, os tempos e a causa encontrada.
