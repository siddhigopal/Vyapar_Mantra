/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          purple: '#7047E8',
          deep: '#37216B',
          cyan: '#54D6D0',
          bg: '#F6F7FB',
          sidebar: '#111118',
          text: '#20202A',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 10px 30px -10px rgba(55, 33, 107, 0.08)',
        card: '0 4px 20px -2px rgba(17, 17, 24, 0.05)',
        glow: '0 10px 25px -5px rgba(112, 71, 232, 0.35)',
      },
    },
  },
  plugins: [],
};
