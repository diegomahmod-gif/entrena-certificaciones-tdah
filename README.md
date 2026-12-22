# Rama `voz`

Aquí viven los clips de voz cifrados que usa la app (carpeta `voz/`): un
`<huella>.bin` por frase y un `manifest.json`. No hay código en esta rama.

- Los genera `herramientas/voz/cifrar_voz.py` (rama `main`), a partir de audios
  que no salen del computador donde se grabaron.
- El flujo de despliegue de `main` copia `voz/` al sitio publicado.
- Sin la frase de su dueño, los `.bin` no se pueden abrir.
