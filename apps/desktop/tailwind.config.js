/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        luma: {
          bg0: "#0e0d1b",
          bg: "#19172c",
          card: "rgba(255,255,255,0.07)",
          ink: "#f7f4ff",
          muted: "#b9b2dc",
          accent: "#ff9ec7",
          accent2: "#b69cff",
        },
      },
      fontFamily: {
        rounded: [
          "Quicksand",
          "Nunito",
          "ui-rounded",
          "Segoe UI",
          "system-ui",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 14px 44px rgba(4,3,15,0.36)",
        glow: "0 0 40px rgba(255,158,199,0.28), inset 0 1px 0 rgba(255,255,255,0.28)",
      },
    },
  },
  plugins: [],
};
