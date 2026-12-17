v3.0.0 — IntriStock

### Novidades
- **empresas**: fornecedores e clientes (também do catálogo das prop firms) e grupos, itens, pagamentos e recebimentos com impostos, outras moedas e documentos, stock a custo médio, ativos com amortização, contas bancárias com saldo e o resumo de cada mês; a visão geral com as receitas, as despesas, o líquido do mês e do ano, o por receber e o por pagar
- **empresas**: cargos com as permissões que dão, membros com ou sem conta, convites, salários e recibos verdes propostos e aceites pelo membro, contratos e documentos, próximos pagamentos e a confirmação de cada pagamento recebido
- **banco de horas**: ligado ao solidtime; preços dos clientes a partir de uma data, clientes ao mês ou pelas horas, packs de horas, gorjetas, pagamentos a cada pessoa com a percentagem por cliente e o crédito que sobra, datas dos pagamentos editáveis e a data prevista em que cada cliente paga
- **finanças**: ganhos, despesas (com itens, categorias e subscrições), dívidas e portefólios, cada um com o seu dashboard em EUR, USD, GBP ou BRL à cotação de cada dia e de cada hora
- **portefólios**: contas da Trading 212 e da Bybit, compras e vendas à mão de ações, ETF e cripto (também pagas com stablecoins ou de fora), motas avaliadas pelos anúncios, contas poupança e depósitos a prazo com as regras do banco, rentabilidades e distribuição
- **portefólios**: o crescimento desde o início, no ano e no mês no cartão Total, e as páginas novas Posições, Ativo (gráfico de velas com as compras e o custo médio), Rendimentos e Análise (rentabilidade por mês, quedas, exposição e concentração)
- **mercados**: um mapa do mundo com os eventos do GDELT, bases militares, cabos submarinos, sanções, incêndios e ameaças informáticas, com separadores guardados
- **trading**: um simulador de estratégias nas velas da Binance, da Coinbase e da Bybit, com o gráfico e testes ao vivo com ordens a fingir; o relatório está a ser refeito
- **calculadoras**: juros compostos com simulações guardadas
- **administração**: utilizadores, APIs externas, impostos, plataformas (bancos, corretoras, exchanges e prop firms), atualizações na app uma versão de cada vez e backups cifrados da instalação toda, criados, descarregados e repostos na app
- **instalação**: uma linha instala tudo numa VM do Proxmox, com releases assinadas, backups verificados, aviso de backup antigo, `intristock-restore` e a cópia da configuração para fora cifrada

### Removido
- **call center**: as tabelas de dados, as leads, a ligação à Shopify e o espaço `/w/`; o módulo fica desligado na base de dados
- **trading**: o relatório das simulações (o Resumo e os Trades ficam vazios até ser refeito)

### Notas
- A história do repositório recomeçou nesta versão: a v2.0.0 deixa de estar publicada. Uma instalação na v2.0.0 atualiza para esta sem nada à mão.
