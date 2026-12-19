/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#060911',
          900: '#0A0F1B',
          850: '#0F1625',
          800: '#141D30',
          700: '#1E2940',
          600: '#2D3B59',
        },
        cyanpulse: {
          400: '#22D3EE',
          500: '#06B6D4',
        },
      },
      boxShadow: {
        glow: '0 0 28px rgba(34, 211, 238, 0.14)',
        indigoGlow: '0 0 32px rgba(99, 102, 241, 0.18)',
      },
    },
  },
  plugins: [],
};
