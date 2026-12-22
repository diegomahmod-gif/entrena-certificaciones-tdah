#!/usr/bin/env python3
"""Genera la muestra con la que las pruebas comprueban que lo que cifra
cifrar_voz.py lo abre la app: tests/fixtures/voz-cifrada.

    python muestra_cifrada.py

Los "audios" son pitidos sintéticos y la frase es de prueba: no protegen nada.
Con la misma semilla sale siempre la misma muestra.
"""
import json
import math
import random
import shutil
import struct
from pathlib import Path

import cifrar_voz as C

AQUI = Path(__file__).parent
DESTINO = AQUI.parent.parent / 'tests' / 'fixtures' / 'voz-cifrada'
FRASE = 'frase de prueba para las pruebas automáticas'
TEXTOS = ['¡Correcto!', 'La respuesta era:', 'Hola, Diego. Así sueno yo en español.']
TONOS = [523, 659, 784]


def pitido(hz, segundos=0.25, frecuencia=8000):
    n = int(segundos * frecuencia)
    muestras = b''.join(
        struct.pack('<h', int(9000 * math.sin(2 * math.pi * hz * i / frecuencia) * min(1, i / 200, (n - i) / 200)))
        for i in range(n))
    cabecera = (b'RIFF' + struct.pack('<I', 36 + len(muestras)) + b'WAVEfmt ' +
                struct.pack('<IHHIIHH', 16, 1, 1, frecuencia, frecuencia * 2, 2, 16) + b'data' + struct.pack('<I', len(muestras)))
    return cabecera + muestras


def main():
    # Los textos de la muestra son ejemplos: sus huellas salen de la lista de
    # grabación o, si ya no están en ella, de los vectores de ejemplo.
    lista = json.loads((AQUI / 'textos.json').read_text(encoding='utf-8'))
    huellas = {v['texto']: v['huella'] for v in json.loads((AQUI / 'vectores-huella.json').read_text(encoding='utf-8'))}
    huellas.update({t['t']: t['h'] for g in lista['grupos'] for t in g['textos']})
    if DESTINO.exists():
        shutil.rmtree(DESTINO)
    claro = DESTINO / 'claro'
    claro.mkdir(parents=True)
    for texto, hz in zip(TEXTOS, TONOS):
        (claro / f'{huellas[texto]}.wav').write_bytes(pitido(hz))
    (claro / 'manifest.json').write_text(json.dumps(
        {'clips': sorted(huellas[t] for t in TEXTOS), 'formato': 'wav', 'voz': 'voz de prueba', 'motor': 'pitidos'}), encoding='utf-8')
    azar = random.Random(2026)
    r = C.cifrar_carpeta(str(claro), str(DESTINO), FRASE, azar=azar.randbytes, forzar_puro=True)
    (DESTINO / 'frase-de-prueba.txt').write_text(FRASE, encoding='utf-8')
    (claro / 'manifest.json').unlink()
    print(f"Muestra en {DESTINO}: {r['clips']} clips.")


if __name__ == '__main__':
    main()
