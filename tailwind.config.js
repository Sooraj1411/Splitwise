/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#58CC02',
        secondary: '#1CB0F6',
        dark: '#1A1A1A',
      }
    },
  },
  plugins: [],
}
