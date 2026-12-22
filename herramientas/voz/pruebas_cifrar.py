# -*- coding: utf-8 -*-
"""Pruebas de cifrar_voz.py. Solo biblioteca estándar.

Uso:  python pruebas_cifrar.py

Las frases que aparecen aquí son de prueba: no protegen nada.
"""
import base64
import contextlib
import io
import json
import os
import tempfile
import unicodedata
import unittest
from pathlib import Path
from unittest import mock

import cifrar_voz as C

AQUI = Path(__file__).parent
FRASE = 'frase de prueba para las pruebas automáticas'
OTRA = 'otra frase distinta que tampoco protege nada'

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM as AESGCM_REF
except Exception:                                   # pragma: no cover
    AESGCM_REF = None


def h(x):
    return bytes.fromhex(x)


class Teclado:
    """Lo que alguien escribiría en la consola, línea por línea. Al acabarse, se cierra."""

    def __init__(self, *lineas):
        self.lineas = list(lineas)
        self.preguntas = []
        self.borrados = 0

    def leer(self, pregunta=''):
        self.preguntas.append(pregunta)
        if not self.lineas:
            raise EOFError
        return self.lineas.pop(0)

    def borrar(self):
        self.borrados += 1


def callado(fn, *a, **kw):
    """Ejecuta fn y devuelve (resultado, lo que escribió en pantalla)."""
    salida = io.StringIO()
    with contextlib.redirect_stdout(salida):
        r = fn(*a, **kw)
    return r, salida.getvalue()


class AESPuro(unittest.TestCase):
    def test_caja_s(self):
        self.assertEqual([C._S[0x00], C._S[0x01], C._S[0x53], C._S[0xFF]], [0x63, 0x7C, 0xED, 0x16])
        self.assertEqual(sorted(C._S), list(range(256)))

    def test_bloque_fips197(self):
        """FIPS-197, apéndice C.3 (AES-256)."""
        aes = C.AESGCMPuro(h('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'))
        cifrado = aes._bloque(int('00112233445566778899aabbccddeeff', 16))
        self.assertEqual(f'{cifrado:032x}', '8ea2b7ca516745bfeafc49904b496089')

    # Casos 13 a 16 de la especificación de GCM (McGrew y Viega), los de llave de 256 bits.
    K0 = '00' * 32
    K1 = 'feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308'
    P = ('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72'
         '1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255')
    VECTORES = [
        (K0, '00' * 12, '', '', '', '530f8afbc74536b9a963b4f1c4cb738b'),
        (K0, '00' * 12, '00' * 16, '', 'cea7403d4d606b6e074ec5d3baf39d18', 'd0d1c8a799996bf0265b98b5d48ab919'),
        (K1, 'cafebabefacedbaddecaf888', P, '',
         '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa'
         '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662898015ad',
         'b094dac5d93471bdec1a502270e3cc6c'),
        (K1, 'cafebabefacedbaddecaf888', P[:120], 'feedfacedeadbeeffeedfacedeadbeefabaddad2',
         '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa'
         '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662',
         '76fc6ece0f4e1768cddf8853bb2d551b'),
    ]

    def test_vectores_gcm(self):
        for llave, nonce, claro, asociados, cifrado, sello in self.VECTORES:
            aes = C.AESGCMPuro(h(llave))
            self.assertEqual(aes.encrypt(h(nonce), h(claro), h(asociados)).hex(), cifrado + sello)
            self.assertEqual(aes.decrypt(h(nonce), h(cifrado + sello), h(asociados)), h(claro))

    def test_un_bit_cambiado_no_abre(self):
        aes = C.AESGCMPuro(h(self.K1))
        nonce = h('cafebabefacedbaddecaf888')
        bien = aes.encrypt(nonce, b'audio de mentira', b'0123456789abcdef')
        for i in (0, len(bien) // 2, len(bien) - 1):
            mal = bytearray(bien)
            mal[i] ^= 1
            with self.assertRaises(ValueError):
                aes.decrypt(nonce, bytes(mal), b'0123456789abcdef')
        with self.assertRaises(ValueError):
            aes.decrypt(nonce, bien, b'0123456789abcdee')

    @unittest.skipIf(AESGCM_REF is None, 'sin el paquete cryptography no hay con qué comparar')
    def test_igual_que_cryptography(self):
        azar = os.urandom
        for n in list(range(0, 50)) + [255, 256, 257, 1000, 4097, 20000]:
            llave, nonce, datos, asociados = azar(32), azar(12), azar(n), azar(n % 23)
            esperado = AESGCM_REF(llave).encrypt(nonce, datos, asociados)
            puro = C.AESGCMPuro(llave)
            self.assertEqual(puro.encrypt(nonce, datos, asociados), esperado, n)
            self.assertEqual(puro.decrypt(nonce, esperado, asociados), datos, n)


class Frase(unittest.TestCase):
    def test_espacios_y_forma_unicode_no_cuentan(self):
        sal = b'0123456789abcdef'
        base = C.derivar_llave(FRASE, sal, 1000)
        for variante in ('  ' + FRASE + ' ', FRASE.replace(' ', '   '), FRASE.replace(' ', '\t'),
                         FRASE.replace(' ', '\u00a0'), unicodedata.normalize('NFD', FRASE)):
            self.assertEqual(C.derivar_llave(variante, sal, 1000), base, repr(variante))

    def test_mayusculas_y_tildes_si_cuentan(self):
        sal = b'0123456789abcdef'
        base = C.derivar_llave(FRASE, sal, 1000)
        self.assertNotEqual(C.derivar_llave(FRASE.capitalize(), sal, 1000), base)
        self.assertNotEqual(C.derivar_llave(FRASE.replace('á', 'a'), sal, 1000), base)

    def test_frases_flojas(self):
        for mala in ('', 'corta', 'solo tres palabras', 'a b c d', 'hola hola hola hola hola hola'):
            self.assertIsNotNone(C.frase_floja(mala), mala)
        self.assertIsNone(C.frase_floja(FRASE))

    def test_la_frase_no_se_puede_pasar_por_parametro(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            C.main(['origen', 'destino', '--frase', FRASE])


class PedirFrase(unittest.TestCase):
    """La frase se escribe a la vista, se confirma con una S y no queda en pantalla."""

    def pedir(self, teclado, confirmar=True):
        return callado(C.pedir_frase, confirmar, leer=teclado.leer, borrar=teclado.borrar)

    def test_a_la_vista_se_confirma_y_se_borra(self):
        t = Teclado(FRASE, 's')
        frase, salida = self.pedir(t)
        self.assertEqual(frase, FRASE)
        self.assertEqual((t.lineas, t.borrados), ([], 1))
        self.assertNotIn(FRASE, salida)                 # el programa no la repite: solo se ve lo tecleado

    def test_se_puede_corregir_y_la_mal_escrita_tambien_se_borra(self):
        t = Teclado('frase de prueva para las pruebas automáticas', 'N', FRASE, 'S')
        frase, _ = self.pedir(t)
        self.assertEqual(frase, FRASE)
        self.assertEqual((t.lineas, t.borrados), ([], 2))

    def test_un_enter_de_mas_no_cuenta_como_si(self):
        t = Teclado(FRASE, '', 'quizás', 'sí')
        frase, _ = self.pedir(t)
        self.assertEqual(frase, FRASE)
        self.assertEqual(len(t.preguntas), 4)

    def test_la_frase_floja_se_vuelve_a_pedir(self):
        t = Teclado('corta', 'hola hola hola hola hola hola', FRASE, 's')
        frase, salida = self.pedir(t)
        self.assertEqual(frase, FRASE)
        self.assertIn('al menos 4 palabras', salida)

    def test_con_clips_ya_cifrados_se_pide_una_sola_vez(self):
        t = Teclado(FRASE)
        frase, _ = self.pedir(t, confirmar=False)
        self.assertEqual(frase, FRASE)
        self.assertEqual((len(t.preguntas), t.borrados), (1, 1))

    def test_oculta_se_escribe_dos_veces_y_no_usa_la_entrada_a_la_vista(self):
        t = Teclado()
        ocultas = [FRASE, 'no es la misma frase de antes', FRASE, FRASE]
        with mock.patch.object(C.getpass, 'getpass', side_effect=ocultas) as oculto:
            frase, _ = callado(C.pedir_frase, True, oculta=True, leer=t.leer, borrar=t.borrar)
        self.assertEqual(frase, FRASE)
        self.assertEqual((oculto.call_count, t.preguntas, t.borrados), (4, [], 0))


class Carpeta(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.origen = os.path.join(self.tmp.name, 'claro')
        self.destino = os.path.join(self.tmp.name, 'cifrado')
        os.makedirs(self.origen)
        self.clips = {'0123456789abcdef': b'ID3' + bytes(range(256)) * 3, 'fedcba9876543210': b'\xff\xfb' + b'x' * 999}
        for nombre, datos in self.clips.items():
            Path(self.origen, nombre + '.mp3').write_bytes(datos)
        Path(self.origen, 'notas.txt').write_text('esto no es un clip')
        Path(self.origen, 'no-es-huella.mp3').write_bytes(b'x')

    def tearDown(self):
        self.tmp.cleanup()

    def cifrar(self, frase=FRASE, **kw):
        return C.cifrar_carpeta(self.origen, self.destino, frase, **kw)

    def manifiesto(self):
        return json.loads(Path(self.destino, 'manifest.json').read_text(encoding='utf-8'))

    def abrir(self, nombre, frase=FRASE, como=None):
        m = self.manifiesto()['cifrado']
        llave = C.derivar_llave(frase, base64.b64decode(m['sal']), m['iteraciones'])
        return C.descifrar_clip(C.motor_aes(llave), Path(self.destino, nombre + '.bin').read_bytes(), como or nombre)

    def test_ida_y_vuelta(self):
        r = self.cifrar()
        self.assertEqual((r['clips'], r['nuevos']), (2, 2))
        m = self.manifiesto()
        self.assertEqual(m['clips'], sorted(self.clips))
        self.assertEqual(m['formato'], 'mp3')
        c = m['cifrado']
        self.assertEqual((c['alg'], c['kdf'], c['iteraciones'], c['ext']), ('AES-GCM', 'PBKDF2-SHA256', 600000, 'bin'))
        self.assertEqual(len(base64.b64decode(c['sal'])), 16)
        for nombre, datos in self.clips.items():
            self.assertEqual(self.abrir(nombre), datos)
            cifrado = Path(self.destino, nombre + '.bin').read_bytes()
            self.assertEqual(len(cifrado), 12 + len(datos) + 16)
            self.assertNotIn(datos[:16], cifrado)
        self.assertEqual(sorted(os.listdir(self.destino)), sorted([n + '.bin' for n in self.clips] + ['manifest.json']))

    def test_el_nombre_del_clip_va_sellado(self):
        self.cifrar()
        with self.assertRaises(Exception):
            self.abrir('0123456789abcdef', como='fedcba9876543210')

    def test_otra_frase_no_abre(self):
        self.cifrar()
        with self.assertRaises(Exception):
            self.abrir('0123456789abcdef', frase=OTRA)
        m = self.manifiesto()['cifrado']
        sal = base64.b64decode(m['sal'])
        self.assertTrue(C.llave_abre(C.derivar_llave(FRASE, sal, m['iteraciones']), m))
        self.assertFalse(C.llave_abre(C.derivar_llave(OTRA, sal, m['iteraciones']), m))

    def test_segunda_pasada_conserva_la_llave(self):
        self.cifrar()
        antes = self.manifiesto()['cifrado']
        Path(self.origen, 'aaaaaaaaaaaaaaaa.mp3').write_bytes(b'clip nuevo')
        r = self.cifrar()
        self.assertEqual(self.manifiesto()['cifrado'], antes)
        self.assertEqual((r['clips'], r['nuevos'], r['sin_cambios']), (3, 1, 2))
        self.assertEqual(self.abrir('aaaaaaaaaaaaaaaa'), b'clip nuevo')

    def test_segunda_pasada_con_otra_frase_se_niega(self):
        self.cifrar()
        with self.assertRaises(ValueError):
            self.cifrar(frase=OTRA)
        self.assertEqual(self.abrir('0123456789abcdef'), self.clips['0123456789abcdef'])

    def test_frase_nueva_vuelve_a_cifrar_todo(self):
        self.cifrar()
        antes = self.manifiesto()['cifrado']
        r = self.cifrar(frase=OTRA, nueva_frase=True)
        self.assertNotEqual(self.manifiesto()['cifrado']['sal'], antes['sal'])
        self.assertEqual(r['nuevos'], 2)
        self.assertEqual(self.abrir('0123456789abcdef', frase=OTRA), self.clips['0123456789abcdef'])

    def test_limpiar_borra_los_que_ya_no_existen(self):
        self.cifrar()
        os.remove(os.path.join(self.origen, 'fedcba9876543210.mp3'))
        self.assertEqual(self.cifrar()['borrados'], 0)
        self.assertTrue(os.path.exists(os.path.join(self.destino, 'fedcba9876543210.bin')))
        self.assertEqual(self.cifrar(limpiar=True)['borrados'], 1)
        self.assertEqual(self.manifiesto()['clips'], ['0123456789abcdef'])

    def test_manifiesto_del_grabador(self):
        Path(self.origen, 'manifest.json').write_text(json.dumps(
            {'clips': ['0123456789abcdef', 'bbbbbbbbbbbbbbbb'], 'formato': 'mp3', 'voz': 'voz de prueba', 'motor': 'motor x'}))
        self.cifrar()
        m = self.manifiesto()
        self.assertEqual(m['clips'], ['0123456789abcdef'])
        self.assertEqual((m['voz'], m['motor']), ('voz de prueba', 'motor x'))

    def test_misma_carpeta_y_frase_floja_se_niegan(self):
        with self.assertRaises(ValueError):
            C.cifrar_carpeta(self.origen, self.origen, FRASE)
        with self.assertRaises(ValueError):
            self.cifrar(frase='corta')
        self.assertFalse(os.path.exists(self.destino))

    def test_motor_puro_y_el_instalado_se_entienden(self):
        self.cifrar(forzar_puro=True)
        self.assertEqual(self.abrir('0123456789abcdef'), self.clips['0123456789abcdef'])

    def programa(self, *lineas, extra=()):
        """El programa entero, con lo que se teclearía: devuelve (código de salida, pantalla, teclado)."""
        t = Teclado(*lineas)
        with mock.patch('builtins.input', t.leer):
            codigo, salida = callado(C.main, [self.origen, self.destino, *extra])
        return codigo, salida, t

    def test_el_programa_cifra_con_la_frase_tecleada(self):
        codigo, salida, t = self.programa(FRASE, 's')
        self.assertEqual((codigo, t.lineas), (0, []))
        self.assertNotIn(FRASE, salida)
        self.assertIn('Listo: 2 clips', salida)
        for nombre, datos in self.clips.items():
            self.assertEqual(self.abrir(nombre), datos)

    def test_sin_frase_no_se_crea_nada(self):
        for lineas in ((), ('corta',), (FRASE,), (FRASE, 'n')):
            codigo, salida, _ = self.programa(*lineas)
            self.assertEqual(codigo, 1, lineas)
            self.assertIn('no se cifró nada', salida)
            self.assertFalse(os.path.exists(self.destino), lineas)

    def test_segunda_pasada_insiste_hasta_la_frase_de_antes(self):
        self.cifrar()
        antes = self.manifiesto()['cifrado']
        Path(self.origen, 'aaaaaaaaaaaaaaaa.mp3').write_bytes(b'clip nuevo')
        codigo, salida, t = self.programa(OTRA, FRASE)
        self.assertEqual((codigo, t.lineas), (0, []))
        self.assertEqual(salida.count('Esa no es la frase'), 1)
        self.assertEqual(self.manifiesto()['cifrado'], antes)
        self.assertEqual(self.abrir('aaaaaaaaaaaaaaaa'), b'clip nuevo')
        self.assertIn('1 cifrados ahora, 2 sin cambios', salida)

    def test_frase_de_antes(self):
        self.assertTrue(C.frase_de_antes(self.destino, OTRA))          # aún no hay nada cifrado
        self.cifrar()
        self.assertTrue(C.frase_de_antes(self.destino, '  ' + FRASE))
        self.assertFalse(C.frase_de_antes(self.destino, OTRA))


class Muestra(unittest.TestCase):
    """La muestra que usan las pruebas de la app (tests/fixtures/voz-cifrada)."""

    CARPETA = AQUI.parent.parent / 'tests' / 'fixtures' / 'voz-cifrada'

    @unittest.skipUnless(CARPETA.exists(), 'la muestra solo viene con el repositorio')
    def test_la_muestra_abre(self):
        m = json.loads((self.CARPETA / 'manifest.json').read_text(encoding='utf-8'))
        frase = (self.CARPETA / 'frase-de-prueba.txt').read_text(encoding='utf-8')
        c = m['cifrado']
        llave = C.derivar_llave(frase, base64.b64decode(c['sal']), c['iteraciones'])
        self.assertTrue(C.llave_abre(llave, c, forzar_puro=True))
        for nombre in m['clips']:
            claro = C.descifrar_clip(C.AESGCMPuro(llave), (self.CARPETA / f'{nombre}.bin').read_bytes(), nombre)
            self.assertEqual(claro, (self.CARPETA / 'claro' / f'{nombre}.wav').read_bytes())


if __name__ == '__main__':
    unittest.main(verbosity=1)
