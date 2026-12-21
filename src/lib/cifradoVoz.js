// Clips de voz CIFRADOS. Los audios de una voz clonada son datos personales y
// el sitio es público, así que se publican cifrados (herramientas/voz/cifrar_voz.py)
// y cada aparato los abre con una frase que solo conoce su dueño.
//
//  - La llave sale de la frase con PBKDF2-SHA256 (sal e iteraciones vienen en
//    voz/manifest.json). Cada clip es: 12 bytes de nonce + AES-256-GCM. El
//    nombre del clip va sellado dentro: un archivo cambiado de nombre no abre.
//  - La frase no se guarda. Se guarda la llave, marcada como "no extraíble": el
//    navegador la usa para descifrar pero no deja leerla ni copiarla.
//  - Todo pasa en el aparato: la frase y los audios abiertos no salen de él.

const TEXTO_PRUEBA = 'estudio-voz-v1'
const NOMBRE_PRUEBA = 'prueba'

// Los mismos blancos, escritos uno por uno, que en cifrar_voz.py: "\s" no
// significa lo mismo en JavaScript que en Python y la llave tiene que salir igual.
const BLANCOS = /[\t\n\v\f\r \u001c-\u001f\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/g

/** La frase tal como cuenta: NFKC y un solo espacio entre palabras. Mayúsculas y tildes sí cuentan. */
export function normalizarFrase(frase) {
  return String(frase ?? '')
    .normalize('NFKC')
    .replace(BLANCOS, ' ')
    .replace(/^ | $/g, '')
}

/** ¿Puede este navegador descifrar? (WebCrypto solo existe en páginas seguras: https o localhost) */
export function hayCripto() {
  return !!globalThis.crypto?.subtle
}

/** ¿Es un bloque "cifrado" de manifiesto que esta versión entiende? */
export function cifradoValido(c) {
  return (
    !!c &&
    c.alg === 'AES-GCM' &&
    c.kdf === 'PBKDF2-SHA256' &&
    Number.isInteger(c.iteraciones) &&
    c.iteraciones > 0 &&
    typeof c.sal === 'string' &&
    typeof c.prueba === 'string'
  )
}

function deBase64(texto) {
  const crudo = atob(texto)
  const bytes = new Uint8Array(crudo.length)
  for (let i = 0; i < crudo.length; i++) bytes[i] = crudo.charCodeAt(i)
  return bytes
}

/** Saca la llave de la frase. Tarda (a propósito): alrededor de un segundo. */
export async function derivarLlave(frase, cifrado) {
  const sub = globalThis.crypto.subtle
  const material = await sub.importKey('raw', new TextEncoder().encode(normalizarFrase(frase)), 'PBKDF2', false, ['deriveKey'])
  return sub.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: deBase64(cifrado.sal), iterations: cifrado.iteraciones },
    material,
    { name: 'AES-GCM', length: 256 },
    false, // no extraíble
    ['decrypt'],
  )
}

async function abrir(llave, crudo, nombre) {
  const datos = crudo instanceof Uint8Array ? crudo : new Uint8Array(crudo)
  if (datos.length < 28) throw new Error('clip incompleto')
  return globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: datos.subarray(0, 12), additionalData: new TextEncoder().encode(nombre), tagLength: 128 },
    llave,
    datos.subarray(12),
  )
}

/** ¿Esta llave es la de estos clips? Se comprueba con la muestra del manifiesto, sin bajar ningún audio. */
export async function llaveAbre(llave, cifrado) {
  try {
    return new TextDecoder().decode(await abrir(llave, deBase64(cifrado.prueba), NOMBRE_PRUEBA)) === TEXTO_PRUEBA
  } catch {
    return false
  }
}

/** Abre un clip. Falla si la llave no es la suya, si el archivo está dañado o si no es el clip `huella`. */
export function descifrarClip(llave, crudo, huella) {
  return abrir(llave, crudo, huella)
}

// ------------------------------------------------------------------------
// La llave, guardada en este aparato (IndexedDB sabe guardar llaves no extraíbles).
// ------------------------------------------------------------------------

const BD = 'estudio-voz'
const ALMACEN = 'llaves'
const CLAVE = 'voz'

// Respaldo si no hay IndexedDB (algunos modos privados): la llave dura lo que dure la pestaña.
let enMemoria = null

function operar(modo, fn) {
  return new Promise((ok, mal) => {
    const abierta = indexedDB.open(BD, 1)
    abierta.onupgradeneeded = () => abierta.result.createObjectStore(ALMACEN)
    abierta.onerror = () => mal(abierta.error)
    abierta.onblocked = () => mal(new Error('base de datos ocupada'))
    abierta.onsuccess = () => {
      const bd = abierta.result
      try {
        const tx = bd.transaction(ALMACEN, modo)
        const peticion = fn(tx.objectStore(ALMACEN))
        tx.oncomplete = () => {
          bd.close()
          ok(peticion?.result ?? null)
        }
        tx.onerror = tx.onabort = () => {
          bd.close()
          mal(tx.error)
        }
      } catch (e) {
        bd.close()
        mal(e)
      }
    }
  })
}

const hayBD = () => typeof indexedDB !== 'undefined'

export const almacen = {
  /** Lo guardado: { llave, sal } o null. */
  async leer() {
    if (!hayBD()) return enMemoria
    try {
      return (await operar('readonly', (s) => s.get(CLAVE))) ?? enMemoria
    } catch {
      return enMemoria
    }
  },
  /** Guarda la llave. Devuelve si quedará para la próxima visita. */
  async guardar(registro) {
    enMemoria = registro
    if (!hayBD()) return false
    try {
      await operar('readwrite', (s) => s.put(registro, CLAVE))
      return true
    } catch {
      return false
    }
  },
  /** Borra la llave de este aparato. Devuelve false si no se pudo borrar del todo. */
  async borrar() {
    enMemoria = null
    if (!hayBD()) return true
    try {
      await operar('readwrite', (s) => s.delete(CLAVE))
      return true
    } catch {
      return false
    }
  },
}
