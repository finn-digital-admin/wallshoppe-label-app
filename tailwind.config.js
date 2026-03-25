/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          green: "#2d4a2d",
          tan: "#f5f0e8",
          warm: "#e8ddd0",
        },
      },
    },
  },
  plugins: [],
};
