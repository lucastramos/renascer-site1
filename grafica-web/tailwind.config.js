/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Superfícies (tema escuro da marca)
        canvas: '#0B0B0C',
        panel: '#151517',
        muted: '#1D1D20',
        line: '#2B2B30',
        'line-strong': '#3B3B41',
        // Texto
        ink: {
          DEFAULT: '#F3EFE6',
          soft: '#A7A196',
          faint: '#6E6A63',
        },
        // Dourado — cor de destaque (tons claros = texto, tons escuros = fundos suaves)
        brand: {
          50: '#211B0D',
          100: '#2D2510',
          200: '#4D3E18',
          300: '#8C6C24',
          400: '#D9AE45',
          500: '#E8C463',
          600: '#E6C066',
          700: '#F0D58C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 10px 40px -12px rgba(217, 174, 69, 0.45)',
      },
    },
  },
  plugins: [],
};
