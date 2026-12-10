// Mêmes tokens que le web (charte graphique) : ils viennent de packages/shared.
// Tailwind 3 charge ce fichier avec jiti, qui lit directement le TypeScript du paquet partagé.
const { colors, radius } = require('@loumybox/shared/theme');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  // L'app est en thème clair seulement (app.json). Avec la valeur par défaut, « media »,
  // NativeWind lève une erreur au chargement de la version web en développement.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        foreground: colors.foreground,
        muted: colors.muted,
        primary: { DEFAULT: colors.primary, foreground: colors.primaryForeground },
        sand: colors.sand,
        background: colors.background,
        card: colors.card,
        border: colors.border,
        status: colors.status,
      },
      borderRadius: {
        control: `${radius.control}px`,
        card: `${radius.card}px`,
        sheet: `${radius.sheet}px`,
      },
      fontFamily: {
        serif: ['CormorantGaramond_400Regular'],
        sans: ['Inter_400Regular'],
        medium: ['Inter_500Medium'],
        semibold: ['Inter_600SemiBold'],
      },
      // Tailles mobiles de la charte (taille / interligne).
      fontSize: {
        'screen-title': ['28px', '34px'],
        'section-title': ['22px', '28px'],
        subtitle: ['17px', '24px'],
        body: ['16px', '24px'],
        label: ['14px', '20px'],
        small: ['12px', '16px'],
      },
    },
  },
  plugins: [],
};
