/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"IBM Plex Mono"', '"SFMono-Regular"', 'Consolas', 'monospace'],
        panel: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        instrument: '0 32px 90px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255,255,255,0.07)',
        key: '0 4px 0 #080b0e, 0 7px 18px rgba(0,0,0,0.28)',
      },
    },
  },
  plugins: [],
}
