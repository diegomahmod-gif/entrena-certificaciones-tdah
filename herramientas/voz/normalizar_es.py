# -*- coding: utf-8 -*-
"""Prepara un texto de estudio para que una voz sintética lo lea bien en español.

El motor de voz lee mejor palabras que símbolos: aquí "MFA" pasa a "eme efe a",
"10.0.1.4/24" a "diez punto cero punto uno punto cuatro barra veinticuatro" y
"CPU > 75 %" a "ce pe u mayor que setenta y cinco por ciento".

Reglas de la casa:
- Español de Latinoamérica: la V se llama "ve" y la W "doble u". Nunca "uve".
- La lectura de cada sigla está en pronunciacion.json, junto a este archivo.
  Para cambiar cómo suena una sigla se cambia allí y se vuelve a grabar.
- El nombre del clip sigue saliendo del texto ORIGINAL; esto solo cambia lo que
  se le manda al motor de voz.

Solo usa la biblioteca estándar (Python 3.9 o superior).

Uso como programa:  python normalizar_es.py "Activa MFA en la VM1"
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

__all__ = ["normalizar", "numero_a_palabras", "clave_de_comparacion", "cargar_diccionario", "deletrear"]

RUTA_DICCIONARIO = Path(__file__).with_name("pronunciacion.json")

# Nombres de las letras en español de Latinoamérica.
LETRAS = {
    "a": "a", "b": "be", "c": "ce", "d": "de", "e": "e", "f": "efe", "g": "ge", "h": "hache",
    "i": "i", "j": "jota", "k": "ka", "l": "ele", "m": "eme", "n": "ene", "ñ": "eñe", "o": "o",
    "p": "pe", "q": "cu", "r": "erre", "s": "ese", "t": "te", "u": "u", "v": "ve", "w": "doble u",
    "x": "equis", "y": "i griega", "z": "zeta",
}

_MAYUS = "A-ZÁÉÍÓÚÜÑ"
_MINUS = "a-záéíóúüñ"
_LETRA = _MAYUS + _MINUS
_VOCALES = set("aeiouáéíóúü")

# Palabras de dos letras que, escritas en mayúsculas, siguen siendo palabras.
_PALABRAS_CORTAS = {
    "no", "sí", "si", "de", "en", "el", "la", "es", "un", "ya", "se", "lo", "le", "me", "te", "tu",
    "mi", "su", "al", "yo", "ni", "va", "ve", "da", "ha", "he", "if", "by", "or", "to", "in", "on",
    "at", "is", "as", "of", "go", "do", "we", "up", "my", "ok",
}

# Finales de dos consonantes que una palabra corta admite al leerse de corrido.
_FINALES = {"ps", "ts", "ks", "st", "rs", "ns", "ls", "rm", "rd", "rt", "rk", "nd", "nt", "ng", "ck",
            "sp", "sk", "lt", "ld", "mp", "ft", "ct", "ms", "cs", "bs"}
_INICIOS = {"bl", "br", "cl", "cr", "dr", "fl", "fr", "gl", "gr", "kl", "kr", "pl", "pr", "tr", "ch",
            "sh", "qu", "st", "sp", "sc", "sk", "th", "wh", "ph"}

# ───────────────────────────── números ─────────────────────────────

_HASTA_29 = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
             "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho",
             "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro",
             "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"]
_DECENAS = {3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa"}
_CENTENAS = {1: "ciento", 2: "doscientos", 3: "trescientos", 4: "cuatrocientos", 5: "quinientos",
             6: "seiscientos", 7: "setecientos", 8: "ochocientos", 9: "novecientos"}


def _menor_de_mil(n: int) -> str:
    if n == 100:
        return "cien"
    partes = []
    c, r = divmod(n, 100)
    if c:
        partes.append(_CENTENAS[c])
    if r:
        if r < 30:
            partes.append(_HASTA_29[r])
        else:
            d, u = divmod(r, 10)
            partes.append(_DECENAS[d] + (" y " + _HASTA_29[u] if u else ""))
    return " ".join(partes)


def _apocopar(palabras: str) -> str:
    """'uno' pierde la o delante de un nombre o de 'mil': un día, veintiún mil."""
    if palabras.endswith("veintiuno"):
        return palabras[: -len("veintiuno")] + "veintiún"
    if palabras.endswith("uno"):
        return palabras[:-1]
    return palabras


def _femenino(palabras: str) -> str:
    palabras = re.sub(r"cientos\b", "cientas", palabras).replace("quinientos", "quinientas")
    if palabras.endswith("veintiuno"):
        return palabras[: -len("veintiuno")] + "veintiuna"
    if palabras.endswith("uno"):
        return palabras[:-1] + "a"
    return palabras


def numero_a_palabras(n: int, genero: str = "", ante_nombre: bool = False) -> str:
    """Número entero en palabras. genero 'f' concuerda en femenino (una, doscientas);
    ante_nombre apocopa en masculino (un, veintiún)."""
    n = int(n)
    if n < 0:
        return "menos " + numero_a_palabras(-n, genero, ante_nombre)
    if n == 0:
        return "cero"
    if n >= 10 ** 12:
        return " ".join(_HASTA_29[int(c)] for c in str(n))
    millones, resto = divmod(n, 1_000_000)
    miles, unidades = divmod(resto, 1000)
    partes = []
    if millones == 1:
        partes.append("un millón")
    elif millones:
        partes.append(_apocopar(numero_a_palabras(millones)) + " millones")
    if miles == 1:
        partes.append("mil")
    elif miles:
        m = _apocopar(_menor_de_mil(miles))
        partes.append((_femenino(_menor_de_mil(miles)) if genero == "f" and miles >= 200 else m) + " mil")
    if unidades:
        u = _menor_de_mil(unidades)
        if genero == "f":
            u = _femenino(u)
        elif ante_nombre:
            u = _apocopar(u)
        partes.append(u)
    return " ".join(partes)


def _digitos(cadena: str) -> str:
    return " ".join(_HASTA_29[int(c)] for c in cadena if c.isdigit())


def _entero(cadena: str, genero: str = "", ante_nombre: bool = False) -> str:
    """Lee una cadena de dígitos; con ceros a la izquierda la lee dígito a dígito."""
    if len(cadena) > 1 and cadena[0] == "0":
        return _digitos(cadena)
    return numero_a_palabras(int(cadena), genero, ante_nombre)


# ───────────────────────────── diccionario ─────────────────────────────

class _Diccionario:
    def __init__(self, datos: dict):
        self.textos = dict(datos.get("textos", {}))
        self.frases = sorted(datos.get("frases", {}).items(), key=lambda kv: -len(kv[0]))
        self.expansiones = dict(datos.get("expansiones", {}))
        self.siglas = dict(datos.get("siglas", {}))
        self.palabras = {k.lower(): v for k, v in datos.get("palabras", {}).items()}
        self.unidades = dict(datos.get("unidades", {}))
        self.femeninos = set(datos.get("femeninos", []))
        self._frases_re = [(_limites(k), v) for k, v in self.frases]
        self._expansiones_re = [(_limites(k), v) for k, v in
                                sorted(self.expansiones.items(), key=lambda kv: -len(kv[0]))]
        unidades = sorted(self.unidades, key=len, reverse=True)
        self._unidades_re = re.compile(
            r"(?<![\w.,])(\d[\d.,]*)\s?(" + "|".join(re.escape(u) for u in unidades) + r")(?![\w/])"
        ) if unidades else None


def _limites(clave: str) -> "re.Pattern[str]":
    """Coincidencia exacta que no parte palabras ni identificadores."""
    antes = r"(?<![\w-])" if re.match(r"\w", clave) else ""
    despues = r"(?![\w-])" if re.search(r"\w$", clave) else ""
    return re.compile(antes + re.escape(clave) + despues)


_CACHE: dict = {}


def cargar_diccionario(ruta: "str | Path | None" = None) -> _Diccionario:
    ruta = Path(ruta) if ruta else RUTA_DICCIONARIO
    clave = str(ruta)
    if clave not in _CACHE:
        with open(ruta, encoding="utf-8") as f:
            _CACHE[clave] = _Diccionario(json.load(f))
    return _CACHE[clave]


# ───────────────────────────── letras y siglas ─────────────────────────────

def deletrear(palabra: str) -> str:
    return " ".join(LETRAS.get(c, c) for c in palabra.lower() if c.isalpha())


def _tiene_vocal(p: str) -> bool:
    return any(c in _VOCALES for c in p) or bool(re.search(r"y(?![aeiouáéíóú])", p))


def _se_puede_leer(p: str) -> bool:
    """¿Una sigla corta suena como palabra (NAT, PIM, FIPS) o hay que deletrearla (KQL, NSG)?"""
    p = re.sub(r"y(?![aeiouáéíóú])", "i", p.lower())
    if not _tiene_vocal(p):
        return False
    grupos = re.findall(r"[^aeiouáéíóúü]+", p)
    if any(len(g) >= 3 for g in grupos):
        return False
    inicio = re.match(r"[^aeiouáéíóúü]+", p)
    if inicio and len(inicio.group()) == 2 and inicio.group() not in _INICIOS:
        return False
    final = re.search(r"[^aeiouáéíóúü]+$", p)
    if final:
        f = final.group()
        if len(f) == 2 and f not in _FINALES:
            return False
        if len(f) == 1 and f in "vjhqwñ":
            return False
    if re.search(r"[aeiou]{3}", p) or re.fullmatch(r"[aeiou]{2}[^aeiou]?", p):
        return False  # IIS, IAM, OU: iniciales, no palabra
    return True


def _con_plural(lectura: str) -> str:
    return lectura + "s"


def _leer_palabra(p: str, dic: _Diccionario) -> str:
    """Lee un trozo hecho solo de letras."""
    if not p:
        return ""
    if p in dic.siglas:
        return dic.siglas[p]
    baja = p.lower()
    if baja in dic.palabras:
        return dic.palabras[baja]
    # Plural de sigla: IPs, APIs, GPOs.
    if len(p) > 2 and p.endswith("s") and p[:-1].isupper():
        return _con_plural(_leer_palabra(p[:-1], dic))
    if p.isupper():
        if len(p) == 1:
            return baja if baja in "aeiouy" else LETRAS.get(baja, baja)
        if len(p) == 2:
            return baja if baja in _PALABRAS_CORTAS else deletrear(p)
        if len(p) <= 5:
            return baja if _se_puede_leer(p) else deletrear(p)
        # Palabra larga en mayúsculas (SIEMPRE, CALCULATE): se lee; si es impronunciable, se deletrea.
        if not _tiene_vocal(baja) or re.search(r"[^aeiouáéíóúü]{4,}", baja):
            return deletrear(p)
        return baja
    if len(p) == 1:
        return p if baja in "aeiouy" else LETRAS.get(baja, p)
    if len(p) <= 5 and not _tiene_vocal(baja):
        return deletrear(p)
    return p


_TROZOS = re.compile(
    rf"[{_MAYUS}]+(?=[{_MAYUS}][{_MINUS}])|[{_MAYUS}]?[{_MINUS}]+|[{_MAYUS}]+|\d+"
)


def _leer_identificador(tok: str, dic: _Diccionario) -> str:
    """Lee una palabra o un identificador: SigninLogs, RG-Prod, VM1, GPv2, st1."""
    if not tok:
        return ""
    if tok in dic.siglas:
        return dic.siglas[tok]
    if tok.lower() in dic.palabras:
        return dic.palabras[tok.lower()]
    if re.fullmatch(rf"[{_LETRA}]+", tok):
        if re.fullmatch(rf"[{_MAYUS}]{{2,}}s", tok) or tok.isupper() or tok.islower() or tok.istitle():
            return _leer_palabra(tok, dic)
    salida = []
    for parte in re.split(r"[-_]+", tok):
        if not parte:
            continue
        if parte in dic.siglas:
            salida.append(dic.siglas[parte])
            continue
        if parte.lower() in dic.palabras:
            salida.append(dic.palabras[parte.lower()])
            continue
        # Nombre conocido con número detrás: VNet1, SRV2.
        m = re.fullmatch(rf"([{_LETRA}]+)(\d+)", parte)
        if m and (m.group(1) in dic.siglas or m.group(1).lower() in dic.palabras):
            raiz = dic.siglas.get(m.group(1)) or dic.palabras[m.group(1).lower()]
            salida.append(raiz + " " + _entero(m.group(2)))
            continue
        # Sufijo de versión: GPv2, NFSv3, P1v3, v2.
        m = re.fullmatch(rf"(.*?)[vV](\d+)", parte)
        if m and (m.group(1) == "" or re.search(rf"[{_MAYUS}\d]$", m.group(1))):
            if m.group(1):
                salida.append(_leer_identificador(m.group(1), dic))
            salida.append("ve " + _entero(m.group(2)))
            continue
        if re.fullmatch(rf"[{_MAYUS}]{{2,}}s", parte):
            salida.append(_leer_palabra(parte, dic))
            continue
        for trozo in _TROZOS.findall(parte):
            salida.append(_entero(trozo) if trozo.isdigit() else _leer_palabra(trozo, dic))
    return " ".join(s for s in salida if s)


# ───────────────────────────── etapas ─────────────────────────────

_COMILLAS = str.maketrans({c: None for c in "\"“”«»`´‘’"})


def _quitar_comillas(t: str) -> str:
    t = re.sub(rf"(?<=[{_LETRA}])['’](?=[{_LETRA}])", "", t)  # haven't → havent
    return t.translate(_COMILLAS).replace("'", "")


def _leer_ip(m: "re.Match[str]") -> str:
    octetos = m.group(1).split(".")
    lectura = " punto ".join(numero_a_palabras(int(o)) for o in octetos)
    if m.group(2):
        lectura += " barra " + numero_a_palabras(int(m.group(2)))
    return " " + lectura + " "


def _leer_url(m: "re.Match[str]") -> str:
    esquema, resto = m.group(1), m.group(2)
    cola = ""
    while resto and resto[-1] in ".,;:)":
        cola = resto[-1] + cola
        resto = resto[:-1]
    resto = resto.rstrip("/")
    cabeza = esquema if esquema.lower() in ("http", "https") else esquema + " dos puntos barra barra"
    resto = resto.replace("?", " ").replace("&", " ").replace("/", " barra ").replace(".", " punto ")
    return f" {cabeza} {resto} {cola} "


def _leer_hora(m: "re.Match[str]") -> str:
    h, mi = int(m.group(1)), int(m.group(2))
    if h > 23 or mi > 59:
        return m.group(0)
    lectura = numero_a_palabras(h, "f") if h == 1 else numero_a_palabras(h)
    if mi:
        lectura += " y " + numero_a_palabras(mi) if mi >= 10 else " cero " + numero_a_palabras(mi)
    return lectura


_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
          "octubre", "noviembre", "diciembre"]
_MONEDAS = {"CHF": "CHF", "Fr.": "CHF", "USD": "USD", "$": "USD", "EUR": "EUR", "€": "EUR"}


def _leer_fecha(m: "re.Match[str]") -> str:
    dia, mes, anio = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if not (1 <= dia <= 31 and 1 <= mes <= 12):
        return m.group(0)
    el_dia = "primero" if dia == 1 else numero_a_palabras(dia)
    return f" {el_dia} de {_MESES[mes - 1]} de {numero_a_palabras(anio)} "


def _dinero_delante(m: "re.Match[str]") -> str:
    """CHF 200 se lee igual que 200 CHF."""
    return f" {m.group(2)} {_MONEDAS[m.group(1)]} "


_DURACIONES = {"m": ("minuto", "minutos", ""), "h": ("hora", "horas", "f"),
               "d": ("día", "días", ""), "s": ("segundo", "segundos", "")}


def _leer_duracion(m: "re.Match[str]") -> str:
    n = int(m.group(1))
    singular, plural, genero = _DURACIONES[m.group(2)]
    return f" {numero_a_palabras(n, genero, ante_nombre=True)} {singular if n == 1 else plural} "


def _leer_rango(m: "re.Match[str]") -> str:
    a, b = int(m.group(1)), int(m.group(2))
    if a < b:
        return f"{m.group(1)} a {m.group(2)}"
    return f"{m.group(1)} {m.group(2)}"


def _estructuras(t: str) -> str:
    """Direcciones, IPs, horas y rangos: cosas que hay que leer enteras antes de tocar símbolos."""
    t = re.sub(r"<([^<>\s][^<>]{0,28})>", r"\1", t)                         # <token> → token
    # Flechas: A→B pegado es "de A a B"; tras una ruta de red es "hacia"; si no, una pausa.
    t = re.sub(r"(?<=\S)→(?=\S)", " a ", t)
    t = re.sub(r"(?<=\d)\s+→\s+", " hacia ", t)
    t = re.sub(r"\s*→\s*", ", ", t)
    t = re.sub(r"\b([A-Za-z][A-Za-z0-9+.-]*)://([^\s]*)", _leer_url, t)      # https://…
    # Un puerto detrás de una IP o de -p no es una hora: 10.0.0.5:3000, -p 22:22.
    t = re.sub(r"(?<![\w.])((?:\d{1,3}\.){3}\d{1,3}):(\d{1,5})(?![\w:.])", r"\1 dos puntos \2", t)
    t = re.sub(r"(?<![\w-])(-p|--publish)\s+(\d{1,5}):(\d{1,5})(?![\w:.])", r"\1 \2 dos puntos \3", t)
    t = re.sub(r"(?<![\w.])((?:\d{1,3}\.){3}\d{1,3})(?:/(\d{1,2}))?(?![\w.]|/\d)", _leer_ip, t)
    t = re.sub(r"(?<![\w/.])/(\d{1,2})(?![\w/.])", lambda m: " barra " + numero_a_palabras(int(m.group(1))), t)
    t = re.sub(r"(?<![\w./])(\d{1,2})[./](\d{1,2})[./](\d{4})(?![\w./])", _leer_fecha, t)   # 21.12.2026
    t = re.sub(r"(?<![\w.,])(\d{1,4})\s?[x×]\s?(\d{1,4})(?![\w.,])", r"\1 por \2", t)        # 3x12
    t = re.sub(r"(?<![\w.])(CHF|USD|EUR|Fr\.|\$|€)\s?(\d[\d.,]*\d|\d)", _dinero_delante, t)     # CHF 200
    t = re.sub(r"(?<![\w:.])(\d{1,2}):(\d{2})(?![\w:])", _leer_hora, t)      # 02:00
    # Dos puntos pegados entre letras o cifras se dicen: puertos y etiquetas (8080:80, localhost:8080, app:latest).
    t = re.sub(rf"(?<=[{_LETRA}\d]):(?=[{_LETRA}\d])", " dos puntos ", t)
    t = re.sub(r"(?<![\w.,])(\d{1,3})([mhds])(?![\w])", _leer_duracion, t)   # ago(15m), bin(…, 1h)
    t = re.sub(r"(?<![\w.,-])(\d{1,4})-(\d{1,4})(?![\w.,-])", _leer_rango, t)  # 2-3 minutos
    t = re.sub(r"(?<![\w.,/])(\d{1,3})/(\d{1,3})(?![\w.,/])", r"\1 \2", t)   # 80/20
    return t


def _parentesis(t: str) -> str:
    """Quita los paréntesis de llamada, count() o ALL(Producto), y deja los de la prosa."""
    salida, pila = [], []
    for i, c in enumerate(t):
        if c == "(":
            pegado = i > 0 and (t[i - 1].isalnum() or t[i - 1] in "_]")
            pila.append(pegado)
            salida.append(" " if pegado else "(")
        elif c == ")":
            if pila:
                salida.append(" " if pila.pop() else ")")
        else:
            salida.append(c)
    return "".join(salida)


def _barras(t: str) -> str:
    """Una barra entre palabras es una alternativa (Aprobar/Rechazar); en una ruta se dice 'barra'."""
    def trozo(m: "re.Match[str]") -> str:
        s = m.group(0)
        if "/" not in s:
            return s
        nucleo = s.rstrip(".,;:)?!")
        cola = s[len(nucleo):]
        es_ruta = (nucleo.startswith("/") or nucleo.endswith("/") or "." in nucleo or "*" in nucleo
                   or "@" in nucleo or nucleo.lower().endswith(("/action", "/read", "/write", "/delete")))
        if es_ruta:
            return nucleo.replace("/", " barra ") + cola
        return nucleo.replace("/", " o ") + cola
    return re.sub(r"\S+", trozo, t)


def _simbolos(t: str) -> str:
    t = t.replace("…", "...")
    t = re.sub(r"(?<=\S)\.\.\.(?=\S)", " ", t)                 # Patch(...) → Patch( )
    t = re.sub(r"\[\s*\]", " una lista vacía ", t)
    t = _parentesis(t)
    t = re.sub(r"\(\s*\)", " ", t)
    t = re.sub(r"\$\{", " ", t)
    t = re.sub(r"[\[\]{}]", " ", t)
    t = t.replace(";;", ", ")
    t = re.sub(r"\s*\|\s*", ", ", t)                           # tubería de KQL
    t = re.sub(r"\s*·\s*", ", ", t)
    # Comparaciones.
    t = re.sub(r"\s*(==|=)\s*(?=\.\.\.|$)", " igual a ", t)
    t = re.sub(r"\s*<>\s*|\s*!=\s*", " distinto de ", t)
    t = re.sub(r"\s*>=\s*", " mayor o igual que ", t)
    t = re.sub(r"\s*<=\s*", " menor o igual que ", t)
    t = re.sub(r"\s*==?\s*", " igual a ", t)
    t = re.sub(r"\s*>\s*(?=\d)", " mayor que ", t)
    t = re.sub(r"\s+>\s+", ", ", t)                            # Entra > Identidades > Usuarios
    t = re.sub(r"\s*>\s*", " mayor que ", t)
    t = re.sub(r"\s*<\s*", " menor que ", t)
    # Signos delante de un número.
    t = re.sub(r"(?<![\w.])\+\s?(?=\d)", " más ", t)
    t = re.sub(r"(?<![\w.])[−-]\s?(?=\d)", " menos ", t)
    t = re.sub(r"\s\+\s", " más ", t)
    t = re.sub(r"~\s?(?=\d)", " unos ", t)
    # Opciones de línea de comandos: --scope, -g.
    t = re.sub(rf"(?<![\w-])--?(?=[{_LETRA}])", " ", t)
    t = _barras(t)
    t = re.sub(r"\s*@\s*", " arroba ", t)
    t = re.sub(r"\s*&\s*", " and ", t)
    t = t.replace("*", " asterisco ")
    t = re.sub(r"#\s?(?=\d)", " número ", t).replace("#", " ")
    t = re.sub(r"[$~^\\|]", " ", t)
    # Puntos dentro de nombres: contoso.com, User.Read.All, .NET
    t = re.sub(rf"(?<=[{_LETRA}\d_])\.(?=[{_LETRA}_])", " punto ", t)
    t = re.sub(rf"(?<![\w.])\.(?=[{_LETRA}])", " punto ", t)
    t = re.sub(rf"(?<=[{_LETRA}])\.(?=\d)", " punto ", t)  # X.509
    t = re.sub(rf":(?=[{_LETRA}])", ": ", t)
    t = t.replace("_", " ")
    return t


class _Numeros:
    """Convierte cifras en palabras mirando qué viene después (unidad o nombre femenino)."""

    def __init__(self, dic: _Diccionario):
        self.dic = dic

    def _valor(self, cifra: str, genero: str = "", ante_nombre: bool = False) -> str:
        cifra = cifra.rstrip(".,")
        if re.fullmatch(r"\d{1,3}(?:\.\d{3})+,\d+", cifra):           # 1.234,56
            entero, dec = cifra.split(",")
            return numero_a_palabras(int(entero.replace(".", ""))) + " coma " + self._decimales(dec)
        if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", cifra):                # 5.000
            return numero_a_palabras(int(cifra.replace(".", "")), genero, ante_nombre)
        if re.fullmatch(r"\d+,\d+", cifra):                            # 0,5
            entero, dec = cifra.split(",")
            return _entero(entero) + " coma " + self._decimales(dec)
        if re.fullmatch(r"\d+(?:\.\d+)+", cifra):                      # 2.0, 1.3
            return " punto ".join(_entero(p) for p in cifra.split("."))
        if cifra.isdigit():
            return _entero(cifra, genero, ante_nombre)
        return " ".join(_entero(p) for p in re.findall(r"\d+", cifra))

    @staticmethod
    def _decimales(dec: str) -> str:
        if len(dec) <= 2 and not dec.startswith("0"):
            return numero_a_palabras(int(dec))
        return _digitos(dec)

    def con_unidad(self, m: "re.Match[str]") -> str:
        cifra, unidad = m.group(1), m.group(2)
        formas = self.dic.unidades[unidad]
        singular, plural = formas[0], formas[1]
        genero = formas[2] if len(formas) > 2 else ""
        uno = cifra.rstrip(".,") == "1"
        return f" {self._valor(cifra, genero, ante_nombre=True)} {singular if uno else plural} "

    def suelto(self, m: "re.Match[str]") -> str:
        cifra, siguiente = m.group(1), (m.group(2) or "")
        palabra = siguiente.strip().lower()
        if palabra in self.dic.femeninos:
            return f"{self._valor(cifra, 'f')}{siguiente}"
        ante = bool(palabra) and cifra.rstrip(".,").isdigit() and palabra in _MASCULINOS
        return f"{self._valor(cifra, ante_nombre=ante)}{siguiente}"

    def aplicar(self, t: str) -> str:
        if self.dic._unidades_re is not None:
            t = self.dic._unidades_re.sub(self.con_unidad, t)
        t = re.sub(r"(?<![\w.,])(\d[\d.,]*)\s?%", lambda m: f" {self._valor(m.group(1))} por ciento ", t)
        t = t.replace("%", " por ciento ")
        t = re.sub(r"(?<![\w.,])(\d[\d.,]*)\s?€", lambda m: f" {self._valor(m.group(1), ante_nombre=True)} euros ", t)
        t = re.sub(rf"(?<![\w.,])(\d+(?:[.,]\d+)*)(?![\w]|[.,]\d)(\s+[{_LETRA}]+)?", self.suelto, t)
        for unidad in ("TB", "GB", "MB", "KB", "PB", "TiB", "GiB"):      # «varios TB»
            if unidad in self.dic.unidades:
                t = re.sub(rf"(?<![\w-]){unidad}(?![\w-])", f" {self.dic.unidades[unidad][1]} ", t)
        return t


# Nombres masculinos frecuentes tras un número: «1 día» se lee «un día» y no «uno día».
_MASCULINOS = {
    "día", "días", "minuto", "minutos", "segundo", "segundos", "año", "años", "mes", "meses",
    "usuario", "usuarios", "servidor", "servidores", "recurso", "recursos", "tipo", "tipos",
    "método", "métodos", "paso", "pasos", "intento", "intentos", "punto", "puntos", "miembro",
    "miembros", "grupo", "grupos", "empleado", "empleados", "modo", "modos", "elemento", "elementos",
    "documento", "documentos", "cliente", "clientes", "microservicio", "microservicios", "vehículo",
    "vehículos", "dominio", "dominios", "millón", "millones", "bit", "bits", "nivel", "niveles",
    "turno", "turnos", "error", "errores", "equipo", "equipos", "rol", "roles", "disco", "discos",
    "nodo", "nodos", "puerto", "puertos", "factor", "factores", "clúster", "clústeres",
}


def _palabras(t: str, dic: _Diccionario) -> str:
    """Lee siglas, identificadores y lo que quede con cifras, trozo a trozo."""
    def trozo(m: "re.Match[str]") -> str:
        return _leer_identificador(m.group(0), dic)
    return re.sub(rf"[{_LETRA}\d]+(?:[-_][{_LETRA}\d]+)*", trozo, t)


def _limpiar(t: str) -> str:
    t = t.replace("-", " ")
    t = "".join(c if (c.isalpha() or c.isdigit() or c in " .,;:¿?¡!()") else " " for c in t)
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\(\s+", "(", t)
    t = re.sub(r"\s+\)", ")", t)
    t = re.sub(r"\(\s*\)", "", t)
    t = re.sub(r"\s+([.,;:?!])", r"\1", t)
    t = re.sub(r"([¿¡])\s+", r"\1", t)
    t = re.sub(r",(?:\s*,)+", ",", t)
    t = re.sub(rf",(?=[{_LETRA}])", ", ", t)
    t = re.sub(r"([;:])\s*,", r"\1", t)
    t = re.sub(r",\s*([.;:?!])", r"\1", t)
    t = re.sub(r"\.{4,}", "...", t)
    t = re.sub(r"(?<!\.)\.\.(?!\.)", ".", t)
    t = re.sub(r"^[,;:.\s]+", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    if t and t[-1] not in ".?!:…":
        t += "."
    for i, c in enumerate(t):           # la primera letra, en mayúscula
        if c.isalpha():
            t = t[:i] + c.upper() + t[i + 1:]
            break
    return t


def _lineas(t: str) -> str:
    """Une las líneas con una pausa y quita las marcas de formato (listas, títulos, negritas)."""
    partes = []
    for linea in t.replace("\r", "\n").split("\n"):
        linea = re.sub(r"^\s*(?:[-*•–]\s+|#{1,6}\s+|>\s+)", "", linea).strip()
        if not linea:
            continue
        if partes and partes[-1][-1] not in ".,;:?!…":
            partes[-1] += "."
        partes.append(linea)
    t = " ".join(partes)
    t = re.sub(r"\[([^\]\[]+)\]\((?:https?://)[^)\s]*\)", r"\1", t)        # [texto](enlace)
    t = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"\1", t)                     # **negrita**
    t = re.sub(r"(?<![\w*/(])\*(?=[^\s*.])([^*]+?)(?<=[^\s*/])\*(?![\w*])", r"\1", t)  # *cursiva*
    t = re.sub(r"(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)", r"\1", t)
    return t


def normalizar(texto: str, diccionario: "_Diccionario | str | Path | None" = None) -> str:
    """Devuelve el texto tal como debe leerlo la voz."""
    dic = diccionario if isinstance(diccionario, _Diccionario) else cargar_diccionario(diccionario)
    t = unicodedata.normalize("NFC", str(texto or ""))
    t = re.sub(r"[\u00a0\u2000-\u200b\u202f]", " ", t)
    limpio = re.sub(r"\s+", " ", t).strip()
    if not limpio:
        return ""
    if limpio in dic.textos:
        return dic.textos[limpio]
    t = re.sub(r"[ \t]+", " ", _lineas(t)).strip()
    t = re.sub(r"(?<=\d)['’](?=\d{3}(?!\d))", "", t)                        # 5'000 → 5000
    t = t.replace("\u2212", "−").replace("–", "-").replace("—", ", ")
    for patron, lectura in dic._frases_re:
        t = patron.sub(lambda m, s=lectura: f" {s} ", t)
    for patron, lectura in dic._expansiones_re:
        t = patron.sub(lambda m, s=lectura: f" {s} ", t)
    t = _quitar_comillas(t)
    t = _estructuras(t)
    t = _simbolos(t)
    t = _Numeros(dic).aplicar(t)
    t = _palabras(t, dic)
    return _limpiar(t)


def clave_de_comparacion(texto: str, diccionario=None) -> str:
    """Forma canónica para comparar lo que se quiso decir con lo que entendió el reconocedor:
    normaliza, pasa a minúsculas y quita tildes, signos y espacios."""
    t = normalizar(texto, diccionario).lower()
    t = unicodedata.normalize("NFD", t)
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", t)


if __name__ == "__main__":
    for argumento in sys.argv[1:]:
        print(normalizar(argumento))
