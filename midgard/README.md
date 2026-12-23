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

O plugin em `custom/Plugins/Midgard/` aguarda o cutin `midgard:canal`, negocia o canal, controla a fila e renova o token das telas que optarem por isso. Não faz prova, não tem chave e descarta o desafio. Ainda não implementa telas, desenho de banner ou planta. Sem capacidades registradas, anuncia zero. Para uma tela desconhecida, avisa o jogador e envia FECHAR.

O objeto `canal` exportado por `Midgard.js` oferece `registrarTela(nome, { abrir, fechar, aoResposta, aoLista, aoValores, acoesDeLeitura, renova })`, `pedir(nome)`, `enviarAcao(id, inteiros, textos)`, `fecharTela()`, `ehStaff()` e `registrarCapacidade(bit)`. Só inclua leituras em `acoesDeLeitura`. A tela deve mostrar o `erro` devolvido no envio ou o `texto` de recusa recebido em `aoResposta`.

Neste fork, o cutin de 64 bytes de nome é SHOW_IMAGE2 (0x01B3) e o de 16 é SHOW_IMAGE (0x0145). O plugin envolve os dois registros feitos pelo NPC na primeira inicialização do mapa. LISTA aceita os formatos de inteiros e textos. Registros específicos de telas futuras precisarão de leitores próprios.

Rode `npx vitest run tests/midgard` para conferir o protocolo e a integração local sem conectar ao servidor.
