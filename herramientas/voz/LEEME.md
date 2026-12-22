# Voz clonada: de los textos de la app a los clips de audio

La app lee en voz alta el modo Reel y los versos de la Arena. Si existe un clip
grabado para un texto, lo reproduce; si no, calla (o usa la voz latina del
aparato que se haya elegido a mano en Ajustes). Aquí está lo necesario para
grabar esos clips con el motor de voz, que corre fuera de este repositorio, y
para publicarlos cifrados.

## Piezas

| Archivo | Qué hace |
| --- | --- |
| `textos.json` | Todos los textos que la app puede decir, por grupos y en orden de grabación. Cada uno lleva `h` (su huella, que es el nombre del clip) y `t` (el texto tal como se ve en pantalla). |
| `exportar-textos.mjs` | Vuelve a escribir `textos.json` desde `src/content/`. `npx vite-node herramientas/voz/exportar-textos.mjs` |
| `lista.mjs`, `orden.mjs` | La lista y el orden de grabación. Los usa también `tests/textos-voz.test.js`, que falla si `textos.json` se queda viejo. |
| `normalizar_es.py` | Convierte un texto en lo que la voz debe pronunciar: siglas, números, direcciones IP, símbolos y código. Solo biblioteca estándar. |
| `pronunciacion.json` | Cómo se dice cada sigla. Se cambia aquí y se vuelve a grabar lo afectado. |
| `pruebas_normalizar.py` | Pruebas del normalizador: `python pruebas_normalizar.py` |
| `vectores-huella.json` | Ejemplos de texto y huella, por si otro programa necesita calcularla. |
| `cifrar_voz.py` | Cifra los clips con una frase para poder publicarlos. Solo biblioteca estándar. |
| `pruebas_cifrar.py` | Pruebas del cifrador, con los vectores oficiales de AES-GCM: `python pruebas_cifrar.py` |
| `muestra_cifrada.py` | Regenera `tests/fixtures/voz-cifrada`, la muestra con la que `tests/voz-cifrada.test.js` comprueba que la app abre lo que cifra `cifrar_voz.py`. |

## Qué se graba de cada pregunta

Seis clips, que salen de `guionDeReel()` en `src/lib/textosVoz.js`:

| Clip | Ejemplo |
| --- | --- |
| La pregunta | `¿Qué servicio activa un rol solo cuando hace falta?` |
| Cada una de las tres opciones, con su letra | `B, Privileged Identity Management` |
| La respuesta al acertar | `¡Correcto! Privileged Identity Management` |
| La respuesta al fallar, al acabarse el tiempo o con "No sé" | `La respuesta es: Privileged Identity Management` |

- **Ningún clip es una palabra suelta.** Con una letra o un "¡Correcto!" a
  solas, la voz clonada sale con otro timbre y se nota el corte con el clip
  siguiente. Por eso la letra va en la frase de su opción y el veredicto en la
  frase de la respuesta.
- Como cada opción se graba con su letra, el Reel con voz enseña siempre las
  mismas tres opciones y en el mismo orden para una pregunta dada (el reparto
  sale del id de la pregunta). Sin voz, las baraja. Cambiar ese reparto deja sin
  clip a las opciones ya grabadas: hay que volver a exportar y grabar.
- Entre un clip y el siguiente la app no añade pausa: la que haya es el silencio
  del propio clip. Conviene recortarlos al grabar y dejar una cola corta.

## Reglas

- El nombre del clip sale del texto **original**: `voz/<huella>.mp3`. Al motor se
  le manda `normalizar(texto)`.
- Español de Latinoamérica. La V es "ve" y la W "doble u"; nunca "uve".
- Una sigla suelta puede expandirse (VM se lee "máquina virtual"); dentro de un
  nombre se deletrea (VM1 se lee "ve eme uno").
- Para comprobar un clip con un reconocedor de voz se comparan
  `clave_de_comparacion(texto)` y `clave_de_comparacion(lo_que_entendió)`: así
  "MFA" y "eme efe a" cuentan como lo mismo.

## Dónde van los clips

La app busca `voz/manifest.json` junto a `index.html`:

```json
{ "clips": ["55bb7aea5cc72b4e"], "formato": "mp3", "voz": "nombre de la voz", "motor": "nombre del motor" }
```

y cada audio en `voz/<huella>.<formato>`.

## Publicar una voz clonada: siempre cifrada

Los clips de una voz clonada son datos personales y este repositorio es público:
**no se suben sin cifrar**. Se publican cifrados con una frase que solo conoce
el dueño de la voz, y cada aparato los abre con esa frase.

```
python cifrar_voz.py <carpeta con los .mp3> <carpeta de salida>
```

- Pide la frase por teclado. Se ve mientras se escribe, para que lo que se
  cifra sea justo lo que se lee (a ciegas, una tecla de más o un teclado en
  otro idioma pasan sin aviso), se confirma con una S y la pantalla se borra
  en ese momento. Con `--oculta` no se muestra y la primera vez se pide dos
  veces. No se guarda en ningún sitio y, a propósito, no se puede pasar por
  parámetro. Mínimo 4 palabras distintas y 20 letras; conviene guardarla en
  un gestor de contraseñas.
- Si quien la va a usar no trabaja con la consola, que el lanzador no abra
  nada más: una ventana que se pone encima tapa la consola donde se escribe.
- Escribe un `<huella>.bin` por clip y un `manifest.json` con el bloque
  `cifrado`. El contenido de la carpeta de salida es lo que se publica.
  La carpeta con los `.mp3` no sale del computador donde se grabaron.
- Lo cifrado no va a `main`: va a la carpeta `voz/` de la rama `voz`, para no
  cargar el historial del código con audio. Al publicar, el flujo de despliegue
  copia esa carpeta al sitio en lugar de `public/voz/`, que solo trae el
  manifiesto vacío para el desarrollo local. Después de cambiar la rama `voz`
  hay que lanzar el despliegue de `main` (a mano o con el siguiente cambio).
- Al ejecutarlo otra vez solo cifra lo nuevo y exige la misma frase, para que
  los aparatos que ya la tienen sigan abriendo. `--nueva-frase` empieza de cero
  (habrá que escribir la frase nueva en cada aparato) y `--limpiar` borra de la
  salida los clips que ya no existen.
- Usa el paquete `cryptography` si está instalado; si no, un AES-GCM propio en
  Python puro (unas décimas de segundo por clip). No descarga nada.

En la app, la frase se escribe una vez por aparato, en Ajustes > Voz del reel.
El aparato guarda la llave (marcada como no extraíble), no la frase; "Olvidar la
frase en este aparato" la borra. Sin la frase, la app se comporta como si no
hubiera clips: lee en silencio.

Formato: la llave AES-256 sale de la frase con PBKDF2-SHA256 (600 000 vueltas,
sal de 16 bytes, ambas en el manifiesto). Cada clip es `nonce de 12 bytes +
AES-GCM`, con la huella como dato asociado: un archivo cambiado de nombre no
abre. El manifiesto lleva una muestra cifrada (`prueba`) para comprobar la frase
sin bajar ningún audio. Los archivos son públicos, así que quien los baje puede
probar frases sin límite: por eso la frase tiene que ser larga.
