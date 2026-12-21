// La voz grabada, cifrada. Los audios de una voz clonada son datos personales
// y el sitio es público: se publican cifrados y cada aparato los abre con una
// frase. Lo que estas pruebas protegen:
//  1. Lo que cifra herramientas/voz/cifrar_voz.py (Python) lo abre el navegador
//     (WebCrypto). La muestra de tests/fixtures/voz-cifrada la generó ese programa.
//  2. Sin la frase no suena nada y la app sigue su ritmo, en silencio.
//  3. La frase se escribe una vez por aparato; lo que se guarda es la llave.
//  4. Con la red colgada o un archivo dañado, el reel no se queda parado.
// La frase de la muestra es de prueba: no protege nada.
import { readFileSync } from 'node:fs'
import { resolveObjectURL } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { derivarLlave, descifrarClip, llaveAbre, normalizarFrase } from '../src/lib/cifradoVoz.js'
import { huella } from '../src/lib/voz.js'

const CARPETA = new URL('./fixtures/voz-cifrada/', import.meta.url)
const leer = (nombre) => new Uint8Array(readFileSync(new URL(nombre, CARPETA)))
const MANIFIESTO = JSON.parse(readFileSync(new URL('manifest.json', CARPETA), 'utf8'))
const FRASE = readFileSync(new URL('frase-de-prueba.txt', CARPETA), 'utf8')
const CON_CLIP = '¡Correcto!'
const OTRO_CLIP = 'La respuesta era:'
const SIN_CLIP = 'Texto que nadie grabó.'

describe('la frase', () => {
  it('espacios de más y forma Unicode no cuentan; mayúsculas y tildes sí', () => {
    const base = normalizarFrase(FRASE)
    expect(base).toBe(FRASE)
    for (const variante of [`  ${FRASE} `, FRASE.replace(/ /g, '   '), FRASE.replace(/ /g, '\t'), FRASE.replace(/ /g, '\u00a0'), FRASE.normalize('NFD')])
      expect(normalizarFrase(variante), JSON.stringify(variante)).toBe(base)
    expect(normalizarFrase(FRASE.toUpperCase())).not.toBe(base)
    expect(normalizarFrase(FRASE.replace('á', 'a'))).not.toBe(base)
    expect(normalizarFrase(null)).toBe('')
  })
})

describe('lo que cifra el programa de Python lo abre el navegador', () => {
  it('la frase buena abre la muestra y cada clip sale idéntico al original', async () => {
    const llave = await derivarLlave(FRASE, MANIFIESTO.cifrado)
    expect(await llaveAbre(llave, MANIFIESTO.cifrado)).toBe(true)
    expect(MANIFIESTO.clips).toHaveLength(3)
    for (const h of MANIFIESTO.clips) {
      const claro = new Uint8Array(await descifrarClip(llave, leer(`${h}.bin`), h))
      expect(Buffer.from(claro).equals(Buffer.from(leer(`claro/${h}.wav`))), h).toBe(true)
    }
  })

  it('la llave no se puede sacar del navegador', async () => {
    const llave = await derivarLlave(FRASE, MANIFIESTO.cifrado)
    expect(llave.extractable).toBe(false)
    expect(llave.usages).toEqual(['decrypt'])
    await expect(crypto.subtle.exportKey('raw', llave)).rejects.toThrow()
  })

  it('otra frase no abre nada', async () => {
    const llave = await derivarLlave(`${FRASE}.`, MANIFIESTO.cifrado)
    expect(await llaveAbre(llave, MANIFIESTO.cifrado)).toBe(false)
    const h = MANIFIESTO.clips[0]
    await expect(descifrarClip(llave, leer(`${h}.bin`), h)).rejects.toThrow()
  })

  it('un clip cambiado de nombre, recortado o con un bit cambiado no abre', async () => {
    const llave = await derivarLlave(FRASE, MANIFIESTO.cifrado)
    const [a, b] = MANIFIESTO.clips
    await expect(descifrarClip(llave, leer(`${a}.bin`), b)).rejects.toThrow()
    const roto = leer(`${a}.bin`)
    roto[100] ^= 1
    await expect(descifrarClip(llave, roto, a)).rejects.toThrow()
    await expect(descifrarClip(llave, leer(`${a}.bin`).subarray(0, 20), a)).rejects.toThrow()
  })

  it('los archivos publicados no dejan ver el audio', () => {
    for (const h of MANIFIESTO.clips) {
      const cifrado = Buffer.from(leer(`${h}.bin`))
      expect(cifrado.includes(Buffer.from('RIFF'))).toBe(false)
      expect(cifrado.includes(Buffer.from(leer(`claro/${h}.wav`)).subarray(44, 76))).toBe(false)
    }
  })
})

// ------------------------------------------------------------------------
// El reproductor entero, con un navegador de mentira.
// ------------------------------------------------------------------------

/** Un IndexedDB mínimo: lo justo para guardar y leer la llave entre visitas. */
function baseDeDatosFalsa(datos = new Map()) {
  const peticion = (fn) => {
    const p = {}
    queueMicrotask(() => {
      p.result = fn()
    })
    return p
  }
  const bd = {
    createObjectStore() {},
    close() {},
    transaction() {
      const tx = {
        objectStore: () => ({
          get: (k) => peticion(() => datos.get(k)),
          put: (valor, k) => peticion(() => datos.set(k, valor) && undefined),
          delete: (k) => peticion(() => datos.delete(k) && undefined),
        }),
      }
      setTimeout(() => tx.oncomplete?.(), 0)
      return tx
    },
  }
  return {
    datos,
    open() {
      const p = { result: bd }
      setTimeout(() => {
        p.onupgradeneeded?.()
        p.onsuccess?.()
      }, 0)
      return p
    },
  }
}

function navegadorFalso({ manifiesto = MANIFIESTO, guardado = null, clipColgado = false, clipRoto = false, clipFalta = false } = {}) {
  const audios = []
  const pedidos = []
  globalThis.fetch = async (url, { signal } = {}) => {
    pedidos.push(url)
    if (url === './voz/manifest.json') return { ok: true, json: async () => manifiesto }
    const m = /^\.\/voz\/([0-9a-f]{16})\.bin$/.exec(url)
    if (!m || clipFalta) return { ok: false, status: 404 }
    if (clipColgado) return new Promise((_, mal) => signal?.addEventListener('abort', () => mal(new Error('abortado'))))
    const datos = leer(`${m[1]}.bin`)
    if (clipRoto) datos[50] ^= 1
    return { ok: true, arrayBuffer: async () => datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength) }
  }
  globalThis.Audio = class {
    constructor() {
      audios.push(this)
      this.fuentes = []
    }
    set src(x) {
      this.fuentes.push(x)
    }
    play() {
      const mia = this.fuentes.length
      // Como un <audio> de verdad: si cambian la fuente antes de acabar, no avisa del final.
      setTimeout(() => this.fuentes.length === mia && this.onended?.(), 1)
      return Promise.resolve()
    }
    pause() {}
  }
  if (guardado) globalThis.indexedDB = baseDeDatosFalsa(guardado)
  return { audios, pedidos }
}

async function decir(voz, unidades) {
  const orden = []
  await new Promise((ok) => voz.decir(unidades, { alCambiar: (i) => orden.push(i), alTerminar: ok }))
  return orden
}

/** Lo que sonó de verdad: las fuentes del <audio> sin el instante de silencio que lo desbloquea. */
const sonaron = (nav) => (nav.audios[0]?.fuentes ?? []).filter((f) => !f.startsWith('data:'))

async function contenido(direccion) {
  const blob = resolveObjectURL(direccion)
  return { tipo: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) }
}

describe('reproductor con clips cifrados', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => {
    for (const k of ['fetch', 'Audio', 'indexedDB']) delete globalThis[k]
  })

  it('sin la frase: no suena nada, no se baja ningún audio y el reel sigue su ritmo', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    await voz.iniciar()
    expect(voz.info()).toMatchObject({ nClips: 3, cifrado: true, abierta: false, puedeAbrir: true, clipsDe: 'voz de prueba' })
    expect(voz.puedeDecir(CON_CLIP)).toBe(false)
    const orden = await decir(voz, [CON_CLIP, SIN_CLIP])
    expect(orden).toEqual([0, 1, -1])
    expect(nav.audios).toEqual([])
    expect(nav.pedidos).toEqual(['./voz/manifest.json'])
  })

  it('con una frase equivocada sigue cerrada', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    expect(await voz.abrirConFrase('una frase que no es la buena')).toEqual({ ok: false, motivo: 'frase' })
    expect(voz.info().abierta).toBe(false)
    await decir(voz, [CON_CLIP])
    expect(nav.audios).toEqual([])
  })

  it('con la frase buena suena el clip descifrado, y lo que no tiene clip va en silencio', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    const avisos = []
    voz.suscribir(() => avisos.push(voz.info().abierta))
    expect(await voz.abrirConFrase(`  ${FRASE}  `)).toMatchObject({ ok: true })
    expect(avisos.at(-1)).toBe(true)
    expect(voz.info()).toMatchObject({ cifrado: true, abierta: true })
    expect(voz.puedeDecir(CON_CLIP)).toBe(true)
    expect(voz.puedeDecir(SIN_CLIP)).toBe(false)
    const orden = await decir(voz, [CON_CLIP, SIN_CLIP, OTRO_CLIP])
    expect(orden).toEqual([0, 1, 2, -1])
    expect(nav.audios).toHaveLength(1) // un solo <audio>, el que se desbloqueó con el toque
    const fuentes = sonaron(nav)
    expect(fuentes).toHaveLength(2)
    for (const [i, texto] of [CON_CLIP, OTRO_CLIP].entries()) {
      expect(fuentes[i]).toMatch(/^blob:/)
      const { tipo, bytes } = await contenido(fuentes[i])
      expect(tipo).toBe('audio/wav')
      expect(bytes.equals(Buffer.from(leer(`claro/${huella(texto)}.wav`))), texto).toBe(true)
    }
  })

  it('el primer sonido es un instante de silencio en el mismo <audio> (iPhone exige que salga del toque)', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)
    await decir(voz, [CON_CLIP])
    await decir(voz, [OTRO_CLIP])
    const fuentes = nav.audios[0].fuentes
    expect(fuentes[0]).toMatch(/^data:audio\/wav;base64,/)
    expect(fuentes.filter((f) => f.startsWith('data:'))).toHaveLength(1) // solo la primera vez
    expect(sonaron(nav)).toHaveLength(2)
  })

  it('un clip ya abierto no se vuelve a bajar', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)
    await decir(voz, [CON_CLIP])
    await decir(voz, [CON_CLIP])
    expect(nav.pedidos.filter((u) => u.endsWith(`${huella(CON_CLIP)}.bin`))).toHaveLength(1)
    const fuentes = sonaron(nav)
    expect(fuentes).toHaveLength(2)
    expect(fuentes[0]).toBe(fuentes[1])
  })

  it('la frase se escribe una vez: en la siguiente visita el aparato ya tiene la llave', async () => {
    const guardado = new Map()
    navegadorFalso({ guardado })
    let { voz } = await import('../src/lib/voz.js')
    expect(await voz.abrirConFrase(FRASE)).toEqual({ ok: true, recordada: true })
    // Lo guardado es la llave (que no se puede leer), no la frase.
    const registro = guardado.get('voz')
    expect(Object.keys(registro).sort()).toEqual(['llave', 'sal'])
    expect(registro.llave.extractable).toBe(false)
    expect(JSON.stringify([...guardado])).not.toContain('prueba')

    vi.resetModules()
    const nav = navegadorFalso({ guardado })
    ;({ voz } = await import('../src/lib/voz.js'))
    await voz.iniciar()
    expect(voz.info().abierta).toBe(true)
    await decir(voz, [CON_CLIP])
    expect(sonaron(nav)).toHaveLength(1)
  })

  it('"olvidar la frase" la borra del aparato y deja de sonar', async () => {
    const guardado = new Map()
    navegadorFalso({ guardado })
    let { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)
    expect(await voz.olvidarFrase()).toBe(true)
    expect(voz.info().abierta).toBe(false)
    expect(guardado.size).toBe(0)

    vi.resetModules()
    const nav = navegadorFalso({ guardado })
    ;({ voz } = await import('../src/lib/voz.js'))
    await decir(voz, [CON_CLIP])
    expect(voz.info().abierta).toBe(false)
    expect(nav.audios).toEqual([])
  })

  it('si los audios se vuelven a cifrar con otra frase, la llave guardada ya no vale y se pide de nuevo', async () => {
    const guardado = new Map()
    navegadorFalso({ guardado })
    let { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)

    vi.resetModules()
    navegadorFalso({ guardado, manifiesto: { ...MANIFIESTO, cifrado: { ...MANIFIESTO.cifrado, sal: 'AAAAAAAAAAAAAAAAAAAAAA==' } } })
    ;({ voz } = await import('../src/lib/voz.js'))
    await voz.iniciar()
    expect(voz.info()).toMatchObject({ cifrado: true, abierta: false })
  })

  it('un archivo dañado o que falta no cuelga nada: ese texto va en silencio', async () => {
    for (const fallo of [{ clipRoto: true }, { clipFalta: true }]) {
      vi.resetModules()
      const nav = navegadorFalso(fallo)
      const { voz } = await import('../src/lib/voz.js')
      await voz.abrirConFrase(FRASE)
      const orden = await decir(voz, [CON_CLIP, SIN_CLIP])
      expect(orden).toEqual([0, 1, -1])
      expect(sonaron(nav)).toEqual([])
    }
  })

  it('con la red colgada espera un poco, sigue en silencio y no vuelve a esperar por cada clip', async () => {
    const nav = navegadorFalso({ clipColgado: true })
    const { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)
    const t0 = Date.now()
    const orden = await decir(voz, [CON_CLIP, OTRO_CLIP])
    const tardo = Date.now() - t0
    expect(orden).toEqual([0, 1, -1])
    expect(sonaron(nav)).toEqual([])
    expect(tardo).toBeGreaterThan(5000)
    expect(tardo).toBeLessThan(8000) // una sola espera, no una por clip
    const t1 = Date.now()
    await decir(voz, [CON_CLIP, OTRO_CLIP])
    expect(Date.now() - t1).toBeLessThan(500)
  }, 12000)

  it('callar mientras se baja un clip lo cancela: no suena después', async () => {
    const nav = navegadorFalso()
    const { voz } = await import('../src/lib/voz.js')
    await voz.abrirConFrase(FRASE)
    voz.decir([CON_CLIP])
    voz.callar()
    await new Promise((ok) => setTimeout(ok, 50))
    expect(sonaron(nav)).toEqual([])
    expect(voz.hablando).toBe(false)
  })

  it('un cifrado que esta versión no entiende: mejor callar que tocar ruido', async () => {
    const nav = navegadorFalso({ manifiesto: { ...MANIFIESTO, cifrado: { ...MANIFIESTO.cifrado, alg: 'OTRO' } } })
    const { voz } = await import('../src/lib/voz.js')
    await voz.iniciar()
    expect(voz.info()).toMatchObject({ nClips: 0, cifrado: false })
    await decir(voz, [CON_CLIP])
    expect(nav.audios).toEqual([])
  })

  it('sin cifrado en el manifiesto todo sigue como antes: ni frase ni silencio previo', async () => {
    const nav = navegadorFalso({ manifiesto: { clips: MANIFIESTO.clips, formato: 'mp3', voz: 'voz de prueba' } })
    const { voz } = await import('../src/lib/voz.js')
    await voz.iniciar()
    expect(voz.info()).toMatchObject({ nClips: 3, cifrado: false, abierta: false })
    expect(await voz.abrirConFrase(FRASE)).toEqual({ ok: false, motivo: 'sin-cifrado' })
    await decir(voz, [CON_CLIP])
    expect(nav.audios[0].fuentes).toEqual([`./voz/${huella(CON_CLIP)}.mp3`])
  })
})
