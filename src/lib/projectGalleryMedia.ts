import type { ProjectGalleryPhoto, SubcountyProjectRecord } from '../types';

import escarpmentRoadImg from '../assets/images/project_escarpment_road_1794596247433.jpg';
import riverBridgeImg from '../assets/images/project_river_bridge_1794596248031.jpg';
import waterIntakeImg from '../assets/images/project_water_intake_1794596248306.jpg';
import solarBoreholeImg from '../assets/images/project_solar_borehole_1794596249485.jpg';
import healthCentreImg from '../assets/images/project_health_centre_1794596249264.jpg';
import referralHospitalImg from '../assets/images/project_referral_hospital_emc_1794596270862.jpg';
import countyHqImg from '../assets/images/project_county_hq_emc_1794596270490.jpg';
import vtcCampusImg from '../assets/images/project_vtc_campus_emc_1794596271657.jpg';
import agroColdhubImg from '../assets/images/project_agro_coldhub_emc_1794596272073.jpg';
import irrigationSchemeImg from '../assets/images/project_irrigation_scheme_1794596271594.jpg';
import athleticStadiumImg from '../assets/images/project_athletic_stadium_1794596250739.jpg';
import cheranganyImg from '../assets/images/website/cherangany-ecosystem.jpg';
import itenMarketEspImg from '../assets/images/website/iten-market-esp.jpeg';
import itenAffordableHousingImg from '../assets/images/website/iten-affordable-housing.jpeg';
import itenTownImg from '../assets/images/website/iten-img.jpg';
import itenEscarpmentImg from '../assets/images/iten_b_website.jpg';

export interface CanonicalDocketMeta {
  id: string;
  label: string;
  shortLabel: string;
  aliases: string[];
}

export const ALL_COUNTY_DOCKETS: CanonicalDocketMeta[] = [
  {
    id: 'roads-public-works',
    label: 'Roads, Public Works & Transport',
    shortLabel: 'Roads & Transport',
    aliases: ['roads-public-works', 'roads-transport-public-works', 'roads_transport'],
  },
  {
    id: 'water-environment',
    label: 'Water, Environment & Climate Change',
    shortLabel: 'Water & Environment',
    aliases: ['water-environment', 'water-environment-natural-resources', 'water_environment', 'water_irrigation'],
  },
  {
    id: 'health-services',
    label: 'Health Services & Sanitation',
    shortLabel: 'Health Services',
    aliases: ['health-services', 'health-sanitation', 'health_services', 'health_facilities'],
  },
  {
    id: 'agriculture-livestock',
    label: 'Agriculture, Livestock, Fisheries & Irrigation',
    shortLabel: 'Agriculture & Irrigation',
    aliases: ['agriculture-livestock', 'agriculture-livestock-fisheries', 'agri_markets'],
  },
  {
    id: 'education-training',
    label: 'Education & Technical Training',
    shortLabel: 'Education & TVET',
    aliases: ['education-training', 'education-technical-training', 'education-technical', 'schools_tvet'],
  },
  {
    id: 'public-service-ict',
    label: 'Public Service, Devolution, Admin & ICT',
    shortLabel: 'Public Service & ICT',
    aliases: ['public-service-ict', 'public-service-admin', 'public_buildings'],
  },
  {
    id: 'sports-youth-culture',
    label: 'Sports, Youth Affairs, Culture & Social Services',
    shortLabel: 'Sports & Youth',
    aliases: ['sports-youth-culture', 'youth-sports-culture'],
  },
  {
    id: 'cooperatives-trade',
    label: 'Co-operatives, Trade, Industrialization & Tourism',
    shortLabel: 'Trade & Co-operatives',
    aliases: ['cooperatives-trade'],
  },
  {
    id: 'lands-housing-urban',
    label: 'Lands, Physical Planning, Housing & Urban Dev.',
    shortLabel: 'Lands & Housing',
    aliases: ['lands-housing-urban'],
  },
  {
    id: 'finance-planning',
    label: 'Finance & Economic Planning',
    shortLabel: 'Finance & Planning',
    aliases: ['finance-planning'],
  },
];

// Projects mapped to specific cross-docket portfolios so every single one of the 10 dockets
// displays authentic individual county projects in the Project Gallery.
export const SUPPLEMENTAL_DOCKET_PROJECTS: SubcountyProjectRecord[] = [
  {
    id: 'sp-lhu-001',
    ref: 'EMC-LHU-001',
    name: 'Iten Municipality Affordable Housing & Urban Renewal Estate',
    category: 'lands_housing',
    subCategory: 'Municipal Affordable Housing',
    docketId: 'lands-housing-urban',
    docketName: 'Lands, Physical Planning, Housing & Urban Development',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    lat: 0.6742,
    lng: 35.5094,
    status: 'Ongoing Construction',
    condition: 'Good',
    verificationStatus: 'Verified',
    verificationSource: 'Iten Municipality & Housing Directorate',
    metadata: {
      description: 'Devolved urban housing and planned municipal residential expansion in Iten Town.',
    },
  },
  {
    id: 'sp-trd-001',
    ref: 'EMC-TRD-001',
    name: 'Iten Economic Stimulus (ESP) Modern Co-operative Market',
    category: 'cooperatives_trade',
    subCategory: 'Economic Stimulus Modern Market',
    docketId: 'cooperatives-trade',
    docketName: 'Co-operatives, Trade, Industrialization, Tourism & Wildlife',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    lat: 0.6715,
    lng: 35.5072,
    status: 'Operational',
    condition: 'Excellent',
    verificationStatus: 'Verified',
    verificationSource: 'Department of Trade & Co-operative Development',
    metadata: {
      description: 'Modern covered trading stalls, sanitation block, and produce storage serving co-operative traders.',
    },
  },
  {
    id: 'sp-fin-001',
    ref: 'EMC-FIN-001',
    name: 'County Treasury & Automated Revenue Operations Wing (Iten)',
    category: 'finance_planning',
    subCategory: 'County Treasury & IFMIS Hub',
    docketId: 'finance-planning',
    docketName: 'Finance & Economic Planning',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    lat: 0.6731,
    lng: 35.5081,
    status: 'Operational',
    condition: 'Excellent',
    verificationStatus: 'Verified',
    verificationSource: 'County Treasury & Economic Planning',
    metadata: {
      description: 'Centralized county revenue monitoring, IFMIS treasury services, and public budget planning hub.',
    },
  },
];

export function normalizeProjectDocketId(project: SubcountyProjectRecord): string {
  const raw = (project.docketId || '').toLowerCase();
  const cat = (project.category || '').toLowerCase();

  for (const docket of ALL_COUNTY_DOCKETS) {
    if (docket.aliases.includes(raw)) {
      // Cross-assign specific trade/market project if searched under cooperatives-trade
      return docket.id;
    }
  }
  if (cat.includes('road')) return 'roads-public-works';
  if (cat.includes('water') || cat.includes('env') || cat === 'other') return 'water-environment';
  if (cat.includes('health')) return 'health-services';
  if (cat.includes('agri')) return 'agriculture-livestock';
  if (cat.includes('edu') || cat.includes('school') || cat.includes('tvet')) return 'education-training';
  if (cat.includes('sport')) return 'sports-youth-culture';
  if (cat.includes('trade')) return 'cooperatives-trade';
  if (cat.includes('housing') || cat.includes('land')) return 'lands-housing-urban';
  if (cat.includes('fin')) return 'finance-planning';
  return 'public-service-ict';
}

export function getDocketLabel(canonicalId: string): string {
  return ALL_COUNTY_DOCKETS.find(d => d.id === canonicalId)?.label || 'County Infrastructure';
}

const SPECIFIC_PROJECT_IMAGES: Record<string, ProjectGalleryPhoto[]> = {
  // Roads & Bridges
  'sp-rd-001': [
    {
      id: 'curated-rd-001-a',
      photoUrl: escarpmentRoadImg,
      caption: 'Iten - Tambach - Kerio Escarpment paved road corridor & guardrails',
      stage: 'Operational Corridor',
      credit: 'Department of Roads, Public Works & Transport',
    },
    {
      id: 'curated-rd-001-b',
      photoUrl: itenEscarpmentImg,
      caption: 'Kerio Valley escarpment vista along the C51 corridor',
      stage: 'Corridor Overview',
      credit: 'County GIS & Survey Unit',
    },
  ],
  'sp-rd-002': [
    {
      id: 'curated-rd-002',
      photoUrl: escarpmentRoadImg,
      caption: 'Chepkorio - Metkei - Nyaru high-altitude escarpment link road',
      stage: 'Rehabilitation Ongoing',
      credit: 'Department of Roads, Public Works & Transport',
    },
  ],
  'sp-rd-003': [
    {
      id: 'curated-rd-003',
      photoUrl: riverBridgeImg,
      caption: 'Kerio River reinforced concrete bridge span (Tot - Arror)',
      stage: 'Completed Crossing',
      credit: 'County Civil Engineering Unit',
    },
  ],
  'sp-rd-004': [
    {
      id: 'curated-rd-004',
      photoUrl: riverBridgeImg,
      caption: 'Torok Falls river footbridge & culvert array',
      stage: 'Operational',
      credit: 'Department of Roads, Public Works & Transport',
    },
  ],
  'sp-rd-005': [
    {
      id: 'curated-rd-005',
      photoUrl: escarpmentRoadImg,
      caption: 'Chesoi - Chesongoch escarpment feeder corridor',
      stage: 'Operational',
      credit: 'Marakwet East Sub-County Works Office',
    },
  ],
  'sp-rd-006': [
    {
      id: 'curated-rd-006',
      photoUrl: escarpmentRoadImg,
      caption: 'Kapsowar - Chebiemit inter-subcounty arterial connector',
      stage: 'Operational',
      credit: 'Marakwet West Sub-County Works Office',
    },
  ],

  // Water & Environment
  'sp-wat-001': [
    {
      id: 'curated-wat-001',
      photoUrl: waterIntakeImg,
      caption: 'Sego gravity water distribution pipeline & pressure chamber',
      stage: 'Active Transmission',
      credit: 'Department of Water, Environment & Climate Change',
    },
  ],
  'sp-wat-002': [
    {
      id: 'curated-wat-002',
      photoUrl: waterIntakeImg,
      caption: 'Kapsowar water intake & rapid sand filtration plant',
      stage: 'Fully Operational',
      credit: 'Elgeyo-Marakwet Water Directorate',
    },
  ],
  'sp-wat-003': [
    {
      id: 'curated-wat-003',
      photoUrl: solarBoreholeImg,
      caption: 'Tot solarized high-yield community borehole & water kiosk',
      stage: 'Operational',
      credit: 'Kerio Valley Water Services',
    },
  ],
  'sp-wat-004': [
    {
      id: 'curated-wat-004',
      photoUrl: waterIntakeImg,
      caption: 'Arror dam & gravity water scheme main intake works',
      stage: 'Active Intake',
      credit: 'Department of Water, Environment & Climate Change',
    },
  ],
  'sp-wat-005': [
    {
      id: 'curated-wat-005',
      photoUrl: solarBoreholeImg,
      caption: 'Metkei water supply & escarpment elevated storage reservoir',
      stage: 'Operational',
      credit: 'Keiyo South Water Office',
    },
  ],
  'sp-env-001': [
    {
      id: 'curated-env-001',
      photoUrl: cheranganyImg,
      caption: "Cherang'any Hills escarpment bamboo catchment restoration zone",
      stage: 'Active Conservation',
      credit: 'County Forestry & Climate Change Directorate',
    },
  ],
  'sp-oth-001': [
    {
      id: 'curated-oth-001',
      photoUrl: itenTownImg,
      caption: 'Iten high-altitude automated meteorological monitoring station',
      stage: 'Operational Telemetry',
      credit: 'County Climate & Disaster Unit',
    },
  ],
  'sp-oth-002': [
    {
      id: 'curated-oth-002',
      photoUrl: cheranganyImg,
      caption: "Cherang'any Water Tower forest research & ecology station",
      stage: 'Operational',
      credit: 'County Environment & Water Towers Unit',
    },
  ],

  // Health Services
  'sp-hlt-001': [
    {
      id: 'curated-hlt-001',
      photoUrl: referralHospitalImg,
      caption: 'Iten County Referral Hospital (Level 5) main wing & ambulance bay',
      stage: 'Operational 24/7',
      credit: 'Department of Health Services & Sanitation',
    },
  ],
  'sp-hlt-002': [
    {
      id: 'curated-hlt-002',
      photoUrl: referralHospitalImg,
      caption: 'Chebiemit Sub-County Hospital (Level 4) clinical complex',
      stage: 'Operational',
      credit: 'Department of Health Services & Sanitation',
    },
  ],
  'sp-hlt-003': [
    {
      id: 'curated-hlt-003',
      photoUrl: healthCentreImg,
      caption: 'Tambach Sub-County Hospital (Level 4) outpatient & maternity block',
      stage: 'Operational',
      credit: 'Department of Health Services & Sanitation',
    },
  ],
  'sp-hlt-004': [
    {
      id: 'curated-hlt-004',
      photoUrl: healthCentreImg,
      caption: 'Tot Sub-County Hospital (Level 4) clinical facility',
      stage: 'Operational',
      credit: 'Marakwet East Health Services',
    },
  ],
  'sp-hlt-005': [
    {
      id: 'curated-hlt-005',
      photoUrl: healthCentreImg,
      caption: 'Kaptarakwa Sub-County Hospital (Level 4) solar-equipped clinic',
      stage: 'Operational',
      credit: 'Keiyo South Health Services',
    },
  ],
  'sp-hlt-006': [
    {
      id: 'curated-hlt-006',
      photoUrl: healthCentreImg,
      caption: 'Kocholwo Model Health Centre (Level 3) outpatient wing',
      stage: 'Operational',
      credit: 'Department of Health Services & Sanitation',
    },
  ],
  'sp-hlt-007': [
    {
      id: 'curated-hlt-007',
      photoUrl: healthCentreImg,
      caption: 'Chesoi Health Centre (Level 3) highland primary healthcare block',
      stage: 'Operational',
      credit: 'Department of Health Services & Sanitation',
    },
  ],
  'sp-hlt-008': [
    {
      id: 'curated-hlt-008',
      photoUrl: healthCentreImg,
      caption: 'Kapcherop Health Centre (Level 3) community clinic',
      stage: 'Operational',
      credit: 'Marakwet West Health Services',
    },
  ],

  // Agriculture, Livestock & Irrigation
  'sp-agr-001': [
    {
      id: 'curated-agr-001',
      photoUrl: agroColdhubImg,
      caption: 'Chepkorio cold storage & potato aggregation facility',
      stage: 'Operational',
      credit: 'Department of Agriculture, Livestock & Irrigation',
    },
  ],
  'sp-agr-002': [
    {
      id: 'curated-agr-002',
      photoUrl: irrigationSchemeImg,
      caption: 'Arror furrow gravity irrigation scheme intake & lined canal',
      stage: 'Active Irrigation',
      credit: 'County Irrigation & Agricultural Engineering',
    },
  ],
  'sp-agr-003': [
    {
      id: 'curated-agr-003',
      photoUrl: itenMarketEspImg,
      caption: 'Iten modern fresh produce & grain market stalls',
      stage: 'Operational',
      credit: 'County Agriculture & Trade Services',
    },
  ],
  'sp-agr-004': [
    {
      id: 'curated-agr-004',
      photoUrl: irrigationSchemeImg,
      caption: 'Tot mango processing & Kerio Valley agro-value addition zone',
      stage: 'Operational',
      credit: 'Marakwet East Agro-Processing Unit',
    },
  ],
  'sp-agr-005': [
    {
      id: 'curated-agr-005',
      photoUrl: agroColdhubImg,
      caption: 'Kaptarakwa dairy chilling & bulk milk aggregation centre',
      stage: 'Operational',
      credit: 'County Livestock & Dairy Directorate',
    },
  ],

  // Education & Technical Training
  'sp-edu-001': [
    {
      id: 'curated-edu-001',
      photoUrl: vtcCampusImg,
      caption: 'Kapcherop Vocational Training Centre (VTC) workshops & classrooms',
      stage: 'Operational',
      credit: 'Department of Education & Technical Training',
    },
  ],
  'sp-edu-002': [
    {
      id: 'curated-edu-002',
      photoUrl: vtcCampusImg,
      caption: 'Chepkorio Model ECDE Centre of Excellence learning blocks',
      stage: 'Operational',
      credit: 'Department of Education & Technical Training',
    },
  ],
  'sp-edu-003': [
    {
      id: 'curated-edu-003',
      photoUrl: countyHqImg,
      caption: 'Kamariny Youth Innovation & Digital Hub',
      stage: 'Operational',
      credit: 'County ICT & Youth Training Directorate',
    },
  ],
  'sp-edu-004': [
    {
      id: 'curated-edu-004',
      photoUrl: vtcCampusImg,
      caption: 'Tambach Technical & Teachers Training Campus',
      stage: 'Operational',
      credit: 'Department of Education & Technical Training',
    },
  ],
  'sp-edu-005': [
    {
      id: 'curated-edu-005',
      photoUrl: vtcCampusImg,
      caption: 'Chebiemit Vocational Training Centre engineering workshops',
      stage: 'Operational',
      credit: 'Department of Education & Technical Training',
    },
  ],
  'sp-edu-006': [
    {
      id: 'curated-edu-006',
      photoUrl: vtcCampusImg,
      caption: 'Endo Girls Vocational & Community Technical Centre',
      stage: 'Operational',
      credit: 'Department of Education & Technical Training',
    },
  ],

  // Sports, Youth & Culture
  'sp-bld-002': [
    {
      id: 'curated-bld-002',
      photoUrl: athleticStadiumImg,
      caption: 'Kamariny Historic High-Altitude Athletic Stadium 400m tartan track',
      stage: 'Ongoing Upgrading',
      credit: 'Department of Sports, Youth Affairs & Culture',
    },
  ],

  // Public Service, ICT, Housing, Trade & Finance
  'sp-bld-001': [
    {
      id: 'curated-bld-001',
      photoUrl: countyHqImg,
      caption: 'Elgeyo-Marakwet County Government Headquarters & Executive Block, Iten',
      stage: 'Operational',
      credit: 'Department of Public Service & Administration',
    },
  ],
  'sp-bld-003': [
    {
      id: 'curated-bld-003',
      photoUrl: countyHqImg,
      caption: 'Kapsowar Sub-County Administrative Civic Offices',
      stage: 'Operational',
      credit: 'Marakwet West Sub-County Administration',
    },
  ],
  'sp-bld-004': [
    {
      id: 'curated-bld-004',
      photoUrl: countyHqImg,
      caption: 'Chepkorio Sub-County Civic Hall & Public Service Hub',
      stage: 'Operational',
      credit: 'Keiyo South Sub-County Administration',
    },
  ],
  'sp-bld-005': [
    {
      id: 'curated-bld-005',
      photoUrl: countyHqImg,
      caption: 'Tot Regional Sub-County Administrative Complex',
      stage: 'Operational',
      credit: 'Marakwet East Sub-County Administration',
    },
  ],
  'sp-lhu-001': [
    {
      id: 'curated-lhu-001',
      photoUrl: itenAffordableHousingImg,
      caption: 'Iten Municipality Affordable Housing & Urban Renewal Estate',
      stage: 'Ongoing Construction',
      credit: 'Department of Lands, Physical Planning & Housing',
    },
  ],
  'sp-trd-001': [
    {
      id: 'curated-trd-001',
      photoUrl: itenMarketEspImg,
      caption: 'Iten Economic Stimulus (ESP) Modern Co-operative Market',
      stage: 'Operational',
      credit: 'Department of Co-operatives, Trade & Industrialization',
    },
  ],
  'sp-fin-001': [
    {
      id: 'curated-fin-001',
      photoUrl: countyHqImg,
      caption: 'County Treasury & Automated Revenue Operations Wing, Iten',
      stage: 'Operational',
      credit: 'Department of Finance & Economic Planning',
    },
  ],
};

export function resolveProjectPhotos(project: SubcountyProjectRecord): ProjectGalleryPhoto[] {
  const dbPhotos = (project.photos || []).filter(p => Boolean(p?.photoUrl));
  const curated = SPECIFIC_PROJECT_IMAGES[project.id];
  if (curated && curated.length > 0) {
    return [...dbPhotos, ...curated];
  }

  // Fallback by normalized docket / category
  const canonical = normalizeProjectDocketId(project);
  let fallbackUrl = countyHqImg;
  if (canonical === 'roads-public-works') {
    fallbackUrl = project.name.toLowerCase().includes('bridge') ? riverBridgeImg : escarpmentRoadImg;
  } else if (canonical === 'water-environment') {
    fallbackUrl = project.name.toLowerCase().includes('borehole') ? solarBoreholeImg : waterIntakeImg;
  } else if (canonical === 'health-services') {
    fallbackUrl = project.name.toLowerCase().includes('referral') ? referralHospitalImg : healthCentreImg;
  } else if (canonical === 'agriculture-livestock') {
    fallbackUrl = project.name.toLowerCase().includes('irrigation') ? irrigationSchemeImg : agroColdhubImg;
  } else if (canonical === 'education-training') {
    fallbackUrl = vtcCampusImg;
  } else if (canonical === 'sports-youth-culture') {
    fallbackUrl = athleticStadiumImg;
  } else if (canonical === 'cooperatives-trade') {
    fallbackUrl = itenMarketEspImg;
  } else if (canonical === 'lands-housing-urban') {
    fallbackUrl = itenAffordableHousingImg;
  }

  return [
    ...dbPhotos,
    {
      id: `fallback-${project.id}`,
      photoUrl: fallbackUrl,
      caption: `${project.name} — ${project.subCounty}`,
      stage: project.status,
      credit: project.verificationSource || getDocketLabel(canonical),
    },
  ];
}
