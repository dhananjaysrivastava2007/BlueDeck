/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bdblue: {
          50: "#eff5ff",
          100: "#dbe8fe",
          500: "#0055d4",
          600: "#0033a0",
          700: "#00267a",
          800: "#001b57",
          900: "#00123d",
        },
        bdred: {
          50: "#fff1f2",
          100: "#ffe0e3",
          500: "#e31837",
          600: "#d40511",
          700: "#b0040e",
        },
      },
    },
  },
  plugins: [],
};
