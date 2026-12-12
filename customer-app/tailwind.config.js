/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bdblue: {
          600: "#0033a0",
          700: "#00267a",
        },
        bdred: {
          600: "#d40511",
          700: "#b0040e",
        },
      },
    },
  },
  plugins: [],
};
