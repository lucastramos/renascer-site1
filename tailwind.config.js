/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Superfícies (tema claro, fundo branco)
        canvas: '#FFFFFF',
        panel: '#FFFFFF',
        muted: '#F6F5F2',
        line: '#E7E4DE',
        'line-strong': '#D6D2CA',
        // Texto
        ink: {
          DEFAULT: '#1A1A1A',
          soft: '#5F5A52',
          faint: '#9A948A',
        },
        // Dourado da marca (tons claros = fundos suaves, tons escuros = texto)
        brand: {
          50: '#FBF6E9',
          100: '#F6EBCB',
          200: '#EBD594',
          300: '#DDBB5E',
          400: '#D4A537',
          500: '#C29227',
          600: '#A87B1C',
          700: '#8A6416',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 10px 30px -12px rgba(184, 134, 42, 0.45)',
        card: '0 1px 2px rgba(26, 26, 26, 0.04), 0 4px 16px -8px rgba(26, 26, 26, 0.08)',
      },
    },
  },
  plugins: [],
};
