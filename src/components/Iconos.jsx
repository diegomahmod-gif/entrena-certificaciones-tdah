// Iconos de línea propios (24x24, heredan el color del texto). Sin emojis:
// cada sistema los pinta distinto y rompen el ambiente.
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

const hacer = (hijos) =>
  function Icono({ className = 'h-5 w-5', ...resto }) {
    return (
      <svg {...base} className={className} {...resto}>
        {hijos}
      </svg>
    )
  }

export const IcoInicio = hacer(
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M7 9.5l3 2.5-3 2.5M13 15h4" />
  </>,
)
export const IcoAprender = hacer(
  <path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13" />,
)
export const IcoReel = hacer(
  <>
    <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
    <path d="M10.5 9v6l4.5-3z" />
  </>,
)
export const IcoRafaga = hacer(<path d="M13 2.5L5 13.5h6l-1 8 9-12h-6z" />)
// Dos espadas cruzadas: la Arena.
export const IcoArena = hacer(
  <path d="M4 4l12.500 12.500M20 4L7.500 16.500M14.500 18.500l4-4M5.500 14.500l4 4M17.500 17.500L20 20M6.500 17.500L4 20" />,
)
export const IcoCandado = hacer(<path d="M7.500 11V8a4.500 4.500 0 0 1 9 0v3M6 11h12v9H6zM12 14.500v2" />)
export const IcoProgreso = hacer(<path d="M3.5 20h17M6.5 20v-7M12 20V5M17.5 20v-10" />)
export const IcoMetodo = hacer(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2 1-1.2 1.8M12 16.8h.01" />
  </>,
)
export const IcoAjustes = hacer(
  <>
    <path d="M4 7h9M19 7h1M4 17h3M13 17h7" />
    <circle cx="16" cy="7" r="2.4" />
    <circle cx="10" cy="17" r="2.4" />
  </>,
)
export const IcoRacha = hacer(
  <path d="M12 3c.8 3.6 5 5.2 5 10a5 5 0 0 1-10 0c0-2 .9-3.6 2-4.6.4 1.5 1.3 2.2 2 2.2C11 8.200 10.600 5.600 12 3z" />,
)
export const IcoReloj = hacer(
  <>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2M9.500 2.500h5" />
  </>,
)
export const IcoMicro = hacer(
  <>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
  </>,
)
export const IcoAltavoz = hacer(
  <>
    <path d="M4 9.500v5h3.5l4.500 4v-13l-4.500 4z" />
    <path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11" />
  </>,
)
export const IcoAltavozNo = hacer(
  <>
    <path d="M4 9.500v5h3.5l4.500 4v-13l-4.500 4z" />
    <path d="M16 9.500l5 5M21 9.500l-5 5" />
  </>,
)
export const IcoPausa = hacer(<path d="M8 5v14M16 5v14" />)
export const IcoPlay = hacer(<path d="M7 4.500v15l12-7.500z" />)
export const IcoCerrar = hacer(<path d="M6 6l12 12M18 6L6 18" />)
export const IcoTarjetas = hacer(
  <>
    <rect x="3" y="7" width="14" height="13" rx="2" />
    <path d="M7 4h12a2 2 0 0 1 2 2v11" />
  </>,
)
export const IcoOk = hacer(<path d="M5 12.500l4.500 4.500L19 7.500" />)
export const IcoAviso = hacer(<path d="M12 4L2.500 20h19zM12 10v5M12 17.500h.01" />)
export const IcoIdea = hacer(
  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.900.4-1.600 1-2.100A6 6 0 0 0 12 3z" />,
)
export const IcoFlecha = hacer(<path d="M5 12h14M13 6l6 6-6 6" />)

/** Pastilla (cápsula) roja o azul. */
export function Pastilla({ color = 'roja', className = 'h-9 w-9' }) {
  const c = color === 'roja' ? '#ff3b3b' : '#3ba7ff'
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <g transform="rotate(-38 18 18)">
        <rect x="4" y="11" width="28" height="14" rx="7" fill={c} />
        <path d="M18 11h7a7 7 0 0 1 0 14h-7z" fill="#000" opacity=".28" />
        <rect x="8" y="13.500" width="9" height="2.600" rx="1.300" fill="#fff" opacity=".55" />
        <rect x="4" y="11" width="28" height="14" rx="7" fill="none" stroke={c} strokeWidth="1" />
      </g>
    </svg>
  )
}
