import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#1A73E8",
          "primary-dark": "#0F4FB8",
          navy: "#0E1F3A",
          warm: "#F59E0B",
        },
        bg: "#F7F9FC",
        line: "#E4E8EF",
        muted: "#6B7280",
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
