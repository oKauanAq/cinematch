# CineMatch — Recomendador de Filmes e Séries

Projeto da disciplina **Desenvolvimento de Interfaces** (CEUB, Turma B). Diga seu humor, os gêneros que curte, o tempo que tem e a faixa etária: o CineMatch escolhe 3 filmes ou séries e **explica o motivo** de cada sugestão.

Feito só com **HTML5, CSS3 e JavaScript puro**, sem frameworks e sem build. Os dados ficam no **LocalStorage** do seu navegador.

## Como rodar
- Baixe ou clone o repositório e abra o `index.html` (duplo clique). Não precisa de servidor.
- Ou acesse a versão publicada no GitHub Pages: `https://okauanaq.github.io/cinematch/`

## Funcionalidades
| Requisito | O que faz |
|---|---|
| RF01 Preferências | Humor (6 opções), gêneros (múltipla escolha), tempo (1 h / 2 h / sem limite) e faixa etária, com validação |
| RF02 Recomendação | 3 sugestões com **compatibilidade em %**, motivo, pôster, nota, duração e categoria; botão "Outras 3" sem repetir; "Não quero ver" troca o título e ele não volta |
| RF03 / RF04 Favoritos | Adicionar e remover com aviso e botão **Desfazer** |
| RF05 Histórico | Últimas sugestões com data e hora; limpar (com desfazer) |
| RF06 LocalStorage | Preferências, favoritos, histórico, avaliações, tema e recusados persistem |
| Tema | Claro e escuro; respeita o sistema na primeira visita |

**Diferenciais:** **Me surpreenda** (cartão que vira e revela um título), **gráfico dos favoritos** por gênero com o tempo total, modo **Match** (aceitar/recusar por botões, setas do teclado ou arrastando), **Decide por mim** (sorteio entre os favoritos), busca com filtros, janela de **detalhes** do título, **ordenar e filtrar** favoritos, **exportar** a lista em `.txt`, avaliação por estrelas, dica de primeiro acesso, integração opcional com o **TMDb** e respeito a `prefers-reduced-motion`.

## Pôsteres reais com o TMDb (opcional)
1. Crie uma chave grátis em https://www.themoviedb.org/settings/api (tipo *Developer*).
2. No CineMatch, abra ⚙️ **Configurações**, cole a chave e clique em *Testar chave* e *Salvar*.
3. A chave fica **só no seu navegador**. Nada é enviado além do TMDb. Sem chave, os pôsteres são gerados em CSS.

## Estrutura
```
cinematch/
├── index.html
├── css/style.css
├── js/
│   ├── app.js        interface e estado
│   ├── movies.js     base com 64 títulos
│   ├── storage.js    LocalStorage
│   ├── recommend.js  compatibilidade, recomendação e surpresa
│   ├── stats.js      estatísticas dos favoritos
│   └── api.js        TMDb (opcional)
├── tests/            testes automáticos
├── pedidos/          prompts passados aos agentes de IA
└── DECISOES.md       decisões da versão 2
```

## Como a compatibilidade é calculada
Gênero vale 45, humor 30, tempo 15 e nota 10. Critério não informado sai da conta e o resto é reescalado para 100. Sem humor e sem gênero, nenhuma porcentagem é mostrada.

## Heurísticas de Nielsen
| Heurística | Onde aparece |
|---|---|
| Visibilidade do estado | Avisos (toasts), contador de favoritos, aba ativa |
| Mundo real | Humores e textos em linguagem do dia a dia |
| Controle e liberdade | Desfazer em favoritos, histórico e Match |
| Consistência | Mesmos botões, cores e cartões em todas as telas |
| Prevenção de erros | Validação antes de recomendar; confirmação ao apagar dados |
| Reconhecimento | Escolhas visíveis; preferências salvas |
| Eficiência | Setas do teclado no Match; busca com filtros |
| Design minimalista | Uma ação principal por tela |
| Recuperação de erros | Mensagens claras (preferências, chave, rede) |
| Ajuda | Dicas curtas nas telas e este README |

## Acessibilidade
HTML semântico, `label` em todos os campos, link "Pular para o conteúdo", foco visível, alvos de toque de 44 px, contraste revisado nos dois temas e animações reduzidas para quem pede.

## Testes
Precisam só do Node 22+ (nada para instalar):

```
npm test              tudo
npm run test:logica   motor, estatísticas, armazenamento e TMDb simulado
npm run test:tela     o site no Edge ou Chrome, sem abrir janela
```

Os testes de tela cobrem formulário, recusa, surpresa, gráfico, Match, busca, tema e as larguras de 360, 768 e 1280 px nos dois temas.

## Créditos
Alunos: Kauãn Souza de Aquino, André Ribeiro Mendes Araújo e Guilherme da Silva Batista. Professora: Adriana Falcomer Pontes. Código desenvolvido com apoio de IA (Claude Code, Codex e Antigravity), com registro dos prompts no relatório. Notas dos títulos são aproximadas.

*This product uses the TMDB API but is not endorsed or certified by TMDB.*

Licença MIT.
