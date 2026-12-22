# Estudo em Camadas

Extensão para Chrome que transforma trechos de páginas em marcações, anotações e flashcards. Versão beta 0.3.0.

## Instalação local

1. Abra `chrome://extensions` e ative **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e selecione a pasta do projeto que contém `manifest.json`.
3. Abra uma página HTTP ou HTTPS e selecione um trecho de texto.

Escolha **Destacar**, **Anotar** ou **Cartão** no menu. Clique no ícone da extensão para abrir o painel lateral.

Na primeira abertura, confirme o aviso de dados no painel. O Chrome Sync é opcional e começa desativado.

## Revisão

Na aba **Revisão**, os cartões vencidos aparecem em uma lista. **Revisar todos agora** inclui os cartões futuros. A sessão permanece ativa ao alternar entre as abas do painel enquanto ele estiver aberto.

| Avaliação | Próxima revisão |
| --- | --- |
| Repetir | 10 minutos |
| Difícil | 1 dia |
| Bom | 3 dias |
| Fácil | 7 dias |

## Sincronização

Ative ou desative a sincronização na aba **Dados**. Ao desativar, a extensão deixa de enviar e receber atualizações. Cópias anteriores podem permanecer no Chrome Sync.

Use a mesma conta e habilite a sincronização de extensões no Chrome dos dois computadores. As instalações precisam ter o mesmo ID de extensão. Instalações sem compactação podem receber IDs diferentes conforme a pasta. A Chrome Web Store fornece um ID estável.

O Chrome Sync oferece 102.400 bytes no total, 8.192 bytes por item e 512 chaves. Registros acima da cota permanecem locais e o painel oferece uma nova tentativa. Exclusões também ocupam espaço para evitar que dispositivos offline restaurem registros excluídos. Alterações concorrentes no mesmo registro usam a versão mais recente pelo relógio do dispositivo.

O estado exibido indica o envio à API do Chrome. A entrega entre dispositivos pode levar algum tempo e depende das configurações do navegador.

## Backup

Em **Dados**, exporte um arquivo JSON e use **Importar arquivo JSON** para restaurá-lo. Registros com IDs já existentes são preservados. O arquivo contém seus textos e URLs de origem.

## Desenvolvimento

Requisitos: Node.js 22 ou superior e npm. A extensão usa JavaScript, HTML e CSS sem dependências de execução.

```sh
npm ci
npm run check
npm test
npm run build
```

`npm run check` verifica a sintaxe e as referências do manifesto e do painel. Os testes usam o executor nativo do Node e simulam o armazenamento do Chrome. O build copia os arquivos da extensão para `dist/extension`. Essa pasta também pode ser carregada no Chrome.

Para executar as três etapas em sequência, use `npm run ci`.

## GitHub Actions

O workflow `.github/workflows/ci.yml` executa em pushes, pull requests e por acionamento manual. Ele verifica o projeto e roda os testes com Node 22 e 24. Após a aprovação, gera o ZIP da extensão como artefato da execução.

Para baixar o ZIP, abra **Actions**, selecione uma execução concluída e procure o artefato **estudo-em-camadas**. O fluxo não publica automaticamente na Chrome Web Store.

Os materiais de preparação da loja estão em `docs/chrome-web-store.md` e `docs/privacy.md`. A política precisa de um contato válido e de uma URL pública antes do envio.

## Estrutura

```text
assets/icons/        Ícones
src/background/      Persistência e sincronização
src/content/         Seleção e marcações nas páginas
src/panel/           Interface do painel
src/shared/          Regras de revisão compartilhadas
scripts/             Verificação e build
tests/               Testes automatizados
.github/workflows/   Automação do GitHub
manifest.json        Manifesto da extensão
```

## Limitações

- Páginas internas do Chrome, a Chrome Web Store e alguns visualizadores de PDF não permitem a captura.
- Marcações em páginas com conteúdo dinâmico podem não ser restauradas.
- A revisão usa intervalos fixos. Não há geração por IA ou notificações.
