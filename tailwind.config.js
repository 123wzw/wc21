/** @type {import('tailwindcss').Config} */

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: {
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
        '2xl': '1440px',
      },
    },
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        sans: ['PingFang SC', 'Microsoft YaHei', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          50: '#f1f5f9',
          100: '#cbd5e1',
          200: '#94a3b8',
          300: '#64748b',
          400: '#475569',
          500: '#334155',
          600: '#1e293b',
          700: '#0f172a',
          800: '#0B1120',
          900: '#060912',
        },
        accent: {
          DEFAULT: '#00D4FF',
          50: '#e6faff',
          100: '#b8f0ff',
          500: '#00D4FF',
          600: '#00b8e0',
          700: '#0093b4',
        },
        violet: {
          DEFAULT: '#7C3AED',
          500: '#7C3AED',
          600: '#6d28d9',
          700: '#5b21b6',
        },
        danger: {
          DEFAULT: '#EF4444',
          500: '#EF4444',
          600: '#DC2626',
        },
        warning: {
          DEFAULT: '#F59E0B',
          500: '#F59E0B',
          600: '#D97706',
        },
        alert: {
          orange: '#F97316',
        },
        success: {
          DEFAULT: '#10B981',
          500: '#10B981',
        },
      },
      backgroundImage: {
        'grad-primary': 'linear-gradient(135deg, #00D4FF 0%, #7C3AED 100%)',
        'grad-primary-soft': 'linear-gradient(135deg, rgba(0,212,255,0.18) 0%, rgba(124,58,237,0.18) 100%)',
        'radar': 'radial-gradient(circle, rgba(0,212,255,0.25) 0%, rgba(0,212,255,0) 70%)',
        'grid-glow':
          'linear-gradient(rgba(0,212,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,255,0.08) 1px, transparent 1px)',
      },
      backgroundSize: {
        grid: '24px 24px',
      },
      boxShadow: {
        glow: '0 0 24px rgba(0,212,255,0.35)',
        'glow-violet': '0 0 32px rgba(124,58,237,0.45)',
        card: '0 8px 24px rgba(0,0,0,0.35)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pulseSoft: {
          '0%,100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.6', transform: 'scale(1.04)' },
        },
        floatIn: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(24px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        radar: {
          '0%': { transform: 'scale(0.6)', opacity: '0.9' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: {
        shimmer: 'shimmer 2.4s linear infinite',
        pulseSoft: 'pulseSoft 2.2s ease-in-out infinite',
        floatIn: 'floatIn 0.5s ease-out both',
        slideInRight: 'slideInRight 0.55s cubic-bezier(.2,.7,.2,1) both',
        radar: 'radar 2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
