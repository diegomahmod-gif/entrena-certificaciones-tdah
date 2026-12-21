// En qué aparato corre la app, para dar instrucciones que sirvan ahí
// (no explicar Windows a quien está en el móvil).

export function plataforma(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const ua = nav?.userAgent ?? ''
  if (/android/i.test(ua)) return 'android'
  // El iPad moderno se presenta como Mac: se distingue por la pantalla táctil.
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && (nav?.maxTouchPoints ?? 0) > 1)) return 'ios'
  if (/windows/i.test(ua)) return 'windows'
  if (/macintosh|mac os x/i.test(ua)) return 'mac'
  return 'otro'
}

/** Cómo conseguir una voz latina en español, según el aparato. */
export const AYUDA_VOZ = {
  windows:
    'Lo más fácil: abre la app en Edge o Chrome, que traen voces latinas. Para instalar una en Windows: Configuración, Hora e idioma, Idioma y región, Agregar un idioma, Español (México) o Español (Colombia), y marca "Texto a voz".',
  android:
    'En Android: Ajustes, Accesibilidad, Salida de texto a voz. En el motor de Google, pulsa "Instalar datos de voz" y elige Español (Estados Unidos) o Español (México).',
  ios: 'En iPhone o iPad: Ajustes, Accesibilidad, Contenido leído, Voces, Español, y descarga una voz de México.',
  mac: 'En el Mac: Ajustes del Sistema, Accesibilidad, Contenido leído, Voz del sistema, Gestionar voces, y descarga una de Español (México). O abre la app en Chrome, que trae una voz latina.',
  otro: 'Abre la app en Chrome o Edge, que traen voces latinas en español.',
}

/**
 * Idioma para el dictado (reconocimiento de voz, no la voz que se oye): el
 * español que tenga configurado el navegador o, si no hay, el de Colombia.
 */
export function idiomaDictado(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const idiomas = nav?.languages?.length ? nav.languages : [nav?.language ?? '']
  return idiomas.find((l) => /^es-[A-Za-z0-9]{2,3}$/.test(l)) ?? 'es-CO'
}
