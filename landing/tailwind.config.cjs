// Dipindahkan daripada konfigurasi inline Tailwind Play CDN (index.html).
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [__dirname + "/index.html", __dirname + "/assets/emvco.js"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Syne", "sans-serif"],
        sans: ['"Plus Jakarta Sans"', "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        gn: {
          orange: "#FF7A00",
          orangeDark: "#A94700",
          orangeLight: "#FFB347",
          apricot: "#FFE3C7",
          black: "#0A0A0A",
          surfaceDark: "#161616",
          concrete: "#F5F5F5",
          stone: "#EAEAE6",
        },
        deep: {
          950: "#030712",
          900: "#080c18",
          850: "#0d1322",
          800: "#131b2e",
          700: "#1c263d",
        },
        vibrant: {
          blue: "#3b82f6",
          blueGlow: "#60a5fa",
          cyan: "#06b6d4",
          emerald: "#10b981",
          violet: "#8b5cf6",
          amber: "#f59e0b",
        },
      },
      animation: {
        "orb-float-1": "orbFloat1 18s ease-in-out infinite",
        "orb-float-2": "orbFloat2 24s ease-in-out infinite",
        "orb-float-3": "orbFloat3 20s ease-in-out infinite",
        "pulse-slow": "pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
      keyframes: {
        orbFloat1: {
          "0%, 100%": { transform: "translate(0px, 0px) scale(1)" },
          "50%": { transform: "translate(80px, 40px) scale(1.15)" },
        },
        orbFloat2: {
          "0%, 100%": { transform: "translate(0px, 0px) scale(1)" },
          "50%": { transform: "translate(-60px, -50px) scale(1.1)" },
        },
        orbFloat3: {
          "0%, 100%": { transform: "translate(0px, 0px) scale(1)" },
          "50%": { transform: "translate(40px, -60px) scale(1.18)" },
        },
      },
    },
  },
};
