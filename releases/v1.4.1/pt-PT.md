v1.4.1 — Correções da auditoria

### Correções
- **backend**: as colunas pessoais e as definições das leads ficam protegidas; uma mota já não se vende duas vezes e o dinheiro de uma conta poupança cumpre sempre as regras do banco; os avisos de voltar a ligar saem uma vez e só a quem ainda os pode ver; os resumos e as cotações ficam mais rápidos; os registos pessoais paginam no servidor; dependências atualizadas e os módulos antigos dos funcionários saem
- **frontend**: o rascunho do pagamento fica guardado ao criar um fornecedor ou item; o polling para com o separador escondido; um erro de rede já não apaga as listas; as datas sem hora já não mostram o dia anterior; apagar e fechar um formulário mexido pedem confirmação; acessibilidade; as traduções e as áreas carregam aos bocados
- **portefólios**: a lista das escolhas da corretora só conta o que se vê desde o «Ver a partir de» da ligação
- **deploy**: releases assinadas (a VM recebe a chave ao instalar), aviso quando o backup tem mais de 26 h, `intristock-restore`, a cópia da configuração para fora cifrada com o `BACKUP_COPY_PASSPHRASE_FILE`, o espaço em disco verificado e um limite de memória para o backend
