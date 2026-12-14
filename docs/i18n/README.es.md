# BetaCat

[简体中文](../../README.md)

Un gato de escritorio transparente que reacciona al teclado y al ratón y muestra el progreso de cada sesión de programación con IA.

## V5.2.4_r01

Esta versión añade piano, modo de ritmo, acuario, habilidades y aspectos de la comunidad e interfaz en árabe. Más detalles y créditos en [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.es.md).

## Cambios en V5.1.9_r01

- Cada sesión tiene una barra con su nombre. El gato señala los cambios con la pata y barre las barras para ocultarlas. La escritura automática tiene su propio interruptor.
- Se incorpora un teclado TKL de 87 teclas. Las patas y la cola se reparten las pulsaciones. Al pescar, las patas delanteras sujetan la caña y mueven el carrete.
- El escritorio y OBS permiten alternar entre el aspecto clásico y el pelaje de dos capas. La cámara encuadra al gato según el ancho del teclado.

## Ejecución local

Instala Node.js, Rust y los requisitos de Tauri 2. Ejecuta `npm ci` y `npm run tauri:dev`. Haz clic derecho en el gato para abrir los ajustes. El punto de conexión MCP es `http://127.0.0.1:27420/mcp`.

Proyecto original · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
