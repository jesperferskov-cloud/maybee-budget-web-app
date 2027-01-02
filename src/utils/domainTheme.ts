import { BudgetDomain, BudgetMode } from '../types/budget';

export interface DomainThemeTokens {
  /** Primary muted text accent for the domain */
  text: string;
  /** Subtle surface tint for card headers and section bands */
  surfaceTint: string;
  /** Hairline border matching the domain surface */
  border: string;
  /** Active segmented control border */
  activeBorder: string;
  /** Subtle solid swatch / 2px accent indicator */
  swatch: string;
  /** Subtle row / hover tint */
  hoverBg: string;
}

export const DOMAIN_THEME: Record<BudgetMode, DomainThemeTokens> = {
  // Warm neutral / sand for Privat
  personal: {
    text: 'text-[#6B5E4F] dark:text-[#D6C7B5]',
    surfaceTint: 'bg-[#F7F5F2] dark:bg-[#1C1917]',
    border: 'border-[#E3DDD5] dark:border-[#342E28]',
    activeBorder: 'border-[#D3C9BC] dark:border-[#4B4239]',
    swatch: 'bg-[#8E7F6D] dark:bg-[#B8A692]',
    hoverBg: 'hover:bg-[#FAF9F7] dark:hover:bg-[#231F1C]',
  },
  // Cool slate / indigo for Virksomhed
  smb: {
    text: 'text-[#3A4C86] dark:text-[#93A8E8]',
    surfaceTint: 'bg-[#F2F4FA] dark:bg-[#141D33]',
    border: 'border-[#D5DDEC] dark:border-[#26355C]',
    activeBorder: 'border-[#BAC7E2] dark:border-[#384D82]',
    swatch: 'bg-[#4A5D9E] dark:bg-[#7A92D8]',
    hoverBg: 'hover:bg-[#F7F8FC] dark:hover:bg-[#1A2540]',
  },
};

export function getDomainTheme(domain: BudgetDomain): DomainThemeTokens {
  return domain === 'private' ? DOMAIN_THEME.personal : DOMAIN_THEME.smb;
}
