v3.5.0 — Workflows: apps, testar passos e agenda

### Novidades
- **workflows**: o «Acrescentar passo» mostra primeiro as apps (Empresa, Projetos, GitHub, IA), cada uma com os gatilhos e as ações dela, depois os gatilhos gerais e o fluxo; a pesquisa procura em tudo
- **workflows**: o quadro passa a React Flow (arrastar de uma bolinha para ligar, saídas com nome, saída de erro, zoom e minimapa)
- **workflows**: «Testar passo» corre só esse passo com os dados dos de trás; um passo que escreve só mostra o que faria, a não ser que o corras a sério
- **workflows**: as execuções repetem-se a partir do passo que falhou, correm de novo desde o gatilho ou retomam-se de um «Esperar»
- **workflows**: página Agenda com o que vai correr e quando, e quatro modelos (faturas em atraso, pagamentos do mês, banco de horas por acertar, issues do GitHub para tarefas)
- **workflows**: um workflow novo começa com o gatilho manual; a lista dos gatilhos vem agrupada por app

### Correções
- **workflows**: os passos de IA só aparecem com a chave da Anthropic em Definições → APIs

### Notas
- Sem migrações.
