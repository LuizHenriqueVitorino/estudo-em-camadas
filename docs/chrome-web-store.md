# Preparação da publicação beta

## Texto sugerido

**Nome** — Estudo em Camadas

**Descrição curta** — Destaque textos, crie flashcards e revise seus estudos no Chrome.

**Descrição**

Transforme trechos de páginas em material de estudo. Selecione um texto para destacar, anotar ou criar um flashcard. No painel lateral, organize seus registros e revise cartões com intervalos programados.

Exporte seus estudos em JSON para manter um backup. Se preferir, ative o Chrome Sync para sincronizar registros entre dispositivos com a mesma conta e o mesmo ID de extensão. A sincronização está sujeita às cotas do Chrome.

## Declarações

- Finalidade principal — criar e revisar material de estudo a partir de trechos selecionados.
- O acesso a páginas HTTP e HTTPS permite selecionar textos e restaurar marcações nas páginas correspondentes.
- A permissão de armazenamento mantém registros no perfil e, mediante escolha do usuário, no Chrome Sync.
- O painel lateral reúne marcações, cartões, revisão e opções de dados.
- A política de privacidade deve estar publicada em uma URL acessível. Preencha o formulário de práticas de privacidade conforme o funcionamento real da extensão.

## Antes de enviar

- [ ] Publicar a política de privacidade com o contato do responsável.
- [ ] Preparar capturas reais do painel e da criação de cartões para a ficha da loja.
- [ ] Testar instalação limpa, atualização com dados existentes e restauração de backup.
- [ ] Testar o Chrome Sync em dois perfis ou computadores com a mesma conta e o mesmo ID de extensão.
- [ ] Conferir limites de sincronização e o comportamento com a opção desativada.
- [ ] Gerar o ZIP com `npm run build` e usar os arquivos de `dist/extension` na raiz do ZIP.
- [ ] Preencher a ficha, as declarações de privacidade e os dados da conta de desenvolvedor.
- [ ] Escolher distribuição não listada ou privada para o beta e enviar à revisão.

O workflow do GitHub Actions também gera um ZIP como artefato após os testes. A publicação na loja é manual.
