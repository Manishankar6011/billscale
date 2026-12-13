/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      gridTemplateColumns: {
        '24': 'repeat(24, minmax(0, 1fr))',
      },
      colors: {
        // 60% Main Surface (Off-White / Soft Gray-White)
        surface: {
          DEFAULT: '#F6F8FB',
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
        },
        // 30% Secondary Structure (Navy Blue & Shades)
        navy: {
          50: '#F2F6FC',
          100: '#E8EFF8',
          200: '#C9DAEE',
          300: '#9AB8DE',
          400: '#648EC7',
          500: '#3A6BB0',
          600: '#28528F',
          700: '#1D3F72',
          800: '#132D52',
          900: '#0B1F3A',
          950: '#071426',
        },
        // 10% Accent Color (Vibrant Warm Orange for CTAs & Highlights)
        accent: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
          800: '#9A3412',
          900: '#7C2D12',
        },
        primary: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
          800: '#9A3412',
          900: '#7C2D12',
          950: '#431407',
        },
      },
    },
  },
  plugins: [],
}
