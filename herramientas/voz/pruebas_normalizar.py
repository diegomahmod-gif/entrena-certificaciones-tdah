# -*- coding: utf-8 -*-
"""Pruebas de normalizar_es.py. Solo biblioteca estándar.

Uso:  python pruebas_normalizar.py
"""
import json
import re
import unittest
from pathlib import Path

import normalizar_es as N

AQUI = Path(__file__).parent
PERMITIDOS = set(" .,;:¿?¡!()")


def n(texto):
    return N.normalizar(texto)


class Numeros(unittest.TestCase):
    def test_cardinales(self):
        casos = {
            0: "cero", 1: "uno", 16: "dieciséis", 21: "veintiuno", 22: "veintidós", 30: "treinta",
            31: "treinta y uno", 100: "cien", 101: "ciento uno", 200: "doscientos",
            365: "trescientos sesenta y cinco", 999: "novecientos noventa y nueve", 1000: "mil",
            1433: "mil cuatrocientos treinta y tres", 2026: "dos mil veintiséis",
            3389: "tres mil trescientos ochenta y nueve", 21000: "veintiún mil",
            65500: "sesenta y cinco mil quinientos", 200000: "doscientos mil",
            1000000: "un millón", 2500000: "dos millones quinientos mil",
        }
        for numero, palabras in casos.items():
            self.assertEqual(N.numero_a_palabras(numero), palabras, numero)

    def test_concordancia(self):
        self.assertEqual(N.numero_a_palabras(1, "f"), "una")
        self.assertEqual(N.numero_a_palabras(21, "f"), "veintiuna")
        self.assertEqual(N.numero_a_palabras(200, "f"), "doscientas")
        self.assertEqual(N.numero_a_palabras(500, "f"), "quinientas")
        self.assertEqual(N.numero_a_palabras(1, ante_nombre=True), "un")
        self.assertEqual(N.numero_a_palabras(21, ante_nombre=True), "veintiún")

    def test_en_frases(self):
        self.assertEqual(n("Frecuencia de inicio de sesión de 1 hora."), "Frecuencia de inicio de sesión de una hora.")
        self.assertEqual(n("Guardan 1 año."), "Guardan un año.")
        self.assertEqual(n("Allan tiene 1 de 2 métodos."), "Allan tiene uno de dos métodos.")
        self.assertEqual(n("Tienes 500 VMs"), "Tienes quinientas máquinas virtuales.")
        self.assertEqual(n("650 licencias"), "Seiscientas cincuenta licencias.")
        self.assertEqual(n("supere 5.000 CHF"), "Supere cinco mil francos suizos.")
        self.assertEqual(n("OAuth 2.0 y TLS 1.3"), "O aut dos punto cero y te ele ese uno punto tres.")
        self.assertEqual(n("usa el 99,999 %"), "Usa el noventa y nueve coma nueve nueve nueve por ciento.")
        self.assertEqual(n("de 1,5 TB"), "De uno coma cinco terabytes.")
        self.assertEqual(n("SAP (1 Gbps)"), "Sap (un gigabit por segundo).")
        self.assertEqual(n("picos de 2-3 minutos"), "Picos de dos a tres minutos.")
        self.assertEqual(n("a las 02:00"), "A las dos.")
        self.assertEqual(n("regla 80/20"), "Regla ochenta veinte.")
        self.assertEqual(n("~400 TB"), "Unos cuatrocientos terabytes.")
        self.assertEqual(n("where LastSeen < ago(15m)"), "Where Last Seen menor que ago quince minutos.")


class Redes(unittest.TestCase):
    def test_ip_y_cidr(self):
        self.assertEqual(n("10.0.1.4"), "Diez punto cero punto uno punto cuatro.")
        self.assertEqual(n("usa 10.10.128.0/20."),
                         "Usa diez punto diez punto ciento veintiocho punto cero barra veinte.")
        self.assertEqual(n("ampliarla a /26"), "Ampliarla a barra veintiséis.")
        self.assertEqual(n("Route table con 0.0.0.0/0 → Internet"),
                         "Route table con cero punto cero punto cero punto cero barra cero hacia Internet.")

    def test_direcciones(self):
        self.assertEqual(n("laura@contoso.com"), "Laura arroba contoso punto com.")
        self.assertEqual(n("GET https://kvcontoso.vault.azure.net/secrets/<token>."),
                         "Get hache te te pe ese kvcontoso punto vault punto Ázur punto net barra secrets barra token.")
        self.assertEqual(n("api://DemoAppAPI"), "Api dos puntos barra barra Demo App api.")
        self.assertEqual(n("*.contoso.com"), "Asterisco punto contoso punto com.")

    def test_puertos_y_etiquetas(self):
        # Los dos puntos pegados se dicen; con espacio después siguen siendo una pausa.
        self.assertEqual(n("abre localhost:8080"), "Abre localhost dos puntos ocho mil ochenta.")
        self.assertEqual(n("http://localhost:8080/salud"),
                         "Hache te te pe localhost dos puntos ocho mil ochenta barra salud.")
        self.assertEqual(n("escucha en 10.0.0.5:3000"),
                         "Escucha en diez punto cero punto cero punto cinco dos puntos tres mil.")
        self.assertEqual(n("la imagen miapp:latest"), "La imagen miapp dos puntos latest.")
        self.assertEqual(n("kind: Deployment"), "Kind: Deployment.")
        self.assertEqual(n("de 22:00 a 02:00"), "De veintidós a dos.")


class Siglas(unittest.TestCase):
    def test_deletreadas(self):
        casos = {
            "MFA": "Eme efe a.", "DNS": "De ene ese.", "VPN": "Ve pe ene.", "SQL": "Ese cu ele.",
            "NSG": "Ene ese ge.", "KQL": "Ka cu ele.", "AWS": "A doble u ese.", "IP": "I pe.",
            "IA": "I a.", "HTTPS": "Hache te te pe ese.", "RA-GZRS": "Erre a ge zeta erre ese.",
        }
        for sigla, lectura in casos.items():
            self.assertEqual(n(sigla), lectura, sigla)

    def test_como_palabra(self):
        for sigla, lectura in {"NAT": "Nat.", "PIM": "Pim.", "SAS": "Sas.", "RAM": "Ram.", "FIPS": "Fips."}.items():
            self.assertEqual(n(sigla), lectura, sigla)

    def test_del_diccionario(self):
        casos = {
            "ID": "Ai di.", "RBAC": "Erre bac.", "B2B": "Bi tu bi.", "VNet": "Vi net.", "JSON": "Yeison.",
            "Power BI": "Power bi ai.", "Azure": "Ázur.", "CNAME": "Ce neim.", "WAF": "Uaf.",
            "EE. UU.": "Estados Unidos.", "PCI DSS": "Pe ce i de ese ese.",
        }
        for sigla, lectura in casos.items():
            self.assertEqual(n(sigla), lectura, sigla)

    def test_suelta_y_en_nombre(self):
        self.assertEqual(n("la VM"), "La máquina virtual.")
        self.assertEqual(n("dos VMs"), "Dos máquinas virtuales.")
        self.assertEqual(n("VM1 y VM-ERP"), "Ve eme uno y ve eme e erre pe.")
        self.assertEqual(n("en el RG"), "En el resource group.")
        self.assertEqual(n("RG-Prod y rg-web"), "Erre ge Prod y erre ge web.")
        self.assertEqual(n("VNet1 y SRV2"), "Vi net uno y servidor dos.")

    def test_plurales_y_versiones(self):
        self.assertEqual(n("IPs, APIs y GPOs"), "I pes, apis y ge pe os.")
        self.assertEqual(n("GPv2, NFSv3 y WAF_v2"), "Ge pe ve dos, ene efe ese ve tres y uaf ve dos.")
        self.assertEqual(n("Sev4"), "Sev cuatro.")
        self.assertEqual(n("certificados X.509"), "Certificados equis punto quinientos nueve.")

    def test_mayusculas_de_enfasis(self):
        self.assertEqual(n("¿Qué nivel NO existe?"), "¿Qué nivel no existe?")
        self.assertEqual(n("SIEMPRE"), "Siempre.")

    def test_nunca_letras_de_espana(self):
        for texto in ["VPN", "VM1", "AWS", "WMI", "VHDX", "OVF", "vTPM", "www.contoso.com", "Hyper-V", "v2"]:
            lectura = n(texto).lower()
            self.assertNotRegex(lectura, r"\buve\b", texto)


class Codigo(unittest.TestCase):
    def test_kql(self):
        self.assertEqual(
            n('SigninLogs | where ResultType != "0" | summarize Fallos = count() by UserPrincipalName'),
            "Signin Logs, where Result Type distinto de cero, summarize Fallos igual a count by User Principal Name.")

    def test_dax(self):
        self.assertEqual(n("CALCULATE([Ventas], USERELATIONSHIP(Hechos[ShipDate], Fecha[Date]))"),
                         "Calculate Ventas, use relationship Hechos Ship Date, Fecha Date.")

    def test_linea_de_comandos(self):
        self.assertEqual(n("`az deployment group what-if -g rg-web -f main.bicep`"),
                         "Az deployment group what if ge erre ge web efe main punto bicep.")
        self.assertEqual(n("docker run -p 8080:80 nginx"),
                         "Docker run pe ocho mil ochenta dos puntos ochenta enyin ex.")
        self.assertEqual(n("docker run -p 22:22 miapp"), "Docker run pe veintidós dos puntos veintidós miapp.")
        self.assertEqual(n("kubectl rollout undo"), "Kube control rollout undo.")
        self.assertEqual(n("una línea ENV del Dockerfile"), "Una línea env del Dockerfile.")

    def test_comparaciones_y_rutas(self):
        self.assertEqual(n("+1 si CPU > 75 %, −1 si CPU < 30 %"),
                         "Más uno si ce pe u mayor que setenta y cinco por ciento, menos uno si ce pe u menor que treinta por ciento.")
        self.assertEqual(n("PIM > Mis roles"), "Pim, Mis roles.")
        self.assertEqual(n("Aprobar/Rechazar"), "Aprobar o Rechazar.")
        self.assertEqual(n("Microsoft.Compute/virtualMachines/delete"),
                         "Microsoft punto Compute barra virtual Machines barra delete.")

    def test_puntuacion(self):
        self.assertEqual(n("La respuesta era:"), "La respuesta era:")
        self.assertEqual(n("Las 4 cualidades son…"), "Las cuatro cualidades son...")
        self.assertEqual(n("“Confía en la IA”"), "Confía en la i a.")
        self.assertEqual(n("Contexto · ejemplos · rol o tono."), "Contexto, ejemplos, rol o tono.")
        self.assertEqual(n(""), "")


class TextoGeneral(unittest.TestCase):
    """La misma voz sirve a otros proyectos: fechas, dinero, listas y entrenos también deben sonar bien."""

    def test_fechas_y_horas(self):
        self.assertEqual(n("Hoy es 21.12.2026 y son las 19:45."),
                         "Hoy es veintiuno de diciembre de dos mil veintiséis y son las diecinueve y cuarenta y cinco.")
        self.assertEqual(n("el 1/3/2027 a las 7:05"), "El primero de marzo de dos mil veintisiete a las siete cero cinco.")

    def test_dinero(self):
        self.assertEqual(n("CHF 5'000"), "Cinco mil francos suizos.")
        self.assertEqual(n("cuesta $200"), "Cuesta doscientos dólares.")
        self.assertEqual(n("1 CHF"), "Un franco suizo.")

    def test_entreno(self):
        self.assertEqual(n("Sentadilla: 3x12 con 80 kg"), "Sentadilla: tres por doce con ochenta kilos.")
        self.assertEqual(n("Descanso de 90 s"), "Descanso de noventa segundos.")
        self.assertEqual(n("a 12 km/h"), "A doce kilómetros por hora.")

    def test_listas_y_formato(self):
        self.assertEqual(n("# Plan\n- **Uno**\n- Dos 💪"), "Plan. Uno. Dos.")
        self.assertEqual(n("Mira [este enlace](https://example.com/a) con *calma*."), "Mira este enlace con calma.")
        self.assertEqual(n("#3 de la lista"), "Número tres de la lista.")

    def test_no_confunde_el_asterisco_de_codigo(self):
        self.assertEqual(n("COUNT(*) y *.contoso.com; /api/* y /media/*"),
                         "Count asterisco y asterisco punto contoso punto com; barra api barra asterisco y barra media barra asterisco.")


class Comparacion(unittest.TestCase):
    def test_misma_clave_dicho_de_dos_formas(self):
        self.assertEqual(N.clave_de_comparacion("Activa MFA en 3 VMs."),
                         N.clave_de_comparacion("activa eme efe a en tres máquinas virtuales"))
        self.assertEqual(N.clave_de_comparacion("TCP 1433 desde 10.0.1.4"),
                         N.clave_de_comparacion("te ce pe mil cuatrocientos treinta y tres desde diez punto cero punto uno punto cuatro"))


class TodosLosTextos(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(AQUI / "textos.json", encoding="utf-8") as f:
            lista = json.load(f)
        cls.textos = [t["t"] for g in lista["grupos"] for t in g["textos"]]

    def test_sale_solo_texto_legible(self):
        self.assertGreater(len(self.textos), 3000)
        for texto in self.textos:
            lectura = n(texto)
            self.assertTrue(lectura, texto)
            sobran = {c for c in lectura if not (c.isalpha() or c in PERMITIDOS)}
            self.assertFalse(sobran, f"{sobran} en: {texto!r} → {lectura!r}")
            self.assertIn(lectura[-1], ".?!:", texto)

    def test_es_estable(self):
        """Normalizar dos veces da lo mismo: la comprobación con el reconocedor depende de esto."""
        for texto in self.textos:
            una = n(texto)
            self.assertEqual(n(una), una, texto)

    def test_nunca_uve(self):
        for texto in self.textos:
            self.assertIsNone(re.search(r"\buve\b", n(texto).lower()), texto)


if __name__ == "__main__":
    unittest.main(verbosity=1)
