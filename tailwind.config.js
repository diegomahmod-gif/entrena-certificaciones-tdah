/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Fósforo verde de terminal. 500 es el verde "puro" de la lluvia.
        fosforo: {
          50: '#effff1',
          100: '#d9f7df',
          200: '#b5efc1',
          300: '#8fd9a0',
          400: '#4dff7c',
          500: '#00ff41',
          600: '#00c936',
          700: '#008f11',
          800: '#005c14',
          900: '#003b00',
          950: '#011a06',
        },
        vacio: '#000500', // fondo
        panel: '#010d05', // tarjetas
        // 'claro' es para rótulos pequeños sobre fondo oscuro (más contraste).
        peligro: { DEFAULT: '#ff5252', claro: '#ff8a80' },
        ambar: '#ffb000',
        senal: '#5cc8ff',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        fosforo: '0 0 0 1px rgba(0,255,65,.35), 0 0 18px rgba(0,255,65,.18)',
        'fosforo-fuerte': '0 0 0 1px rgba(0,255,65,.7), 0 0 28px rgba(0,255,65,.35)',
      },
    },
  },
  plugins: [],
}
