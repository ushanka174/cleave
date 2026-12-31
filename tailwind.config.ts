import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        surface: {
          0: "#0f1012",
          1: "#16171a",
          2: "#1e2024",
          line: "#2a2d33",
        },
        accent: {
          DEFAULT: "#00a25e",
          hover: "#008f53",
        },
      },
    },
  },
  plugins: [],
};

export default config;
