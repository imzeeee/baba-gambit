/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B0D14', panel: '#151926', edge: '#2B334E',
        signal: '#2EC4B6', danger: '#E63946', piece: '#F4B942',
      },
      fontFamily: { mono: ['Consolas', 'SFMono-Regular', 'Microsoft YaHei', 'monospace'] },
    },
  },
  plugins: [],
};
