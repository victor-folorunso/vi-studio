// Apple-style colour palette (shade 500 = the iOS system colour). Keep identical to compiler/src/vocab.ts (COLOR_PALETTE, COLOR_ALIASES).
// `red` alone = shade 500. `white` and `black` have no shades.

export const COLOR_SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export const COLOR_PALETTE: Record<string, Record<number, string>> = {
  red: { 50: '#FFEFEE', 100: '#FFDCDA', 200: '#FFB8B4', 300: '#FF938D', 400: '#FF665E', 500: '#FF3B30', 600: '#E0342A', 700: '#BF2C24', 800: '#9E251E', 900: '#7A1C17' },
  pink: { 50: '#FFEEF1', 100: '#FFD9E0', 200: '#FFB3C2', 300: '#FF8CA2', 400: '#FF5B7A', 500: '#FF2D55', 600: '#E0284B', 700: '#BF2240', 800: '#9E1C35', 900: '#7A1629' },
  purple: { 50: '#F9F1FC', 100: '#F1E0F9', 200: '#E2C1F3', 300: '#D3A0ED', 400: '#C178E5', 500: '#AF52DE', 600: '#9A48C3', 700: '#833EA7', 800: '#6D338A', 900: '#54276B' },
  blue: { 50: '#EBF4FF', 100: '#D1E7FF', 200: '#A3CFFF', 300: '#73B6FF', 400: '#3897FF', 500: '#007AFF', 600: '#006BE0', 700: '#005CBF', 800: '#004C9E', 900: '#003B7A' },
  green: { 50: '#EFFBF2', 100: '#DAF5E1', 200: '#B6EBC3', 300: '#8FE0A4', 400: '#61D37E', 500: '#34C759', 600: '#2EAF4E', 700: '#279543', 800: '#207B37', 900: '#19602B' },
  yellow: { 50: '#FFFBEB', 100: '#FFF6D1', 200: '#FFEDA3', 300: '#FFE373', 400: '#FFD738', 500: '#FFCC00', 600: '#E0B400', 700: '#BF9900', 800: '#9E7E00', 900: '#7A6200' },
  orange: { 50: '#FFF7EB', 100: '#FFECD1', 200: '#FFD9A3', 300: '#FFC573', 400: '#FFAC38', 500: '#FF9500', 600: '#E08300', 700: '#BF7000', 800: '#9E5C00', 900: '#7A4800' },
  gray: { 50: '#F9F9FB', 100: '#F2F2F7', 200: '#E5E5EA', 300: '#D1D1D6', 400: '#AEAEB2', 500: '#8E8E93', 600: '#636366', 700: '#48484A', 800: '#3A3A3C', 900: '#1C1C1E' },
  white: { 500: '#FFFFFF' },
  black: { 500: '#000000' },
};
export const COLOR_ALIASES: Record<string, string> = { grey: 'gray' };
