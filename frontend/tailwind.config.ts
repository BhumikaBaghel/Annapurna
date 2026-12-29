import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        saffron: {
          50: "#fff8ed",
          100: "#ffefd4",
          200: "#ffdca8",
          500: "#ea580c",
          600: "#c2410c",
          700: "#9a3412",
        },
        cream: {
          50: "#fdfbf7",
          100: "#f8f3ea",
          200: "#efe5d4",
        },
      },
    },
  },
  plugins: [],
};

export default config;
