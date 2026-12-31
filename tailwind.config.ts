import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cleave: {
          bg: "#121316",
          surface: "#1a1c21",
          elevated: "#23262d",
          border: "#2e323b",
          play: "#00b06f",
          "play-hover": "#009960",
        },
      },
    },
  },
  plugins: [],
};

export default config;
