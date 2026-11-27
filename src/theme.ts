import { useColorScheme, useWindowDimensions } from 'react-native';

/**
 * The website's design system (flipmyfile/brand/tokens.json, frontend/tailwind.config.js):
 * brand red → orange → amber gradient, warm white surfaces, the dark "night" canvas of the hero,
 * Plus Jakarta Sans. Light follows the website pages; dark uses the night palette.
 */
const light = {
  background: '#FFFDFC',
  card: '#FFFFFF',
  cardMuted: '#FBF8F7',
  container: '#F6F1EF',
  border: '#EFE8E5',
  text: '#171717',
  textMuted: '#6B7280',
  brand: '#EF3E36',
  brandDeep: '#D92D20',
  brandSoft: '#FFE8E5',
  orange: '#F97316',
  amber: '#FFB020',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#BA1A1A',
  dangerSoft: '#FFDAD6',
  night: '#120D10',
  nightRaised: '#1F171C',
  shadow: '#171717',
};

const dark: typeof light = {
  background: '#120D10',
  card: '#1F171C',
  cardMuted: '#241A20',
  container: '#171014',
  border: '#2E2329',
  text: '#FAFAFA',
  textMuted: '#A8A0A4',
  brand: '#F0533F',
  brandDeep: '#EF3E36',
  brandSoft: '#3A1D1E',
  orange: '#FB923C',
  amber: '#FFB020',
  success: '#4ADE80',
  successSoft: '#12301F',
  warning: '#FBBF24',
  warningSoft: '#3A2E12',
  danger: '#F87171',
  dangerSoft: '#3B1717',
  night: '#0C0809',
  nightRaised: '#1F171C',
  shadow: '#000000',
};

export type Palette = typeof light;

export function useColors(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}
export const useIsDark = () => useColorScheme() === 'dark';

/** The brand gradient (135deg on the website): red → orange → amber. */
export const GRADIENT = ['#EF3E36', '#F97316', '#FFB020'] as const;
export const GRADIENT_LOCATIONS = [0, 0.55, 1] as const;
/** The logo square's two-stop gradient. */
export const MARK_GRADIENT = ['#EF3E36', '#F97316'] as const;
export const NIGHT = '#120D10';

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Plus Jakarta Sans faces, loaded in app/_layout.tsx (bundled with the app, so offline). */
export const FONT = {
  '400': 'Jakarta-400',
  '500': 'Jakarta-500',
  '600': 'Jakarta-600',
  '700': 'Jakarta-700',
  '800': 'Jakarta-800',
} as const;
export type Weight = keyof typeof FONT;

/** Soft card shadow like the website's shadow-card. */
export const cardShadow = (c: Palette) => ({
  shadowColor: c.shadow,
  shadowOpacity: 0.06,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
});

/**
 * Layout for the screen size: phones get 2 tool columns, small tablets 3, large tablets and
 * landscape 4. Content is capped so text lines and forms don't stretch across a tablet.
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : width >= 600 ? 3 : 2;
  const content = Math.min(width, width >= 1000 ? 980 : width >= 600 ? 760 : width);
  return { width, height, columns, content, tablet: width >= 600, gutter: width >= 600 ? 24 : 16 };
}
