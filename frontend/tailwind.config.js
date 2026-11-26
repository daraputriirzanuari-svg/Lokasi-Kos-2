/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#18332d',
        forest: '#23644f',
        mint: '#eaf2ed',
        canvas: '#f6f7f5'
      },
      boxShadow: {
        card: '0 12px 38px rgba(24, 51, 45, 0.09)'
      }
    }
  },
  plugins: []
};
