# BetaCat

[简体中文](../../README.md)

Un gato de escritorio transparente que reacciona al teclado y al ratón y muestra el progreso de cada sesión de programación con IA.

## V5.2.4_r02

Selecciona **Pelaje** en el escritorio o en OBS. La posición del sol y de la luna se calcula con la hora actual y las coordenadas de Pekín. Al atardecer se dilatan las pupilas y cambian las sombras del teclado y del ratón. De noche, pulsa la bombilla en el escritorio para encender la luz. Se apaga al amanecer.

| Luz diurna y nocturna | 3D clásico y pelaje |
| :---: | :---: |
| [![Luz diurna y nocturna](../betacat-daylight.gif)](../betacat-daylight.gif) | [![3D clásico y pelaje](../betacat-fur.gif)](../betacat-fur.gif) |

Al cambiar el pelaje o quitar una textura personalizada, se conserva la iluminación del modo activo. La vista previa muestra los mismos reflejos en el contorno y la capa exterior que el gato del escritorio.

La barra de Codex ahora muestra el proyecto y la acción en curso. Si el cliente los envía, también muestra el resultado, la duración o el código de salida. Las sesiones son de ejemplo.

| Acciones y resultados de Codex · V5.2.4_r02 | Sesiones de IA en paralelo · V5.1.9_r01 |
| :---: | :---: |
| [![Acciones y resultados de Codex](../betacat-codex.gif)](../betacat-codex.gif) | [![Sesiones de IA en paralelo](../betacat-sessions.gif)](../betacat-sessions.gif) |

## Cambios en V5.1.9_r01

- Cada sesión tiene una barra con su nombre. El gato señala los cambios con la pata y barre las barras para ocultarlas. La escritura automática tiene su propio interruptor.
- Se incorpora un teclado TKL de 87 teclas. Las patas y la cola se reparten las pulsaciones. Al pescar, las patas delanteras sujetan la caña y mueven el carrete.
- El escritorio y OBS permiten alternar entre el aspecto clásico y el pelaje de dos capas. La cámara encuadra al gato según el ancho del teclado.

| Patas y cola en 87 teclas | Recoger el sedal y sujetar el pez |
| :---: | :---: |
| [![Patas y cola en 87 teclas](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![Recoger el sedal y sujetar el pez](../betacat-fishing.gif)](../betacat-fishing.gif) |

## Novedades de KuroCat

Esta versión añade piano, modo de ritmo, acuario, habilidades y aspectos de la comunidad e interfaz en árabe. Más detalles y créditos en [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.es.md).

## Ejecución local

Instala Node.js, Rust y los requisitos de Tauri 2. Ejecuta `npm ci` y `npm run tauri:dev`. Haz clic derecho en el gato para abrir los ajustes. El punto de conexión MCP es `http://127.0.0.1:27420/mcp`.

Ejecuta `npm run dev` y abre la [vista previa](http://localhost:1420/preview/fur.html) para comparar capas de pelo, cambiar el lugar y la hora o repetir una acción.

Para reproducir la escena nocturna, elige el gato blanco y negro, Pekín y el 14 de septiembre de 2026 a las 20:00. Deja la exposición en automático y pulsa la bombilla.

[Vista previa del pelaje](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

Proyecto original · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
