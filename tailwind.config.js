/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: { colors: { gold: '#D7BF5F', ink: '#0A0A0A' } } },
  corePlugins: { preflight: false },
  plugins: [],
};
