# Cliente web do Midgard Eternal

Na raiz do repositório, com as dependências já disponíveis, rode em ordem

```sh
python midgard/gerar-pluginmanager.py
npm run build:pwa
node midgard/pos-build.mjs
```

- `gerar-pluginmanager.py` gera `custom/Plugins/PluginManager.js` a partir do upstream. Rode de novo após atualizar o cliente. Os imports estáticos incluem KeyToMove e Midgard na build.
- `Config.local.js` configura o servidor e ativa os plugins e a leitura de 14 bytes por item da Loja Cash. Sem `cashShopPreviewPatch: true`, vale o leitor original.
- `pos-build.mjs` ajusta título, viewport e manifesto e copia a configuração local para `dist/Web/`.

## Canal das telas

O plugin em `custom/Plugins/Midgard/` aguarda o cutin `midgard:canal`, negocia o canal, controla a fila e renova o token das telas que optarem por isso. Não faz prova, não tem chave e descarta o desafio. Ainda não implementa desenho de banner ou planta. Sem capacidades registradas, anuncia zero. Para uma tela desconhecida, avisa o jogador e envia FECHAR.

A janela em `ui/janela.js` usa GUIComponent e Shadow DOM. O canal chama `aoEspera(boolean)` para indicar fila ou envio em andamento e pode consultar `aceitaLista(pacote)` antes de liberar a espera. A tela `doacao` abre pelo NPC ou por `canal.pedir('doacao')`. Recebe o detalhe e o histórico nas listas binárias 4 e 5, decodificadas em `pedidos`. Apenas ESTADO, PEDIDO e MEUS são leituras. A contagem local retira as opções de pagamento quando o prazo acaba. A situação do pedido e os saldos vêm do servidor. Para retomar um pedido sem atualização espontânea, use Meus pedidos e Ver.

O objeto `canal` exportado por `Midgard.js` oferece `registrarTela(nome, { abrir, fechar, aoResposta, aoLista, aoValores, leitoresDeLista, acoesDeLeitura, renova })`, `pedir(nome)`, `enviarAcao(id, inteiros, textos)`, `fecharTela()`, `ehStaff()` e `registrarCapacidade(bit)`. Só inclua leituras em `acoesDeLeitura`. A tela deve mostrar o `erro` devolvido no envio ou o `texto` de recusa recebido em `aoResposta`.

Neste fork, o cutin de 64 bytes de nome é SHOW_IMAGE2 (0x01B3) e o de 16 é SHOW_IMAGE (0x0145). O plugin envolve os dois registros feitos pelo NPC na primeira inicialização do mapa. LISTA aceita os formatos de inteiros e textos. Cada tela registra em `leitoresDeLista` as funções por número de lista. Cada função recebe o cabeçalho da lista e o leitor binário e devolve campos para o pacote. O codec rejeita bytes faltantes ou excedentes. O canal usa os leitores da tela aberta.

### Leilão e Mercado RMT

Os NPCs ou `canal.pedir('leilao')` e `canal.pedir('mercado_rmt')` abrem a mesma implementação em `telas/leilao/`. As duas telas renovam por PEDIR aos 270 segundos. Apenas BUSCAR, MEUS, MOCHILA e ESTADO são leituras. A LISTA 2 espontânea atualiza os anúncios sem liberar outra ação pendente.

A LISTA 3 determina os itens vendáveis. A tela consulta `Inventory.getItemByIndex(indice + 2)` e confere o item local antes de enviar o índice original. Preços de anúncio são unitários na entrada e totais no canal. A duração, as taxas e os limites vêm de VALORES. A entrega pelo RODEX e os créditos são externos à janela.

Rode `npx vitest run tests/midgard` para conferir o protocolo e a integração local sem conectar ao servidor.
