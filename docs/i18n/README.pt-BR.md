# BetaCat

[简体中文](../../README.md)

Um gato de mesa transparente que reage ao teclado e ao mouse e mostra o progresso de cada sessão de programação com IA.

## V5.2.4_r02

Selecione **Pelagem** na área de trabalho ou no OBS. A posição do Sol e da Lua acompanha a hora atual nas coordenadas de Pequim. Ao anoitecer, as pupilas se dilatam e as sombras do teclado e do mouse mudam. À noite, clique na lâmpada na área de trabalho para acender a luz. Ela se apaga ao amanhecer.

| Luz do dia e iluminação noturna | 3D clássico e pelagem |
| :---: | :---: |
| [![Luz do dia e iluminação noturna](../betacat-daylight.gif)](../betacat-daylight.gif) | [![3D clássico e pelagem](../betacat-fur.gif)](../betacat-fur.gif) |

Ao trocar a pelagem ou remover uma textura personalizada, a iluminação do modo ativo é mantida. A prévia usa os mesmos reflexos no contorno e na camada externa dos pelos que o gato da área de trabalho.

A barra do Codex agora mostra o projeto e a ação em andamento. Quando o cliente fornece os dados, também aparecem o resultado, a duração ou o código de saída. As sessões são exemplos.

| Ações e resultados do Codex · V5.2.4_r02 | Sessões de IA em paralelo · V5.1.9_r01 |
| :---: | :---: |
| [![Ações e resultados do Codex](../betacat-codex.gif)](../betacat-codex.gif) | [![Sessões de IA em paralelo](../betacat-sessions.gif)](../betacat-sessions.gif) |

## Mudanças na versão V5.1.9_r01

- Cada sessão tem uma barra com seu nome. O gato aponta para as mudanças com a pata e recolhe as barras com um gesto. A digitação automática tem um controle independente.
- O teclado TKL de 87 teclas tem um gabinete 3D próprio. As patas e a cauda dividem as teclas. Na pesca, as patas dianteiras seguram a vara e giram o molinete.
- Na área de trabalho e no OBS, é possível alternar entre o visual clássico e a pelagem de duas camadas. A câmera ajusta o enquadramento à largura do teclado.

| Patas e cauda em 87 teclas | Recolhendo a linha e segurando o peixe |
| :---: | :---: |
| [![Patas e cauda em 87 teclas](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![Recolhendo a linha e segurando o peixe](../betacat-fishing.gif)](../betacat-fishing.gif) |

## Novidades do KuroCat

Esta versão adiciona piano, modo de ritmo, aquário, habilidades e visuais da comunidade e interface em árabe. Veja as novidades e os créditos em [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.pt-BR.md).

## Execução local

Instale Node.js, Rust e os requisitos do Tauri 2. Execute `npm ci` e `npm run tauri:dev`. Clique com o botão direito no gato para abrir as configurações. O endereço MCP é `http://127.0.0.1:27420/mcp`.

Execute `npm run dev` e abra a [prévia](http://localhost:1420/preview/fur.html) para comparar camadas de pelo, mudar o local e o horário ou repetir uma ação.

Para reproduzir a cena noturna, escolha o gato preto e branco, Pequim e o dia 14 de setembro de 2026 às 20:00. Mantenha a exposição automática e clique na lâmpada.

[Prévia da pelagem](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

Projeto original · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
