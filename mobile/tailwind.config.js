const channel = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: channel('background'),
        foreground: channel('foreground'),
        card: channel('card'),
        'card-foreground': channel('card-foreground'),
        surface: channel('surface'),
        elevated: channel('elevated'),
        primary: {
          DEFAULT: channel('primary'),
          foreground: channel('primary-foreground'),
        },
        secondary: {
          DEFAULT: channel('secondary'),
          foreground: channel('secondary-foreground'),
        },
        muted: {
          DEFAULT: channel('muted'),
          foreground: channel('muted-foreground'),
        },
        accent: {
          DEFAULT: channel('accent'),
          foreground: channel('accent-foreground'),
        },
        destructive: {
          DEFAULT: channel('destructive'),
          foreground: channel('destructive-foreground'),
        },
        success: channel('success'),
        warning: channel('warning'),
        info: channel('info'),
        border: channel('border'),
        divider: channel('divider'),
        input: channel('input'),
        ring: channel('ring'),
        overlay: channel('overlay'),
      },
      /**
       * Radius shkalasi. Mobil web'dan bir oz yumshoqroq, lekin ikki baravar
       * emas — ilgari kartalar 20px, tugmalar 16px edi va ekranda beshta
       * har xil burchak yonma-yon turardi.
       *
       * Uch rol + pill, boshqasi ishlatilmasin:
       *   konteyner (karta/varaq)  → `rounded-2xl`  14px
       *   boshqaruv (tugma/input)  → `rounded-xl`   12px
       *   kichik ikonka o'rami     → `rounded-lg`   10px
       *   pill (badge/avatar/FAB)  → `rounded-full`
       */
      borderRadius: {
        sm: '6px',
        md: '8px',
        lg: '10px',
        xl: '12px',
        '2xl': '14px',
        '3xl': '20px',
      },
      /** 4pt panjara. */
      spacing: {
        4.5: '18px',
        13: '52px',
        15: '60px',
        18: '72px',
        22: '88px',
      },
      fontFamily: {
        sans: ['Jakarta_400Regular'],
        medium: ['Jakarta_500Medium'],
        semibold: ['Jakarta_600SemiBold'],
        bold: ['Jakarta_700Bold'],
      },
      /**
       * To'liq shaffoflik shkalasi. Standart Tailwind faqat 5 qadamli
       * qiymatlarni bilardi — `bg-primary/12` jimgina tushib qolib, nishon
       * foni shaffof bo'lib qolgan edi (holat pillalari matnga aylangandi).
       */
      opacity: Object.fromEntries(
        Array.from({ length: 101 }, (_, i) => [i, String(i / 100)]),
      ),
      fontSize: {
        // Mobil tipografiya: tana matni hech qachon 15px dan kichik emas.
        '2xs': ['11px', { lineHeight: '14px' }],
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['13px', { lineHeight: '18px' }],
        base: ['15px', { lineHeight: '21px' }],
        md: ['16px', { lineHeight: '23px' }],
        lg: ['18px', { lineHeight: '25px' }],
        xl: ['20px', { lineHeight: '27px' }],
        '2xl': ['24px', { lineHeight: '31px' }],
        '3xl': ['28px', { lineHeight: '35px' }],
        '4xl': ['34px', { lineHeight: '41px' }],
      },
    },
  },
  plugins: [],
};
