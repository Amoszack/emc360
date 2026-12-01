import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import officialCrestImg from '../assets/images/emc_coat_of_arms.png';
import officialFullLogoImg from '../assets/images/emc_official_logo.png';
import officialFlagImg from '../assets/images/emc_official_flag_1791994661127.jpg';
import heroLandscapeImg from '../assets/images/emc_rift_valley_hero_1791994662895.jpg';
import emcWebsiteLogoImg from '../assets/images/emc_website_logo.png';
import itenBWebsiteImg from '../assets/images/iten_b_website.jpg';
import itenImg from '../assets/images/website/iten-img.jpg';
import itenAffordableHousingImg from '../assets/images/website/iten-affordable-housing.jpeg';
import itenMarketEspImg from '../assets/images/website/iten-market-esp.jpeg';
import cheranganyImg from '../assets/images/website/cherangany-ecosystem.jpg';
import mashujaaDayImg from '../assets/images/website/mashujaa-day.jpeg';

export interface BrandColorTokens {
  primary: string;         // Primary forest green (#14532D)
  primaryHover: string;    // #166534
  primaryDark: string;     // #052E16
  primaryLight: string;    // #F0FDF4
  gold: string;            // Gold accent (#D4A72C)
  goldHover: string;       // #B88E1C
  goldLight: string;       // #FEF9C3
  ochre: string;           // Official flag ochre / brown (#8B4513)
  background: string;      // Light neutral background (#F3F5F4)
  surface: string;         // White (#FFFFFF)
  text: string;            // Dark text (#24332B)
  textMuted: string;       // Muted slate (#52665A)
  border: string;          // Borders (#DCE3DE)
  borderSubtle: string;    // Subtle hairline (#E8ECE9)
}

export interface AssetVerificationItem {
  name: string;
  category: 'emblem' | 'flag' | 'colors' | 'typography' | 'motto' | 'tagline';
  status: 'verified' | 'provisional' | 'custom_uploaded';
  source: string;
  notes: string;
  specifications: string;
}

export interface OfficialMediaItem {
  id: string;
  title: string;
  category: string;
  sourceUrl: string;
  localUrl: string;
  type: 'photo' | 'video';
  description: string;
  credit: string;
}

export const OFFICIAL_WEBSITE_MEDIA: OfficialMediaItem[] = [
  {
    id: 'media-iten-escarpment',
    title: 'Iten Great Rift Valley Escarpment',
    category: 'Landscape & Tourism',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/plugins/emc-banner/img/iten-b.jpg',
    localUrl: itenBWebsiteImg,
    type: 'photo',
    description: 'Breathtaking high-altitude vista of the Great Rift Valley and Kerio Valley escarpment overlooking Iten.',
    credit: 'County Government of Elgeyo-Marakwet Official Portal (elgeyomarakwet.go.ke)',
  },
  {
    id: 'media-iten-panoramic',
    title: 'Iten High Altitude Sports Training Hub',
    category: 'Home of Champions',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/uploads/2019/03/iten-img.jpg',
    localUrl: itenImg,
    type: 'photo',
    description: 'High-altitude training center and town skyline perched atop the Kerio Valley escarpment.',
    credit: 'County Government of Elgeyo-Marakwet Official Portal (elgeyomarakwet.go.ke)',
  },
  {
    id: 'media-cherangany-forest',
    title: "Rehabilitation of Cherang'any Forest Ecosystem",
    category: 'Environment & Climate',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/uploads/2025/05/490809038_696216729588449_8381846454753927714_n.jpg',
    localUrl: cheranganyImg,
    type: 'photo',
    description: "SH 690 million rehabilitation project securing vital water towers and ecological biodiversity in Cherang'any.",
    credit: 'County Department of Environment, Water & Climate Change',
  },
  {
    id: 'media-affordable-housing',
    title: 'Iten Affordable Housing Infrastructure Project',
    category: 'Infrastructure & Urban Dev',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/uploads/2026/10/iten-affordable-housing-600x403.jpeg',
    localUrl: itenAffordableHousingImg,
    type: 'photo',
    description: 'Devolved urban renewal and affordable housing units expanding social amenities in Iten Municipality.',
    credit: 'Iten Municipality & County Infrastructure Directorate',
  },
  {
    id: 'media-esp-market',
    title: 'Iten Economic Stimulus (ESP) Modern Market',
    category: 'Trade & Commerce',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/uploads/2026/10/iten-market-esp-600x403.jpeg',
    localUrl: itenMarketEspImg,
    type: 'photo',
    description: 'Modernized market facility supporting local farmers, traders, and small enterprise commercialization.',
    credit: 'Department of Trade, Industrialization & Cooperative Development',
  },
  {
    id: 'media-mashujaa-day',
    title: 'County Devolution & Mashujaa Celebrations',
    category: 'Civic & Culture',
    sourceUrl: 'https://elgeyomarakwet.go.ke/wp-content/uploads/2026/10/mashujaa-daaaay-600x403.jpeg',
    localUrl: mashujaaDayImg,
    type: 'photo',
    description: 'Celebrating local sports legends, agricultural champions, and community development heroes.',
    credit: 'Office of the Governor · Press & Media Service',
  },
  {
    id: 'media-county-video',
    title: 'Elgeyo Marakwet Public Participation & Citizen Governance',
    category: 'Devolved Governance Video',
    sourceUrl: 'https://youtu.be/qjvXmTvnyNo',
    localUrl: 'https://www.youtube-nocookie.com/embed/qjvXmTvnyNo?autoplay=1&mute=1&loop=1&playlist=qjvXmTvnyNo&controls=0&showinfo=0&modestbranding=1&playsinline=1&enablejsapi=1',
    type: 'video',
    description: 'Official video featured on elgeyomarakwet.go.ke highlighting participatory budgeting and grassroots engagement.',
    credit: 'Elgeyo Marakwet County Press Service',
  },
];

export interface BrandConfig {
  institutionName: string;
  platformName: string;
  fullPlatformTitle: string;
  platformTagline: string;
  countyMotto: string;
  countyCode: string;
  headquarters: string;
  officialCrestUrl: string;
  officialFullLogoUrl: string;
  officialFlagUrl: string;
  heroLandscapeUrl: string;
  customCrestUrl?: string;
  customFlagUrl?: string;
  colors: BrandColorTokens;
}

const DEFAULT_BRAND_COLORS: BrandColorTokens = {
  primary: '#14532D',
  primaryHover: '#166534',
  primaryDark: '#052E16',
  primaryLight: '#F0FDF4',
  gold: '#D4A72C',
  goldHover: '#B88E1C',
  goldLight: '#FEF9C3',
  ochre: '#8B4513',
  background: '#F3F5F4',
  surface: '#FFFFFF',
  text: '#24332B',
  textMuted: '#52665A',
  border: '#DCE3DE',
  borderSubtle: '#E8ECE9',
};

const DEFAULT_BRAND_CONFIG: BrandConfig = {
  institutionName: 'County Government of Elgeyo-Marakwet',
  platformName: 'EMC 360',
  fullPlatformTitle: 'EMC 360 — Elgeyo-Marakwet County Government Management System',
  platformTagline: 'One County. One System. Informed Decisions. Better Services.',
  countyMotto: 'County of Champions',
  countyCode: '028',
  headquarters: 'Iten, Elgeyo-Marakwet County, Republic of Kenya',
  officialCrestUrl: emcWebsiteLogoImg,
  officialFullLogoUrl: emcWebsiteLogoImg,
  officialFlagUrl: officialFlagImg,
  heroLandscapeUrl: itenBWebsiteImg,
  colors: DEFAULT_BRAND_COLORS,
};

export const VERIFIED_BRAND_REGISTRY: AssetVerificationItem[] = [
  {
    name: 'Official County Coat of Arms / Emblem (elgeyomarakwet.go.ke)',
    category: 'emblem',
    status: 'verified',
    source: 'Official County Portal (https://elgeyomarakwet.go.ke/wp-content/uploads/2019/03/emc-logo-2.png)',
    notes: 'Official County Government of Champions emblem featuring long-distance champion runner, Great Rift Valley escarpment, wheat sheaves, and "County of Champions" banner as applied on elgeyomarakwet.go.ke.',
    specifications: 'Authentic vector/raster logo from official county website header; gold bezel border with high-relief devolution insignia.',
  },
  {
    name: 'Official County Flag',
    category: 'flag',
    status: 'verified',
    source: 'Elgeyo Marakwet County Flag, Emblems and Names Act, 2014',
    notes: 'Horizontal tricolor: Ochre (brown) top band, pure white central band with official emblem, and deep forest green bottom band in equal thirds.',
    specifications: '3:2 aspect ratio; horizontal bands (Ochre #8B4513, White #FFFFFF, Forest Green #14532D) with coat of arms centered.',
  },
  {
    name: 'Official County Motto',
    category: 'motto',
    status: 'verified',
    source: 'County Constitution & Official Governance Registry',
    notes: '"County of Champions" — celebrating Iten as the world capital of distance running and athletic excellence.',
    specifications: 'Title case or Small Caps; prominent display on ceremonial seals, official letterheads, and top navigation.',
  },
  {
    name: 'Platform Digital Tagline',
    category: 'tagline',
    status: 'verified',
    source: 'EMC 360 Institutional Platform Directive',
    notes: '"One County. One System. Informed Decisions. Better Services." — encapsulating unified digital governance.',
    specifications: 'Rendered alongside EMC 360 wordmark on public portal, header brand lockup, and official documentation.',
  },
  {
    name: 'Executive Digital UI Palette',
    category: 'colors',
    status: 'verified',
    source: 'elgeyomarakwet.go.ke theme styles and county brand guidelines',
    notes: 'Official interface palette configured from verified website & flag colors: Primary Forest Green (#14532D), Gold Accent (#D4A72C), Light Background (#F3F5F4), Dark Text (#24332B), Borders (#DCE3DE).',
    specifications: 'Configurable design tokens via CSS custom properties (--emc-primary, --emc-gold, --emc-bg, --emc-text, --emc-border).',
  },
  {
    name: 'Platform Typography Hierarchy (Lato & Open Sans)',
    category: 'typography',
    status: 'verified',
    source: 'elgeyomarakwet.go.ke official county portal styles',
    notes: 'Lato ("Lato", "Open Sans", "Roboto", sans-serif) is the primary display, heading, navigation, body, and GIS font across the platform, paired with Open Sans for strong emphasis, table headers, and metadata, with tabular numerals for financial figures and KPIs.',
    specifications: 'Primary: Lato (300, 400, 700, 900); Secondary Emphasis & Metadata: Open Sans (300, 400, 600, 700); Fallback: Roboto; Tabular Numerals: font-variant-numeric tabular-nums.',
  },
];

interface BrandContextType {
  brand: BrandConfig;
  activeCrestUrl: string;
  activeFlagUrl: string;
  updateColorToken: (key: keyof BrandColorTokens, value: string) => void;
  updateBrandField: (key: keyof BrandConfig, value: string) => void;
  uploadCustomAsset: (type: 'crest' | 'flag', dataUrl: string) => void;
  removeCustomAsset: (type: 'crest' | 'flag') => void;
  resetToDefaults: () => void;
  verificationRegistry: AssetVerificationItem[];
}

const BrandContext = createContext<BrandContextType | undefined>(undefined);

const STORAGE_KEY = 'emc360_county_brand_v6';

export const BrandProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [brand, setBrand] = useState<BrandConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_BRAND_CONFIG,
          ...parsed,
          colors: { ...DEFAULT_BRAND_COLORS, ...(parsed.colors || {}) },
          officialCrestUrl: emcWebsiteLogoImg,
          officialFullLogoUrl: emcWebsiteLogoImg,
          officialFlagUrl: officialFlagImg,
          heroLandscapeUrl: itenBWebsiteImg,
        };
      }
    } catch (e) {
      console.warn('Could not read brand config from localStorage', e);
    }
    return DEFAULT_BRAND_CONFIG;
  });

  // Apply colors dynamically to CSS root variables
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--emc-primary', brand.colors.primary);
    root.style.setProperty('--emc-primary-hover', brand.colors.primaryHover);
    root.style.setProperty('--emc-primary-dark', brand.colors.primaryDark);
    root.style.setProperty('--emc-primary-light', brand.colors.primaryLight);
    root.style.setProperty('--emc-gold', brand.colors.gold);
    root.style.setProperty('--emc-gold-hover', brand.colors.goldHover);
    root.style.setProperty('--emc-gold-light', brand.colors.goldLight);
    root.style.setProperty('--emc-ochre', brand.colors.ochre);
    root.style.setProperty('--emc-bg', brand.colors.background);
    root.style.setProperty('--emc-surface', brand.colors.surface);
    root.style.setProperty('--emc-text', brand.colors.text);
    root.style.setProperty('--emc-text-muted', brand.colors.textMuted);
    root.style.setProperty('--emc-border', brand.colors.border);
    root.style.setProperty('--emc-border-subtle', brand.colors.borderSubtle);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(brand));
    } catch (e) {
      console.warn('Could not persist brand config', e);
    }
  }, [brand]);

  const updateColorToken = (key: keyof BrandColorTokens, value: string) => {
    setBrand(prev => ({
      ...prev,
      colors: {
        ...prev.colors,
        [key]: value,
      },
    }));
  };

  const updateBrandField = (key: keyof BrandConfig, value: string) => {
    setBrand(prev => ({
      ...prev,
      [key]: value,
    }));
  };

  const uploadCustomAsset = (type: 'crest' | 'flag', dataUrl: string) => {
    setBrand(prev => ({
      ...prev,
      [type === 'crest' ? 'customCrestUrl' : 'customFlagUrl']: dataUrl,
    }));
  };

  const removeCustomAsset = (type: 'crest' | 'flag') => {
    setBrand(prev => {
      const next = { ...prev };
      if (type === 'crest') delete next.customCrestUrl;
      if (type === 'flag') delete next.customFlagUrl;
      return next;
    });
  };

  const resetToDefaults = () => {
    setBrand(DEFAULT_BRAND_CONFIG);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  const activeCrestUrl = brand.customCrestUrl || brand.officialCrestUrl;
  const activeFlagUrl = brand.customFlagUrl || brand.officialFlagUrl;

  const verificationRegistry = VERIFIED_BRAND_REGISTRY.map(item => {
    if (item.category === 'emblem' && brand.customCrestUrl) {
      return {
        ...item,
        status: 'custom_uploaded' as const,
        notes: 'Custom administrator-uploaded seal active. Default official crest available.',
      };
    }
    if (item.category === 'flag' && brand.customFlagUrl) {
      return {
        ...item,
        status: 'custom_uploaded' as const,
        notes: 'Custom administrator-uploaded flag active. Default official flag available.',
      };
    }
    return item;
  });

  return (
    <BrandContext.Provider
      value={{
        brand,
        activeCrestUrl,
        activeFlagUrl,
        updateColorToken,
        updateBrandField,
        uploadCustomAsset,
        removeCustomAsset,
        resetToDefaults,
        verificationRegistry,
      }}
    >
      {children}
    </BrandContext.Provider>
  );
};

export const useBrand = () => {
  const context = useContext(BrandContext);
  if (!context) {
    throw new Error('useBrand must be used within a BrandProvider');
  }
  return context;
};
