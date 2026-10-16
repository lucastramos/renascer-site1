/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Amarelo ouro — cor de destaque
        brand: {
          50: '#FFF9E6',
          100: '#FEF0C3',
          200: '#FDE18A',
          300: '#F9CD4B',
          400: '#F2BA1F',
          500: '#D9A307',
          600: '#B38502',
          700: '#8A6603',
        },
        // Grafite — texto
        ink: {
          DEFAULT: '#1F2328',
          soft: '#5B6270',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
