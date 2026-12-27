# WingPainter

<p align="center">
  <a href="README.md"><img src="docs/images/en.svg" alt="English" height="32"></a>
  <a href="README.es.md"><img src="docs/images/es-on.svg" alt="Español" height="32"></a>
</p>

[![CI](https://github.com/DEV-Gordon/WingPainter/actions/workflows/ci.yml/badge.svg)](https://github.com/DEV-Gordon/WingPainter/actions/workflows/ci.yml)

Pinta skins de aviones para War Thunder en tu navegador, sobre el propio avión, y descarga una carpeta lista para `UserSkins`. Gratis, sin cuenta y sin Photoshop.

> **[Abrir WingPainter](https://dev-gordon.github.io/WingPainter/)**. La versión 0.1.1 es una beta: si algo se ve mal, usa **Informar de un problema** en la aplicación, o [cuéntanoslo](https://github.com/DEV-Gordon/WingPainter/issues).

[Cómo funciona](#cómo-funciona) · [Qué puedes hacer](#qué-puedes-hacer) · [Qué necesitas](#qué-necesitas) · [Preguntas](#preguntas) · [Hoja de ruta](#hoja-de-ruta) · [Pruébala](#pruébala)

![La primera pantalla: nuestro Su-25 con camuflaje, el botón que busca el juego y la lista de aviones](docs/images/choose-aircraft.png)

![Nuestros modelos del Su-25, F/A-18A, F-35A y F-84F, con camuflajes de prueba](docs/images/own-models.png)

*Nuestros propios modelos, dibujados a partir de planos publicados, con camuflajes de prueba.*

La aplicación está en inglés y en español: se cambia con un botón. Las imágenes de esta página están en inglés.

## Cómo funciona
1. **Busca tu War Thunder.** Elige la carpeta de tu juego. Solo se lee, y nada sale de tu ordenador.
2. **Elige un avión.** La lista tiene 537 aviones de rango V en adelante y muestra la forma de cada uno en cuanto lo eliges. Prepararlo para pintar tarda unos segundos, solo la primera vez.
3. **Empieza con lo que quieras**: un camuflaje, una skin de tu juego o pintura libre. Añade el resto cuando lo necesites.
4. **Ponle nombre y descarga.** Recibes un ZIP con una carpeta por variante.
5. **Descomprímelo** en `War Thunder/UserSkins`, actualiza la lista en Personalización y elige tu skin.

## Qué puedes hacer
![El editor: las capas a la izquierda, el avión en el centro y los ajustes del camuflaje a la derecha](docs/images/editor.png)

![Los cinco paneles del editor: camuflaje, base, números, desgaste y pintura libre](docs/images/panels.png)

| Capa | Qué hace |
|---|---|
| **Camuflaje** | Doce esquemas, del Este y occidentales, y doce patrones: bosque, astillas, digital, tigre y más. Cambia los colores, el tamaño y la variación, o pulsa **Sorpréndeme** |
| **Base** | El color que hay debajo de todo, con la parte inferior en su propio color y seis tipos de borde |
| **Números** | Hasta seis caracteres en doce fuentes, en el morro, la cola, las alas o donde hagas clic |
| **Imágenes y texto** | Tus propias imágenes y letras, que pasan de una parte del avión a la siguiente |
| **Desgaste** | Hollín, decoloración y suciedad. Las líneas de los paneles son opcionales y necesitan un archivo que escribe tu propio juego |
| **Pintura** | Pincel, aerógrafo, línea, borrador y relleno, con ocho puntas y las que hagas con una imagen. Hasta ocho capas, y los dos lados a la vez si quieres |
| **Formas** | Puntas de ala, bandas, franjas, bordes de ataque y timones enteros con un clic. Rectángulos, círculos y polígonos, y señales con tu propio texto |
| **Skin de tu juego** | Una skin que ya está en tu `UserSkins`, por debajo de todo lo demás. Va siempre justo encima de la base |

Una skin nueva solo tiene su base, y tú añades el resto. Todas las capas se pueden ocultar, mover, editar, ver solas o borrar en cualquier momento, y todos los cambios se pueden deshacer.

### Para ir más rápido
- **Empieza sobre una skin de tu juego.** El camuflaje va encima y la deja ver. Haz clic en el avión donde empieza su parte inferior, y el camuflaje se detiene ahí.
- **Elige dónde**: alas, fuselaje y cola, en cualquier combinación, para el camuflaje y para el relleno.
- **Comparar**: mantén pulsada la <kbd>C</kbd> para ver la skin sin la capa que estás usando.
- **Haz clic en un número, una imagen o un texto** del avión para ir a sus ajustes.
- **Doble clic en un deslizador** para volver a su valor inicial, o escribe el valor exacto al lado.
- **Copia los colores** de un camuflaje y pégalos en otra skin.
- **Lleva una skin a otro avión.** Sus números, imágenes y formas se colocan de nuevo para que encajen.
- **Guarda un archivo de proyecto** para seguir con una skin en otro ordenador.
- **Guardar todas mis skins** en un archivo, desde la primera pantalla, y **Recuperar skins** si el navegador las pierde.

Pulsa <kbd>?</kbd> en el editor para ver todas las teclas.

### Verla y enseñarla
**Ver** cambia cómo ves el avión, nunca la skin: luz de día, atardecer, noche, o plana, con los colores exactos del archivo. También marca dónde los dos lados comparten la misma pintura.

**Hacer una foto** da una imagen limpia de la skin, con el fondo que elijas o sin ninguno, o un vídeo del avión girando.

![La ventana de descarga: el nombre de la skin y las variantes que incluye](docs/images/download.png)

El avión de las imágenes es nuestro propio modelo. En la aplicación ves el de tu juego.

## Qué necesitas
- **War Thunder** instalado en el mismo ordenador. Los aviones se leen de ahí.
- **Un navegador reciente con WebGL 2.** Está probada en Chromium, la base de Chrome y Edge, en un ordenador. Firefox y Safari deberían funcionar, pero todavía no los ha probado nadie. Piden la carpeta del juego cada vez que preparas un avión nuevo.
- **Mejor con ratón.** En tabletas también funciona, con los dedos o con un lápiz, pero el juego tiene que estar en ese mismo dispositivo o copiado en él.

## Preguntas
La aplicación responde a más: [Preguntas](https://dev-gordon.github.io/WingPainter/#/questions).

**¿Me pueden banear por usarla?** WingPainter no cambia el juego. Hace una carpeta como las que cualquiera pone en `UserSkins`, la que el propio juego tiene para esto. Las normas del juego son de Gaijin, y lo que pintes tiene que cumplirlas.

**¿Los demás jugadores ven mi skin?** No. Una skin de `UserSkins` solo se ve en tu ordenador.

**¿Por qué no está mi avión?** De momento, solo aviones de rango V en adelante. Mira la [hoja de ruta](#hoja-de-ruta).

**¿Saca skins del juego?** Solo abre las que ya están en tu `UserSkins`. Nunca las saca de los paquetes del juego. No uses las del mercado.

**¿Dónde se guardan mis skins?** En tu navegador. Si borras sus datos, se pierden: usa **Guardar todas mis skins** de vez en cuando.

**Algo se ve mal.** Usa **Informar de un problema**, en el menú Archivo: escribe el informe, y lo lees antes de enviarlo en GitHub. Añade el avión, una captura del juego y, si puedes, el archivo del proyecto.

## Por qué la pintura no tiene cortes
La textura del juego es una hoja con las partes del avión repartidas por ella. Si pintas en esa hoja, una franja se rompe en cada unión.

WingPainter pinta en el espacio. Un mapa dice a qué punto del avión en 3D pertenece cada píxel de la hoja, y cada color se calcula a partir de ese punto. Un patrón o un trazo pasa del fuselaje al ala sin cortarse, y un mismo diseño sirve para todas las variantes de la misma forma.

## Tus archivos se quedan contigo
No hay servidor. Tus imágenes, tus proyectos y los archivos de tu juego nunca salen de tu navegador. Sin cuentas, sin analíticas y sin rastreadores.

## Estado
Todo lo de arriba funciona. Las comprobaciones se ejecutan con cada cambio: unas 480 de las piezas y 230 de la aplicación entera en un navegador.

Se han volado en el juego skins hechas con la aplicación: camuflaje, números e imágenes, pintura libre, formas, desgaste, puntas de pincel propias, skins que parten de otra y texturas de varios tamaños. Falta comprobar más tipos de avión y una tableta de verdad.

## Hoja de ruta
Lo que viene después de la primera versión, en el orden que tenemos en mente. No tiene fechas, y puede cambiar según lo que pida la gente.

| | Qué | Por qué |
|---|---|---|
| **Primero** | Arreglar lo que encuentre la beta | Para eso es una beta |
| | Probar Firefox, Safari y tabletas de verdad | Hoy solo se prueba Chromium |
| **Después** | Teñir: un camuflaje que conserva los detalles de la skin de debajo | No se perderían los paneles ni las marcas de una skin del juego |
| | Convertir un camuflaje en pintura, para retocarlo con el pincel | Hoy solo se cambia desde sus ajustes |
| | Cinta de enmascarar, para bordes limpios con el aerógrafo | Como en una maqueta de verdad |
| | Imágenes que conservan sus colores a lo largo de un trazo | Hoy una punta de pincel tiene un solo color |
| **Más adelante** | Aviones de rangos más bajos | Se leen igual; hay que comprobar cada tipo |
| | Tanques | Antes, una prueba corta: torretas, orugas y piezas que se mueven son otro problema |
| | Brillo y metal | Depende de lo que el juego acepte en una skin de usuario |

No está previsto: cuentas, una galería ni nada que necesite un servidor. Tus archivos se quedan en tu ordenador.

Lo que ya está hecho, paso a paso, está en [`specs/000-roadmap.md`](specs/000-roadmap.md), en inglés.

## Pruébala
Necesitas Node 24.

```
npm install
npm run dev
```

Abre http://localhost:4200. Tiene el catálogo completo. Para pintar, pulsa **Buscar mi War Thunder** y elige la carpeta de tu juego, normalmente `Steam/steamapps/common/War Thunder`.

`npm run build` deja el sitio en `dist/web`, para cualquier alojamiento estático. Falla si contiene algo del juego.

## Para quien programa
Angular 22 y TypeScript, Three.js para el visor y un motor de pintura sin framework que funciona en un worker. Solo archivos estáticos. El código, los documentos y las specs están en inglés: las carpetas se explican en el [README en inglés](README.md#folders).

## Créditos y licencias
- **Código:** MIT, ver [`LICENSE`](LICENSE), salvo `packages/game-files`, que es GPL-3: su descompresor y sus lectores vienen de [WT Skin Studio](https://github.com/Leo-romeo/WTSkinStudio), que portó los lectores de Dagor Asset Explorer. La aplicación publicada es GPL-3, ver [`public/licences/gpl-3.0.txt`](public/licences/gpl-3.0.txt).
- **Dibujos** de `public/img/` y `reference/prototype/img/`, fuera de la licencia MIT: el A-10 y el F-15 son de Kaboldy, y el Su-25 está basado en un dibujo de Kaboldy, todos CC BY-SA. El F/A-18 es de la NASA. El Su-25 de las imágenes de esta página, y el de `public/img/card.png`, es nuestro propio modelo.
- **Modelos** de `own-models/`: el Su-25 está dibujado a partir del plano de Kaboldy, CC BY-SA 3.0. El F/A-18A, el F-35A y el F-84F, a partir de planos de dominio público. Las fuentes, en [`own-models/README.md`](own-models/README.md).
- **Fuentes:** SIL Open Font License o Apache 2.0, ver `public/fonts/licenses/`.
- **React**, en el prototipo: MIT, de Facebook, Inc. y sus afiliados.

Sin relación con Gaijin Entertainment. War Thunder es una marca de su propietario.
