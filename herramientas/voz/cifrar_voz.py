#!/usr/bin/env python3
"""Cifra los clips de voz para poder publicarlos.

Los audios de una voz clonada son datos personales. Este programa los deja en
una carpeta que sí se puede publicar: cada clip va cifrado con AES-256-GCM y la
llave sale de una frase que solo conoce su dueño (PBKDF2-SHA256). La app pide la
frase una vez en cada aparato y descifra los clips en memoria.

    python cifrar_voz.py <carpeta con los .mp3> <carpeta de salida>

La frase se pide por teclado y no se guarda en ningún sitio. Se ve mientras se
escribe, para que lo que se cifra sea justo lo que se lee, y se borra de la
pantalla al confirmarla; con --oculta no se muestra y se pide dos veces.
No hay forma de pasarla por la línea de comandos a propósito: quedaría escrita
en el historial de la consola.

Formato de cada archivo de salida, <huella>.bin:
    12 bytes de nonce + audio cifrado + 16 bytes de sello (AES-GCM).
El nombre del clip (su huella) va autenticado: un archivo cambiado de nombre no abre.

Solo biblioteca estándar. Si está instalado el paquete `cryptography` se usa
(es mucho más rápido); si no, hay un AES-GCM propio en Python puro, comprobado
contra los vectores del NIST en pruebas_cifrar.py.
"""
import argparse
import base64
import getpass
import hashlib
import hmac
import json
import os
import re
import sys
import unicodedata

ITERACIONES = 600_000
TEXTO_PRUEBA = b'estudio-voz-v1'
NOMBRE_PRUEBA = b'prueba'
EXT = 'bin'
MIN_PALABRAS = 4
MIN_LETRAS = 20


# --------------------------------------------------------------------------
# AES-256-GCM en Python puro (respaldo cuando no hay `cryptography`)
# --------------------------------------------------------------------------

def _rotl8(x, n):
    return ((x << n) | (x >> (8 - n))) & 0xFF


def _caja_s():
    s = [0] * 256
    p = q = 1
    while True:
        p = (p ^ (p << 1) ^ (0x1B if p & 0x80 else 0)) & 0xFF          # p por 3
        q ^= q << 1
        q ^= q << 2
        q ^= q << 4
        q &= 0xFF
        if q & 0x80:
            q ^= 0x09                                                    # q entre 3
        s[p] = q ^ _rotl8(q, 1) ^ _rotl8(q, 2) ^ _rotl8(q, 3) ^ _rotl8(q, 4) ^ 0x63
        if p == 1:
            break
    s[0] = 0x63
    return s


_S = _caja_s()


def _por2(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1


_T0 = [(_por2(s) << 24) | (s << 16) | (s << 8) | (_por2(s) ^ s) for s in _S]
_T1 = [((t >> 8) | (t << 24)) & 0xFFFFFFFF for t in _T0]
_T2 = [((t >> 16) | (t << 16)) & 0xFFFFFFFF for t in _T0]
_T3 = [((t >> 24) | (t << 8)) & 0xFFFFFFFF for t in _T0]


class AESGCMPuro:
    """Misma interfaz que cryptography...AESGCM: encrypt(nonce, datos, asociados)."""

    def __init__(self, llave):
        if len(llave) != 32:
            raise ValueError('la llave debe medir 32 bytes')
        w = [int.from_bytes(llave[i:i + 4], 'big') for i in range(0, 32, 4)]
        rcon = 1
        for i in range(8, 60):
            t = w[i - 1]
            if i % 8 == 0:
                t = ((t << 8) | (t >> 24)) & 0xFFFFFFFF
                t = (_S[t >> 24] << 24) | (_S[(t >> 16) & 255] << 16) | (_S[(t >> 8) & 255] << 8) | _S[t & 255]
                t ^= rcon << 24
                rcon = _por2(rcon)
            elif i % 8 == 4:
                t = (_S[t >> 24] << 24) | (_S[(t >> 16) & 255] << 16) | (_S[(t >> 8) & 255] << 8) | _S[t & 255]
            w.append(w[i - 8] ^ t)
        self._rk = w
        h = self._bloque(0)
        # Tablas para multiplicar por H en GF(2^128): una por posición de byte.
        self._m = []
        for pos in range(16):
            fila = [0] * 256
            for bit in range(8):
                fila[1 << bit] = self._mult_lenta(1 << (bit + 8 * (15 - pos)), h)
            for b in range(1, 256):
                bajo = b & -b
                if b != bajo:
                    fila[b] = fila[b ^ bajo] ^ fila[bajo]     # la multiplicación es lineal
            self._m.append(fila)

    @staticmethod
    def _mult_lenta(x, y):
        z, v = 0, y
        for i in range(127, -1, -1):
            if (x >> i) & 1:
                z ^= v
            v = (v >> 1) ^ (0xE1 << 120) if v & 1 else v >> 1
        return z

    def _bloque(self, n):
        """Cifra un bloque de 128 bits dado como entero."""
        rk = self._rk
        s0 = (n >> 96) ^ rk[0]
        s1 = ((n >> 64) & 0xFFFFFFFF) ^ rk[1]
        s2 = ((n >> 32) & 0xFFFFFFFF) ^ rk[2]
        s3 = (n & 0xFFFFFFFF) ^ rk[3]
        k = 4
        for _ in range(13):
            t0 = _T0[s0 >> 24] ^ _T1[(s1 >> 16) & 255] ^ _T2[(s2 >> 8) & 255] ^ _T3[s3 & 255] ^ rk[k]
            t1 = _T0[s1 >> 24] ^ _T1[(s2 >> 16) & 255] ^ _T2[(s3 >> 8) & 255] ^ _T3[s0 & 255] ^ rk[k + 1]
            t2 = _T0[s2 >> 24] ^ _T1[(s3 >> 16) & 255] ^ _T2[(s0 >> 8) & 255] ^ _T3[s1 & 255] ^ rk[k + 2]
            t3 = _T0[s3 >> 24] ^ _T1[(s0 >> 16) & 255] ^ _T2[(s1 >> 8) & 255] ^ _T3[s2 & 255] ^ rk[k + 3]
            s0, s1, s2, s3 = t0, t1, t2, t3
            k += 4
        t0 = ((_S[s0 >> 24] << 24) | (_S[(s1 >> 16) & 255] << 16) | (_S[(s2 >> 8) & 255] << 8) | _S[s3 & 255]) ^ rk[k]
        t1 = ((_S[s1 >> 24] << 24) | (_S[(s2 >> 16) & 255] << 16) | (_S[(s3 >> 8) & 255] << 8) | _S[s0 & 255]) ^ rk[k + 1]
        t2 = ((_S[s2 >> 24] << 24) | (_S[(s3 >> 16) & 255] << 16) | (_S[(s0 >> 8) & 255] << 8) | _S[s1 & 255]) ^ rk[k + 2]
        t3 = ((_S[s3 >> 24] << 24) | (_S[(s0 >> 16) & 255] << 16) | (_S[(s1 >> 8) & 255] << 8) | _S[s2 & 255]) ^ rk[k + 3]
        return (t0 << 96) | (t1 << 64) | (t2 << 32) | t3

    def _por_h(self, x):
        m = self._m
        z = 0
        for pos in range(16):
            z ^= m[pos][(x >> (8 * (15 - pos))) & 255]
        return z

    def _ghash(self, asociados, cifrado):
        y = 0
        for datos in (asociados, cifrado):
            for i in range(0, len(datos), 16):
                trozo = datos[i:i + 16]
                y = self._por_h(y ^ int.from_bytes(trozo.ljust(16, b'\0'), 'big'))
        return self._por_h(y ^ ((len(asociados) * 8) << 64) ^ (len(cifrado) * 8))

    def _ctr(self, nonce, datos):
        base = int.from_bytes(nonce, 'big') << 32
        n = (len(datos) + 15) // 16
        flujo = b''.join(self._bloque(base | (2 + i)).to_bytes(16, 'big') for i in range(n))[:len(datos)]
        if not datos:
            return b''
        return (int.from_bytes(datos, 'big') ^ int.from_bytes(flujo, 'big')).to_bytes(len(datos), 'big')

    def _sello(self, nonce, asociados, cifrado):
        j0 = (int.from_bytes(nonce, 'big') << 32) | 1
        return (self._ghash(asociados, cifrado) ^ self._bloque(j0)).to_bytes(16, 'big')

    def encrypt(self, nonce, datos, asociados):
        if len(nonce) != 12:
            raise ValueError('el nonce debe medir 12 bytes')
        asociados = asociados or b''
        cifrado = self._ctr(nonce, datos)
        return cifrado + self._sello(nonce, asociados, cifrado)

    def decrypt(self, nonce, datos, asociados):
        if len(nonce) != 12 or len(datos) < 16:
            raise ValueError('datos cifrados incompletos')
        asociados = asociados or b''
        cifrado, sello = datos[:-16], datos[-16:]
        esperado = self._sello(nonce, asociados, cifrado)
        if not hmac.compare_digest(sello, esperado):
            raise ValueError('el sello no coincide')
        return self._ctr(nonce, cifrado)


def motor_aes(llave, forzar_puro=False):
    """El cifrador: el de `cryptography` si está instalado, o el propio."""
    if not forzar_puro:
        try:
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
            return AESGCM(llave)
        except Exception:
            pass
    return AESGCMPuro(llave)


# --------------------------------------------------------------------------
# Frase, llave y manifiesto
# --------------------------------------------------------------------------

# Los mismos blancos, escritos uno por uno, que en src/lib/cifradoVoz.js: "\s" no
# significa lo mismo en Python que en JavaScript y la llave tiene que salir igual.
_BLANCOS = re.compile('[\t\n\x0b\x0c\r \x1c-\x1f\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+')


def normalizar_frase(frase):
    """La frase tal como cuenta (igual que en la app): NFKC y un solo espacio entre palabras.

    Mayúsculas y tildes sí cuentan.
    """
    return _BLANCOS.sub(' ', unicodedata.normalize('NFKC', str(frase))).strip(' ')


def frase_floja(frase):
    """Devuelve por qué la frase no sirve, o None si sirve."""
    f = normalizar_frase(frase)
    if len(f) < MIN_LETRAS or len(f.split(' ')) < MIN_PALABRAS:
        return (f'La frase tiene que tener al menos {MIN_PALABRAS} palabras y {MIN_LETRAS} letras. '
                'Los audios cifrados son públicos: quien los baje puede probar frases sin límite.')
    if len(set(f.lower().split(' '))) < MIN_PALABRAS:
        return 'Usa palabras distintas entre sí.'
    return None


def derivar_llave(frase, sal, iteraciones=ITERACIONES):
    return hashlib.pbkdf2_hmac('sha256', normalizar_frase(frase).encode('utf-8'), sal, iteraciones, 32)


def _b64(b):
    return base64.b64encode(b).decode('ascii')


def bloque_cifrado(llave, sal, iteraciones=ITERACIONES, azar=os.urandom, forzar_puro=False):
    nonce = azar(12)
    prueba = nonce + motor_aes(llave, forzar_puro).encrypt(nonce, TEXTO_PRUEBA, NOMBRE_PRUEBA)
    return {'alg': 'AES-GCM', 'kdf': 'PBKDF2-SHA256', 'iteraciones': iteraciones,
            'sal': _b64(sal), 'prueba': _b64(prueba), 'ext': EXT}


def llave_abre(llave, cifrado, forzar_puro=False):
    try:
        crudo = base64.b64decode(cifrado['prueba'])
        return motor_aes(llave, forzar_puro).decrypt(crudo[:12], crudo[12:], NOMBRE_PRUEBA) == TEXTO_PRUEBA
    except Exception:
        return False


def cifrar_clip(aes, datos, huella, azar=os.urandom):
    nonce = azar(12)
    return nonce + aes.encrypt(nonce, datos, huella.encode('ascii'))


def descifrar_clip(aes, datos, huella):
    return aes.decrypt(datos[:12], datos[12:], huella.encode('ascii'))


RE_HUELLA = re.compile(r'^[0-9a-f]{16}$')


def _leer_json(ruta):
    try:
        with open(ruta, encoding='utf-8') as f:
            dato = json.load(f)
        return dato if isinstance(dato, dict) else {}
    except Exception:
        return {}


def _cifrado_previo(destino):
    """El bloque `cifrado` del manifiesto que ya hay en destino, o None si allí no hay nada cifrado."""
    previo = _leer_json(os.path.join(destino, 'manifest.json')).get('cifrado')
    return previo if isinstance(previo, dict) and previo.get('sal') and previo.get('prueba') else None


def frase_de_antes(destino, frase, forzar_puro=False):
    """True si `frase` abre lo que ya está cifrado en destino (o si allí no hay nada cifrado)."""
    previo = _cifrado_previo(destino)
    if not previo:
        return True
    try:
        llave = derivar_llave(frase, base64.b64decode(previo['sal']), int(previo.get('iteraciones') or ITERACIONES))
    except Exception:
        return False
    return llave_abre(llave, previo, forzar_puro)


def cifrar_carpeta(origen, destino, frase, formato=None, voz=None, motor=None, todo=False,
                   limpiar=False, nueva_frase=False, azar=os.urandom, forzar_puro=False, avisar=None):
    """Cifra origen/<huella>.<formato> en destino/<huella>.bin y escribe destino/manifest.json.

    Si origen trae su propio manifest.json (el del grabador), de ahí salen el
    formato, el nombre de la voz y del motor, y la lista de clips que valen.
    Si destino ya tiene clips cifrados, la frase tiene que ser la misma (así los
    aparatos que ya la tienen siguen abriendo), salvo que se pida `nueva_frase`.
    Devuelve un resumen: {'clips', 'nuevos', 'sin_cambios', 'borrados', 'motor'}.
    """
    floja = frase_floja(frase)
    if floja:
        raise ValueError(floja)
    if os.path.abspath(origen) == os.path.abspath(destino):
        raise ValueError('La carpeta de salida tiene que ser distinta de la de los audios sin cifrar.')
    fuente = _leer_json(os.path.join(origen, 'manifest.json'))
    formato = formato or fuente.get('formato') or 'mp3'
    voz = voz or fuente.get('voz')
    motor = motor or fuente.get('motor')
    os.makedirs(destino, exist_ok=True)
    ruta_manifiesto = os.path.join(destino, 'manifest.json')
    previo = _cifrado_previo(destino)
    if previo and not nueva_frase:
        sal = base64.b64decode(previo['sal'])
        llave = derivar_llave(frase, sal, int(previo.get('iteraciones') or ITERACIONES))
        if not llave_abre(llave, previo, forzar_puro):
            raise ValueError('Esa frase no es la de los audios que ya están cifrados en la carpeta de salida. '
                             'Si quieres cambiar de frase, vuelve a cifrar todo con --nueva-frase.')
        cifrado = previo
    else:
        sal = azar(16)
        llave = derivar_llave(frase, sal)
        cifrado = bloque_cifrado(llave, sal, azar=azar, forzar_puro=forzar_puro)
        todo = True
    aes = motor_aes(llave, forzar_puro)

    huellas = sorted(n[:-len(formato) - 1] for n in os.listdir(origen)
                     if n.endswith('.' + formato) and RE_HUELLA.match(n[:-len(formato) - 1]))
    if isinstance(fuente.get('clips'), list):
        validos = set(fuente['clips'])
        huellas = [h for h in huellas if h in validos]
    nuevos = iguales = 0
    for i, h in enumerate(huellas):
        claro = os.path.join(origen, f'{h}.{formato}')
        salida = os.path.join(destino, f'{h}.{EXT}')
        if not todo and os.path.exists(salida) and os.path.getmtime(salida) >= os.path.getmtime(claro):
            iguales += 1
            continue
        with open(claro, 'rb') as f:
            datos = f.read()
        tmp = salida + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(cifrar_clip(aes, datos, h, azar))
        os.replace(tmp, salida)
        nuevos += 1
        if avisar and (nuevos % 100 == 0):
            avisar(i + 1, len(huellas))
    borrados = 0
    if limpiar:
        vivos = set(huellas)
        for n in os.listdir(destino):
            if n.endswith('.' + EXT) and n[:-len(EXT) - 1] not in vivos:
                os.remove(os.path.join(destino, n))
                borrados += 1
    manifiesto = {'clips': huellas, 'formato': formato, 'voz': voz, 'motor': motor, 'cifrado': cifrado}
    tmp = ruta_manifiesto + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump({k: v for k, v in manifiesto.items() if v is not None}, f, ensure_ascii=False,
                  separators=(',', ':'))
        f.write('\n')
    os.replace(tmp, ruta_manifiesto)
    return {'clips': len(huellas), 'nuevos': nuevos, 'sin_cambios': iguales, 'borrados': borrados,
            'motor': type(aes).__name__}


def _borrar_pantalla():
    """Quita de la consola lo escrito hasta ahora (la frase, cuando se pidió a la vista)."""
    if sys.stdout.isatty():
        os.system('cls' if os.name == 'nt' else 'clear')


def _si_o_no(pregunta, leer):
    """Solo vale una S o una N: un Enter de más no cuenta como sí."""
    while True:
        r = leer(pregunta).strip().lower()[:1]
        if r in ('s', 'n'):
            return r == 's'


def pedir_frase(confirmar, oculta=False, leer=None, borrar=None):
    """Pide la frase por teclado hasta tener una que sirva.

    A la vista (lo normal): lo que se lee en pantalla es lo que se cifra, así que una
    tecla de más o un teclado en otro idioma no pasan sin aviso, y la pantalla se
    borra en cuanto se confirma. Oculta: no se muestra y la primera vez se escribe
    dos veces. `confirmar` es False cuando ya hay clips cifrados: ahí la que vale
    es la frase de antes y eso lo comprueba quien llama.
    """
    leer = leer or input
    borrar = borrar or _borrar_pantalla
    while True:
        if oculta:
            frase = getpass.getpass('Tu frase (no se ve al escribir): ')
        else:
            frase = leer('Escribe aquí tu frase y presiona Enter: ')
        floja = frase_floja(frase)
        if floja:
            print(floja)
            continue
        if oculta:
            if not confirmar or getpass.getpass('Otra vez, para confirmar: ') == frase:
                return frase
            print('No coinciden. Empecemos de nuevo.')
            continue
        bien = True
        if confirmar:
            print()
            print('Léela arriba y guárdala ahora en tu gestor de contraseñas: así mismo te la pedirá la app.')
            bien = _si_o_no('¿Quedó bien escrita? Escribe S y Enter para cifrar, o N y Enter para corregirla: ', leer)
        borrar()
        if bien:
            return frase
        print('Vamos de nuevo.')


def main(argv=None):
    p = argparse.ArgumentParser(description='Cifra los clips de voz con una frase para poder publicarlos.')
    p.add_argument('origen', help='carpeta con los clips <huella>.mp3')
    p.add_argument('destino', help='carpeta de salida (lo que se publica en voz/)')
    p.add_argument('--formato', default=None, help='extensión de los clips (por defecto, mp3)')
    p.add_argument('--voz', default=None, help='nombre de la voz, para el manifiesto')
    p.add_argument('--motor', default=None, help='nombre del motor, para el manifiesto')
    p.add_argument('--todo', action='store_true', help='vuelve a cifrar también lo que no cambió')
    p.add_argument('--limpiar', action='store_true', help='borra de la salida los clips que ya no existen')
    p.add_argument('--nueva-frase', action='store_true', help='empieza de cero con otra frase')
    p.add_argument('--oculta', action='store_true',
                   help='no muestra la frase mientras se escribe (la primera vez se pide dos veces)')
    a = p.parse_args(argv)
    if not os.path.isdir(a.origen):
        print(f'No encuentro la carpeta {a.origen}')
        return 2
    ya = _cifrado_previo(a.destino) is not None and not a.nueva_frase
    print('Los audios se cifran con una frase que solo tú conoces. La app te la pedirá una vez en cada aparato.')
    if ya:
        print('Escribe la misma frase de la otra vez.')
    else:
        print(f'Mínimo {MIN_PALABRAS} palabras distintas y {MIN_LETRAS} letras; las mayúsculas y las tildes cuentan.')
        print('Guárdala en tu gestor de contraseñas: si se pierde, hay que volver a cifrar.')
    if not a.oculta:
        print('Se ve mientras la escribes y se borra de la pantalla en cuanto queda lista.')
    print()
    try:
        while True:
            frase = pedir_frase(confirmar=not ya, oculta=a.oculta)
            if not ya or frase_de_antes(a.destino, frase):
                break
            print('Esa no es la frase con la que se cifró la otra vez (mayúsculas y tildes cuentan). Prueba de nuevo.')
            print('Si se perdió, hay que volver a cifrar todo con --nueva-frase.')
    except (EOFError, KeyboardInterrupt):
        print()
        print('No se escribió ninguna frase: no se cifró nada.')
        return 1
    print('Frase recibida. Cifrando: el avance sale de 100 en 100 clips...')
    try:
        r = cifrar_carpeta(a.origen, a.destino, frase, formato=a.formato, voz=a.voz, motor=a.motor, todo=a.todo,
                           limpiar=a.limpiar, nueva_frase=a.nueva_frase,
                           avisar=lambda i, n: print(f'  {i} de {n}...'))
    except ValueError as e:
        print(e)
        return 1
    finally:
        frase = None
    print(f"Listo: {r['clips']} clips en {a.destino} ({r['nuevos']} cifrados ahora, {r['sin_cambios']} sin cambios"
          + (f", {r['borrados']} borrados" if r['borrados'] else '') + ').')
    return 0


if __name__ == '__main__':
    sys.exit(main())
