/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        luma: {
          bg0: "#f7f2fc",
          bg: "#fffaff",
          card: "rgba(255,255,255,0.42)",
          ink: "#2b2342",
          muted: "#6f6689",
          accent: "#d65397",
          accent2: "#7c63d8",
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
        soft: "0 14px 40px rgba(112,92,170,0.16)",
        glow: "0 0 34px rgba(226,120,184,0.22), inset 0 1px 0 rgba(255,255,255,0.7)",
      },
    },
  },
  plugins: [],
};
