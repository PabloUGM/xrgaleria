# Galería Aumentada

Pablo Mardones Cofré · Realidades Extendidas y Experiencias Inmersivas · UGM · 2026

## 1 · Qué es

**Galería Aumentada** (Galería Extendida) es una experiencia web de realidad aumentada pensada para los visitantes de las exposiciones de estudiantes de Diseño y Animación de INACAP. Permite situar un personaje 3D animado a escala real (160 cm) en el pasillo o espacio físico desde el navegador del celular, explorar detalles de su diseño mediante puntos interactivos 3D, moverlo por la superficie, activar animaciones con sonido espacial y tomar una fotografía con la obra.

- **Palabra que busco transmitir:** Curiosidad (e inmersión digital participativa).

## 2 · Cómo se usa

- **Enlace público de la experiencia (HTTPS):** https://pablougm.github.io/xrgaleria/
- **Dispositivo principal elegido:** Samsung Galaxy S24 (Android · Chrome con WebXR / ARCore).
- **Compatibilidad adicional:** En iPhone/iPad (Safari) y celulares Android sin ARCore, el mismo botón **AR** activa automáticamente un **Modo Cámara AR (`getUserMedia`)** con cámara trasera real y gestos táctiles; en computadores sin cámara funciona como visor 3D interactivo.

### Recorrido previsto del visitante
1. Escanear el código QR de la exposición o abrir el enlace público desde el navegador del teléfono.
2. Esperar el indicador de carga inicial del personaje 3D (`blinky.glb`) y presionar el botón **AR**.
3. Otorgar permiso de cámara cuando el navegador lo solicite.
4. Mover lentamente el teléfono apuntando al suelo hasta ver el marcador pulsante rosado y tocar la pantalla para ubicar a Blinky a escala real mirando hacia el visitante.
5. Observar y escuchar (idealmente con audífonos) la animación `Idle` de malabarismo con sonido espacial posicional.
6. Tocar cualquier punto de la superficie detectada para que el personaje salte y se desplace hasta ese lugar (`BallSpin_Jump`), o presionar el ícono de destellos para disparar la animación especial `Cursor_Boomerang` (con retorno automático a `Idle`).
7. Tocar los 5 puntos flotantes alrededor del personaje para abrir su modal 3D con imagen y descripción del Model Sheet (o ocultarlos con el ícono del ojo).
8. Presionar el ícono de cámara (**Modo foto**) para ocultar los controles y presionar el botón obturador para descargar una captura de pantalla.

## 3 · Cómo está hecha

### Herramientas y tecnologías
- **A-Frame 1.8.0** y **aframe-extras 7.4.0:** estructura declarativa de la escena 3D, carga glTF/GLB y mezcla de animaciones (`animation-mixer`).
- **Three.js r184** (vía puente ESM `assets/aframe-three-bridge.js`): iluminación ambiental HDRI (`HDRLoader`), audio posicional 3D (`AudioListener` y `PositionalAudio` con HRTF) y captura WebGL.
- **WebXR (`immersive-ar`, `hit-test`, `local-floor`, `dom-overlay`, `camera-access`):** detección de superficies reales, interfaz superpuesta y composición de capturas de pantalla.
- **MediaDevices (`getUserMedia`) y gestos táctiles:** respaldo automático de Modo Cámara AR para dispositivos iOS y Android sin ARCore.
- **Web Audio API:** síntesis procedural en tiempo real para el sonido *whoosh* del boomerang y el bucle de malabarismo en `Idle`.
- **GitHub Pages (HTTPS):** alojamiento estático público sin instalación de aplicaciones.

### Archivos que usé

| Archivo | Qué es | De dónde salió | Licencia |
| :--- | :--- | :--- | :--- |
| `assets/blinky.glb` | Personaje 3D Blinky con 3 animaciones (`Idle`, `BallSpin_Jump`, `Cursor_Boomerang`) | Concepto, bocetos y diseño 2D vectorizado de estudiantes de INACAP; modelo 3D generado en Tripo3D; rigging y animaciones en Blender por el autor (empaquetado GLB/actions asistido con Antigravity) | Uso académico / colaborativo (INACAP) |
| `assets/hotel_room_1k.hdr` | Mapa de entorno HDRI para iluminación ambiental realista | Poly Haven (`hotel_room_1k.hdr`) | CC0 |
| `assets/brillo.mp3` | Efecto de sonido espacial de brillo para aparición, destino y puntos | Recurso de audio de clases / banco libre | CC0 / uso académico |
| `assets/hotspots/cabeza.svg` | Ilustración de referencia de la cabeza (gota de pintura) | Ilustración vectorial generada con Antigravity a partir del Model Sheet de los estudiantes | Uso académico |
| `assets/hotspots/cursor.svg` | Ilustración de referencia del polígono cursor | Ilustración vectorial generada con Antigravity a partir del Model Sheet de los estudiantes | Uso académico |
| `assets/hotspots/ojos.svg` | Ilustración de referencia de las pupilas basadas en keyframes | Ilustración vectorial generada con Antigravity a partir del Model Sheet de los estudiantes | Uso académico |
| `assets/hotspots/guantes.svg` | Ilustración de referencia de los guantes con ruleta de color | Ilustración vectorial generada con Antigravity a partir del Model Sheet de los estudiantes | Uso académico |
| `assets/hotspots/zapatos.svg` | Ilustración de referencia de los zapatos (frame de animación y lápiz gráfico) | Ilustración vectorial generada con Antigravity a partir del Model Sheet de los estudiantes | Uso académico |
| `assets/aframe-three-bridge.js` | Puente de módulos ESM entre `AFRAME.THREE` y addons de Three.js | Código base de clases | Uso académico |
| `index.html`, `main.js`, `styles.css` | Escena A-Frame, componentes WebXR/audio/hotspots/captura y estilos responsive | Código base de ejercicios de clases + integración de UI, interacciones, Modo foto y compatibilidad realizada con Antigravity | Uso propio / académico |

## 4 · Decisiones

- **Acceso inmediato desde el navegador:** se mantiene la entrada vía código QR hacia una experiencia WebAR en HTTPS para eliminar barreras de descarga o instalación en una exposición de pasillo.
- **Escala real y presencia espacial:** `blinky.glb` (altura nativa `0,56 m`) se escaló a `2.86` para alcanzar una estatura de **160 cm** en el espacio físico, generando sorpresa y una relación cuerpo a cuerpo con el visitante.
- **Iluminación y materiales:** se combinó un entorno HDRI (`hotel_room_1k.hdr` con `environmentIntensity: 0.12`) con luz direccional con sombras PCF, luz ambiental y luz puntual cálida. Se conservaron los mapas originales de `roughness` y `metalness` del `.glb` (reduciendo solo `envMapIntensity` a `0.25`) y se integró un plano receptor de sombras transparente (`ar-shadow-catcher`) que acompaña al personaje al moverse.
- **Sonido espacial 3D (HRTF):** se implementó `THREE.AudioListener` en la cámara activa y `THREE.PositionalAudio` con atenuación inversa en `#modelo` y `#destino-marcador`. El personaje emite un bucle de malabarismo en `Idle` que varía según la distancia y orientación del visitante, `brillo.mp3` en interacciones clave y un *whoosh* procedural retrasado **3 segundos** para sincronizar exactamente con el lanzamiento del boomerang.
- **Interacción e interfaz limpia:** se reemplazaron los botones de texto por una barra inferior compacta de íconos SVG (manteniendo la etiqueta **AR** junto al ícono principal). El panel se eleva temporalmente durante los primeros 5 segundos en AR para no quedar tapado por el aviso de pantalla completa de Android y luego baja suavemente.
- **Información curatorial sin ruido visual:** los 5 puntos del Model Sheet (*Cabeza*, *Cursor*, *Pupilas*, *Guantes*, *Zapatos*) se anclan a los huesos reales del rig sin números ni líneas conectoras y abren una tarjeta 3D flotante minimalista con imagen y descripción legible.
- **Accesibilidad multiplataforma:** se agregó un **Modo Cámara AR (`getUserMedia`)** automático con gestos táctiles (tocar para mover, arrastrar para girar 360°, pellizcar para escalar) y captura de foto real, permitiendo vivir la experiencia también en iOS y en teléfonos Android sin ARCore.

### Guion espacial
1. **Umbral y entrada (0–10 s):** el visitante escanea el QR en el pasillo, ve el indicador de carga del modelo y presiona **AR**.
2. **Anclaje en el espacio real (10–20 s):** apunta al suelo, aparece el marcador pulsante rosado y al tocar emerge Blinky a 160 cm mirando de frente, acompañado de un destello de `brillo.mp3` y su sombra sobre el piso real.
3. **Presencia y escucha (20–40 s):** el visitante rodea al personaje; el sonido posicional de malabarismo se desplaza espacialmente con el movimiento y los 5 puntos rodean la silueta invitando a explorar.
4. **Descubrimiento curatorial (40–70 s):** al tocar los puntos, flota sobre Blinky la ventana 3D con la ilustración y descripción de cada rasgo de diseño del Model Sheet.
5. **Juego en el espacio (70–100 s):** el visitante toca distintos lugares del suelo para que Blinky salte hasta allí (`BallSpin_Jump`) y activa `Cursor_Boomerang` con su efecto *whoosh* sincronizado.
6. **Cierre y recuerdo (100–120 s):** entra en **Modo foto**, oculta los controles y dispara el obturador para llevarse una captura con el personaje.

### Cambios respecto de la Solemne 1 y Solemne 2
- **Motor web (desde Solemne 1):** la propuesta inicial contemplaba Three.js puro con WebXR; se migró a **A-Frame 1.8.0** para estructurar la escena y componentes de forma más directa y mantenible.
- **Evolución tras Solemne 2:** se reemplazó el personaje de prueba por **Blinky** con 3 animaciones, se incorporó desplazamiento por toque en superficie, 5 puntos informativos con modal 3D, audio espacial posicional HRTF, barra de íconos, captura de pantalla y respaldo de Modo Cámara AR para iOS/Android sin ARCore. Se probó además seguimiento de mirada con cabeza/cuello (`look-at-camera`) y se decidió revertirlo tras probarlo en dispositivo porque resultaba menos natural con la animación `Idle`.

## 5 · Testing

**Video del recorrido:** [Video demo de la experiencia en el pasillo](https://youtu.be/QUp9DxecuAo)

### Lista de pruebas (Sesión 11)

| Prueba | Resultado | Ajuste que hice |
| :--- | :--- | :--- |
| Abrir el enlace en ventana privada | Carga sin quedar en blanco y muestra indicador de descarga del `.glb`. | Agregué indicador visual `#loading-indicator`, bloqueo temporal del botón AR hasta `model-loaded` y *cache-busting* (`?v=`) en CSS/JS/GLB. |
| Dispositivo elegido (Galaxy S24) | Se ve a escala real (160 cm), detecta piso y responde con fluidez. | Elevé el panel UI por 5 segundos al entrar en AR para evitar que el aviso de pantalla completa de Android tapara los botones; luego baja suavemente al borde inferior. |
| Interacciones, una por una | Colocación, caminata, `Cursor_Boomerang`, 5 puntos 3D y Modo foto responden correctamente. | Corregí la pose T al volver a `Idle` (evitando `stop()` antes del crossfade), el bloqueo en el segundo clic de `Cursor_Boomerang` (reiniciando `completedAction` solo al volver a disparar) y el bloqueo de toques en DOM Overlay causado por `#camera-flash` y la especificidad de `#photo-controls[hidden]`. |
| Sonido con audífonos | Suena espacialmente desde Blinky y el punto de destino; cambia al acercarse o rodearlo. | Integré `THREE.AudioListener` + `THREE.PositionalAudio` (HRTF) con desbloqueo en primer toque, bucle de malabarismo en `Idle`, `brillo.mp3` y retraso de `3000 ms` en el *whoosh* para sincronizarlo con la salida del boomerang. |
| Fluidez del recorrido | Se mueve sin saltos ni pausas largas; la sombra acompaña el desplazamiento. | Ajusté la velocidad de traslado (`speed: 1.4`, `turnSpeed: 10`) y actualicé la posición de `#ar-shadow-catcher` en cada paso (`walk-step`). |
| Entrar como si fuera la primera vez | Se entiende qué hacer mediante los mensajes de estado y los íconos. | Simplifiqué la barra a íconos claros con etiqueta **AR**, quité números y líneas de los puntos, agrandé la tipografía del modal 3D y reubiqué el punto de *Zapatos* en `Toe_R`. |
| Dispositivos no compatibles / iOS | Permite vivir la experiencia con cámara trasera, gestos y foto real. | Implementé respaldo automático de **Modo Cámara AR (`getUserMedia`)** con toque para mover, arrastre para girar, pellizco para escalar y composición de captura `<video>` + `<canvas>`. |

### Verificación final en dispositivo (Sesión 16)

| Pregunta | Sí / No |
| :--- | :--- |
| ¿La escena abre con su enlace en tu dispositivo, sin errores? | Sí |
| ¿Todos los modelos, imágenes y sonidos cargan? | Sí |
| ¿Cada interacción responde la primera vez que la pruebas? | Sí |
| ¿El recorrido se mueve con fluidez, sin saltos ni pausas largas? | Sí |
| ¿El sonido se escucha con audífonos después del primer clic? | Sí |

## 6 · Uso de IA

### Distribución de autoría
- **Estudiantes de Diseño y Animación (INACAP):** concepto y diseño original del personaje Blinky, bocetos, Model Sheet y diseño final vectorizado.
- **Autor (Pablo Mardones Cofré):** traslado del diseño 2D al flujo 3D, **rigging y animaciones en Blender**, escritura del código fuente base utilizando los ejercicios vistos en clases, definición del concepto curatorial y guion espacial, pruebas en dispositivo real (Galaxy S24) y todas las decisiones de diseño, escala, interfaz e iteración.

### Qué le pedí a la IA
- **Tripo3D:** generación del modelo 3D base a partir del diseño vectorizado de los estudiantes.
- **Antigravity:**
  - Asistencia en Blender para empaquetar correctamente el archivo `.glb` junto a sus respectivos *actions* (`Idle`, `BallSpin_Jump`, `Cursor_Boomerang`).
  - Integración sobre el código base de clases de toda la interfaz de íconos (UI), las interacciones avanzadas (desplazamiento al punto tocado, 5 puntos informativos con modal 3D e ilustraciones SVG del Model Sheet), el audio espacial posicional HRTF, el **Modo foto** con captura de pantalla (`WebXR camera-access`) y la compatibilidad con otros dispositivos (**Modo Cámara AR** con `getUserMedia` para iOS y Android sin ARCore).
- **GitHub Copilot:** apoyo inicial en la etapa de Solemne 2 para pruebas tempranas de carga de `.glb` y transiciones entre animaciones.

### Qué revisé y decidí yo sobre lo entregado por la IA
- Validé cada iteración en el teléfono real y corregí decisiones de experiencia: revertí el seguimiento de mirada con cabeza/cuello por no verse natural con la animación `Idle`, ajusté la escala humana a 160 cm, definí la sincronización a 3 segundos del sonido de lanzamiento del boomerang, simplifiqué el modal 3D a imagen + descripción con tipografía mayor, y solicité el respaldo de cámara para ampliar acceso a iOS y Android sin ARCore.

## 7 · Pendientes

1. **Lámina física impresa con código QR:** diseñar e imprimir la señalética gráfica para instalar en el muro o tótem donde inicia la experiencia en el pasillo de INACAP.
2. **Segunda experiencia AR con video animado `.mp4`:** incorporar una obra adicional en formato de pantalla/marco 3D flotante para exhibir animaciones pre-renderizadas de estudiantes junto a los personajes interactivos.
3. **Soporte AR Quick Look (`.usdz`) para iOS *(mejora futura)*:** exportar una versión `.usdz` de Blinky para sumar anclaje nativo ARKit en Safari de iPhone como complemento al Modo Cámara AR ya implementado.

## 8 · Hoja de ruta

### Hoy
- Lo que mi escena ya hace: permite abrir vía enlace HTTPS/QR una experiencia WebAR de **Galería Aumentada** que posiciona a Blinky a escala real (160 cm) sobre superficies reales con WebXR/ARCore (y mediante Modo Cámara AR con `getUserMedia` en iOS y Android sin ARCore), se desplaza hacia el punto tocado (`BallSpin_Jump`), ejecuta su acción especial (`Cursor_Boomerang`), despliega 5 puntos informativos con modal 3D e ilustraciones del Model Sheet, reproduce audio espacial posicional HRTF (malabarismo en `Idle`, `brillo.mp3` y *whoosh* sincronizado) y permite capturar fotografías desde un Modo foto limpio. Además existe una segunda instancia replicada con otro personaje (`mascota.glb`) en https://pablougm.github.io/argaleria/.

### Siguiente versión
- La primera mejora que haría, con lo que ya sé: unificar las obras de estudiantes en un **selector de galería dentro de la misma experiencia AR** (permitiendo alternar sin escanear otro QR entre Blinky, la mascota `mascota.glb` y una pantalla 3D flotante con cortometrajes `.mp4` de estudiantes) e instalar la lámina gráfica impresa con el QR en el pasillo de exposición.

### Si el proyecto crece
- **Tendencia que sumaría:** **Cómputo espacial** (complementado con **Nuevas capturas** mediante escaneo 3D / photogrammetry de maquetas y esculturas físicas de estudiantes).
- **Para qué la usaría en mi experiencia:** para anclar de forma persistente múltiples obras estudiantiles a paredes, vitrinas y pedestales reales de toda una sala o pasillo de INACAP (reconociendo el espacio físico completo) y permitir que tanto personajes animados como maquetas escaneadas de proyectos físicos convivan como una exposición extendida permanente y recorrible.

### Cómo se podría financiar o mostrar
- **Quién podría mostrarlo o financiarlo:** el Área de Diseño y Animación de **INACAP** (a través de proyectos de Innovación Docente, Vinculación con el Medio o muestras anuales de portafolio estudiantil), además de fondos concursables culturales y de industrias creativas (como Fondart Regional o festivales locales de animación y artes digitales).
- **Dónde se viviría la experiencia:** en los pasillos, halls centrales y muestras de cierre de semestre de sedes INACAP, ferias de postulación/puertas abiertas para futuros estudiantes y exposiciones itinerantes en centros culturales mediante láminas con códigos QR.
