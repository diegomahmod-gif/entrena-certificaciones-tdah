# Voz clonada: de los textos de la app a los clips de audio

La app lee en voz alta las preguntas y las opciones del modo Reel. Si existe un
clip grabado para un texto, lo reproduce; si no, usa una voz del navegador en
español de Latinoamérica; si tampoco hay, calla y avisa. Aquí está lo necesario
para grabar esos clips con el motor de voz, que corre fuera de este repositorio.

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

y cada audio en `voz/<huella>.<formato>`. Los clips de una voz clonada son datos
personales: no se suben a este repositorio público sin que su dueño lo decida.
