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

export function getDomainForMode(mode: BudgetMode): BudgetDomain {
  return mode === 'personal' ? 'private' : 'business';
}

export function getModeForDomain(domain: BudgetDomain): BudgetMode {
  return domain === 'private' ? 'personal' : 'smb';
}

export const DOMAIN_THEME: Record<BudgetMode, DomainThemeTokens> = {
  // Warm neutral / sand for Privat
  personal: {
    text: 'text-[#6B5E4F]',
    surfaceTint: 'bg-[#F7F5F2]',
    border: 'border-[#E3DDD5]',
    activeBorder: 'border-[#D3C9BC]',
    swatch: 'bg-[#8E7F6D]',
    hoverBg: 'hover:bg-[#FAF9F7]',
  },
  // Cool slate / indigo for Virksomhed
  smb: {
    text: 'text-[#3A4C86]',
    surfaceTint: 'bg-[#F2F4FA]',
    border: 'border-[#D5DDEC]',
    activeBorder: 'border-[#BAC7E2]',
    swatch: 'bg-[#4A5D9E]',
    hoverBg: 'hover:bg-[#F7F8FC]',
  },
};

export function getDomainTheme(domain: BudgetDomain): DomainThemeTokens {
  return domain === 'private' ? DOMAIN_THEME.personal : DOMAIN_THEME.smb;
}
