import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-dm-mono)", "ui-monospace", "monospace"],
        serif: ["var(--font-instrument-serif)", "Georgia", "serif"],
      },
      colors: {
        surface: {
          0: "#2b2622", // Warp canvas
          1: "#383330", // Warp canvas-soft
          2: "#3f3a36", // Warp raised / hairline tint
          line: "#3f3a36", // Warp 1px hairline
        },
        ink: {
          DEFAULT: "#f7f5f0",
          strong: "#dad2c1",
          body: "#c9c0ad",
          mute: "#aea69c",
        },
        accent: {
          DEFAULT: "#f7f5f0", // Off-white primary (no chromatic accent)
          hover: "#dad2c1",
        },
      },
      borderRadius: {
        sm: "3px",
        DEFAULT: "4px",
        md: "4px",
        lg: "4px",
        xl: "4px",
        "2xl": "6px",
      },
      boxShadow: {
        card: "none",
      },
    },
  },
  plugins: [],
};

export default config;
