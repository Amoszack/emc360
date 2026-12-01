import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBrand, OFFICIAL_WEBSITE_MEDIA, OfficialMediaItem } from '../../context/BrandContext';
import { api, setStoredToken } from '../../lib/api';
import type { SubcountyProjectRecord, CitizenProjectFeedbackRecord } from '../../types';
import {
  ShieldCheck,
  Lock,
  User,
  Mail,
  AlertCircle,
  KeyRound,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  ArrowLeft,
  Award,
  Layers,
  MapPin,
  Star,
  ThumbsUp,
  MessageSquare,
  Search,
  Send,
  X,
  Plus,
  Truck,
  Droplets,
  Stethoscope,
  Wheat,
  GraduationCap,
  Trophy,
  Landmark,
  Check,
  HeartHandshake,
  ExternalLink,
  Building2,
  FileText,
  Activity,
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  PhoneCall,
  LogIn,
  UserCheck,
  Camera,
  Megaphone,
} from 'lucide-react';
import { ProjectGalleryModal } from '../projects/ProjectGalleryModal';
import { PublicCitizenHubModal } from '../citizen/PublicCitizenHubModal';
import { AnimatedCountyMapHero } from '../gis/AnimatedCountyMapHero';

export const AuthScreen: React.FC = () => {
  const { isInitialized, login, setupAdmin, systemMeta } = useAuth();
  const { brand, activeCrestUrl } = useBrand();

  // High-level page navigation: 'landing' (Main County Portal) vs 'staff-portal' (Dedicated Staff Authentication)
  const [currentView, setCurrentView] = useState<'landing' | 'staff-portal'>('landing');

  // Staff Portal Active Tab: 'login' | 'activate'
  const [staffTab, setStaffTab] = useState<'login' | 'activate'>('login');

  // Staff Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Forgot Password modal state
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  // Invitation / Account Activation State
  const [tokenInput, setTokenInput] = useState('');
  const [inviteDetails, setInviteDetails] = useState<any | null>(null);
  const [invitePassword, setInvitePassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activationError, setActivationError] = useState('');
  const [activationLoading, setActivationLoading] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(false);

  // Initial Root Admin Setup Fields (if system not initialized)
  const [nationalId, setNationalId] = useState('');
  const [fullName, setFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [designation, setDesignation] = useState('Director of ICT & Records / System Administrator');
  const [phone, setPhone] = useState('+254 700 028 000');

  // Sub-County Projects & Feedback data state
  const [projects, setProjects] = useState<SubcountyProjectRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<CitizenProjectFeedbackRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Sub-county and Docket filter state
  const [selectedSubCounty, setSelectedSubCounty] = useState<string>('all');
  const [selectedDocket, setSelectedDocket] = useState<string>('all');
  const [projectSearch, setProjectSearch] = useState<string>('');

  // Feedback filter state
  const [feedbackSubCountyFilter, setFeedbackSubCountyFilter] = useState<string>('all');
  const [feedbackReactionFilter, setFeedbackReactionFilter] = useState<string>('all');

  // Interactive Citizen Feedback Modal State
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [citizenHubOpen, setCitizenHubOpen] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSuccessMsg, setFeedbackSuccessMsg] = useState('');
  const [modalFormData, setModalFormData] = useState({
    projectId: '',
    projectName: '',
    docketId: '',
    subCounty: 'Keiyo North',
    ward: '',
    citizenName: '',
    isAnonymous: false,
    reactionType: 'praise',
    rating: 5,
    feedbackText: '',
  });

  // State for tracking liked items
  const [likedFeedbackIds, setLikedFeedbackIds] = useState<Set<string>>(new Set());

  // Media from elgeyomarakwet.go.ke for constant motion hero backing
  const officialPhotos = useMemo(() => OFFICIAL_WEBSITE_MEDIA.filter(m => m.type === 'photo'), []);
  const officialVideo = useMemo(() => OFFICIAL_WEBSITE_MEDIA.find(m => m.type === 'video'), []);
  const [heroMotionMode, setHeroMotionMode] = useState<'photos' | 'video'>('photos');
  const [currentMediaIdx, setCurrentMediaIdx] = useState(0);
  const [isMotionActive, setIsMotionActive] = useState(true);

  // Auto-advance photos in constant motion loop every 6 seconds
  useEffect(() => {
    if (!isMotionActive || heroMotionMode !== 'photos' || officialPhotos.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentMediaIdx(prev => (prev + 1) % officialPhotos.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isMotionActive, heroMotionMode, officialPhotos.length]);

  // Check URL on load for invite token or direct portal links
  useEffect(() => {
    const handleLocationRoute = () => {
      const urlParams = new URLSearchParams(window.location.search);
      const searchToken = urlParams.get('token');
      const hash = window.location.hash;
      const hashToken = hash.startsWith('#invite=') ? hash.replace('#invite=', '') : null;
      const detectedToken = searchToken || hashToken;

      if (detectedToken) {
        setCurrentView('staff-portal');
        setStaffTab('activate');
        setTokenInput(detectedToken);
        validateToken(detectedToken);
      } else if (hash === '#staff-login' || hash === '#login') {
        setCurrentView('staff-portal');
        setStaffTab('login');
      } else if (hash === '#activate' || hash === '#account-activation') {
        setCurrentView('staff-portal');
        setStaffTab('activate');
      }
    };

    handleLocationRoute();
    window.addEventListener('hashchange', handleLocationRoute);
    return () => window.removeEventListener('hashchange', handleLocationRoute);
  }, []);

  // Fetch Sub-County Projects and Citizen Feedback for the Landing Page Showcase
  useEffect(() => {
    const fetchPublicShowcaseData = async () => {
      setLoadingData(true);
      try {
        const [projRes, fbRes] = await Promise.all([
          api.getCitizenSubcountyProjects(),
          api.getCitizenProjectFeedback({ limit: 50 }),
        ]);
        setProjects(projRes || []);
        setFeedbacks(fbRes || []);
      } catch (err) {
        console.error('Failed to load showcase data:', err);
      } finally {
        setLoadingData(false);
      }
    };

    fetchPublicShowcaseData();
  }, []);

  // Validate Invitation Token
  const validateToken = async (tok: string) => {
    if (!tok.trim()) return;
    setActivationError('');
    setActivationLoading(true);
    try {
      const res = await api.validateInvitationToken(tok.trim());
      setInviteDetails(res.user);
    } catch (err: any) {
      setActivationError(err.message || 'Invalid or expired invitation token.');
      setInviteDetails(null);
    } finally {
      setActivationLoading(false);
    }
  };

  // Complete Account Activation
  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invitePassword !== confirmPassword) {
      setActivationError('Passwords do not match.');
      return;
    }
    if (invitePassword.length < 8) {
      setActivationError('Password must be at least 8 characters long.');
      return;
    }

    setActivationError('');
    setActivationLoading(true);
    try {
      const res = await api.completeInvitationSetup(tokenInput.trim(), invitePassword);
      setStoredToken(res.token);
      setInviteSuccess(true);
      setTimeout(() => {
        window.location.href = '/';
      }, 1500);
    } catch (err: any) {
      setActivationError(err.message || 'Failed to complete account activation.');
    } finally {
      setActivationLoading(false);
    }
  };

  // Staff Login Handler
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      await login(identifier.trim(), password);
    } catch (err: any) {
      setLoginError(err.message || 'Invalid institutional credentials. Please check your National ID/Email and password.');
    } finally {
      setLoginLoading(false);
    }
  };

  // 1-Click Evaluation Cadre Quick Sign-In
  const handleQuickCadreLogin = async (cadreEmail: string) => {
    setLoginError('');
    setLoginLoading(true);
    try {
      await login(cadreEmail, 'EMC360@County2026');
    } catch (err: any) {
      setLoginError(err.message || 'Quick sign-in failed. Please verify credentials.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Root Administrator Setup Handler (if uninitialized)
  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      await setupAdmin({
        nationalId,
        fullName,
        email: adminEmail,
        password: adminPassword,
        designation,
        phone,
      });
    } catch (err: any) {
      setLoginError(err.message || 'Failed to provision initial administrator.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Upvote / Like Citizen Feedback
  const handleLikeFeedback = async (feedbackId: string) => {
    if (likedFeedbackIds.has(feedbackId)) return;

    try {
      const res = await api.likeCitizenProjectFeedback(feedbackId);
      if (res.success) {
        setFeedbacks(prev =>
          prev.map(f => (f.id === feedbackId ? { ...f, likes_count: res.likes_count } : f))
        );
        setLikedFeedbackIds(prev => new Set(prev).add(feedbackId));
      }
    } catch (err) {
      console.error('Failed to like feedback:', err);
    }
  };

  // Open modal with specific project pre-selected
  const handleOpenFeedbackForProject = (project: SubcountyProjectRecord) => {
    setModalFormData({
      projectId: project.id,
      projectName: project.name,
      docketId: project.docketId,
      subCounty: project.subCounty,
      ward: project.ward || '',
      citizenName: '',
      isAnonymous: false,
      reactionType: 'praise',
      rating: 5,
      feedbackText: '',
    });
    setFeedbackSuccessMsg('');
    setFeedbackModalOpen(true);
  };

  // Handle citizen reaction submission
  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFormData.projectName.trim() || !modalFormData.feedbackText.trim()) {
      return;
    }

    setSubmittingFeedback(true);
    try {
      const newEntry = await api.submitCitizenProjectFeedback({
        projectId: modalFormData.projectId || undefined,
        projectName: modalFormData.projectName.trim(),
        docketId: modalFormData.docketId || undefined,
        subCounty: modalFormData.subCounty,
        ward: modalFormData.ward?.trim() || undefined,
        citizenName: modalFormData.isAnonymous ? undefined : modalFormData.citizenName?.trim(),
        isAnonymous: modalFormData.isAnonymous,
        reactionType: modalFormData.reactionType,
        rating: modalFormData.rating,
        feedbackText: modalFormData.feedbackText.trim(),
      });

      setFeedbacks(prev => [newEntry, ...prev]);
      setFeedbackSuccessMsg('Asante sana! Your citizen feedback has been recorded into the EMC 360 Public Registry.');
      setTimeout(() => {
        setFeedbackModalOpen(false);
        setFeedbackSuccessMsg('');
      }, 1800);
    } catch (err: any) {
      console.error('Failed to submit citizen feedback:', err);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  // Handle Forgot Password submit
  const handleForgotPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotSubmitted(true);
  };

  // Authorized evaluation cadres for rapid evaluation access
  const evaluationCadres = [
    {
      name: 'H.E. Wisley Rotich',
      role: 'Governor',
      category: 'Executive Leadership',
      email: 'governor@elgeyomarakwet.go.ke',
      badgeColor: 'bg-[#D4A72C]/20 text-[#8B4513] border-[#D4A72C]/40',
    },
    {
      name: 'H.E. Prof. Grace Cheserek',
      role: 'Deputy Governor',
      category: 'Executive Leadership',
      email: 'deputy.governor@elgeyomarakwet.go.ke',
      badgeColor: 'bg-[#D4A72C]/20 text-[#8B4513] border-[#D4A72C]/40',
    },
    {
      name: 'Kipchumba Tanui',
      role: 'County ICT Administrator',
      category: 'Administration & System Root',
      email: 'admin.ict@elgeyomarakwet.go.ke',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    {
      name: 'Edwin Seroney',
      role: 'CECM — Roads & Public Works',
      category: 'Ministerial Portfolio',
      email: 'cecm.roads@elgeyomarakwet.go.ke',
      badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
    },
    {
      name: 'Jason Lagat',
      role: 'CECM — Water, Env & Natural Resources',
      category: 'Ministerial Portfolio',
      email: 'cecm.water@elgeyomarakwet.go.ke',
      badgeColor: 'bg-teal-100 text-teal-800 border-teal-200',
    },
    {
      name: 'Dr. Kiprotich',
      role: 'Ag. CECM — Health & Sanitation',
      category: 'Ministerial Portfolio',
      email: 'cecm.health@elgeyomarakwet.go.ke',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
    },
    {
      name: 'Eng. Timothy Kiprono',
      role: 'Chief Officer — Water & Sanitation',
      category: 'Technical Operations',
      email: 'co.water@elgeyomarakwet.go.ke',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    {
      name: 'Kipkemoi Biwott',
      role: 'Finance Officer (Treasury)',
      category: 'County Treasury',
      email: 'finance.officer@elgeyomarakwet.go.ke',
      badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
    },
    {
      name: 'Jane Chesire',
      role: 'Director of Human Resources',
      category: 'Public Service Board',
      email: 'hr.director@elgeyomarakwet.go.ke',
      badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
    },
  ];

  // The 4 official Sub-Counties of Elgeyo-Marakwet
  const subCounties = [
    { id: 'all', label: 'All 4 Sub-Counties', wards: '20 Electoral Wards', countDesc: 'Countywide Unified' },
    { id: 'Keiyo North', label: 'Keiyo North', wards: 'Iten, Tambach, Kamariny, Sing’ore', countDesc: 'County Seat & Highland Crest' },
    { id: 'Keiyo South', label: 'Keiyo South', wards: 'Chepkorio, Metkei, Soy, Flax, Nyaru', countDesc: 'Agricultural & Horticultural Hub' },
    { id: 'Marakwet West', label: 'Marakwet West', wards: 'Kapsowar, Chebiemit, Cherang’any, Chesoi', countDesc: 'Cherang’any Water Tower' },
    { id: 'Marakwet East', label: 'Marakwet East', wards: 'Tot, Arror, Endo, Chesagon, Liter', countDesc: 'Kerio Valley & Agro-Processing' },
  ];

  // Government Dockets with color schemes and icons
  const docketFilters = [
    { id: 'all', label: 'All Dockets', icon: Layers, color: 'text-slate-700' },
    { id: 'roads-transport-public-works', label: 'Roads & Infrastructure', icon: Truck, color: 'text-blue-700' },
    { id: 'water-environment', label: 'Water & Sanitation', icon: Droplets, color: 'text-teal-700' },
    { id: 'health-services', label: 'Health & Sanitation', icon: Stethoscope, color: 'text-rose-700' },
    { id: 'agriculture-livestock', label: 'Agriculture & Livestock', icon: Wheat, color: 'text-emerald-700' },
    { id: 'education-technical', label: 'Education & TVET', icon: GraduationCap, color: 'text-indigo-700' },
    { id: 'youth-sports-culture', label: 'Youth & Sports', icon: Trophy, color: 'text-amber-700' },
    { id: 'public-service-admin', label: 'Public Works & Civic', icon: Landmark, color: 'text-slate-700' },
  ];

  // Filtered Projects
  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (selectedSubCounty !== 'all' && p.subCounty !== selectedSubCounty) {
        return false;
      }
      if (selectedDocket !== 'all') {
        const docketMatch =
          p.docketId === selectedDocket ||
          p.category.toLowerCase().includes(selectedDocket.replace(/-/g, ' ')) ||
          (selectedDocket === 'roads-transport-public-works' && (p.category === 'roads_transport' || p.category === 'capital_projects')) ||
          (selectedDocket === 'water-environment' && p.category === 'water_irrigation') ||
          (selectedDocket === 'health-services' && p.category === 'health_facilities') ||
          (selectedDocket === 'agriculture-livestock' && p.category === 'agri_markets') ||
          (selectedDocket === 'education-technical' && p.category === 'schools_tvet') ||
          (selectedDocket === 'public-service-admin' && p.category === 'public_buildings');
        if (!docketMatch) return false;
      }
      if (projectSearch.trim()) {
        const query = projectSearch.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(query);
        const matchesWard = p.ward?.toLowerCase().includes(query) ?? false;
        const matchesSubCounty = p.subCounty.toLowerCase().includes(query);
        const matchesSubCat = p.subCategory?.toLowerCase().includes(query) ?? false;
        if (!matchesName && !matchesWard && !matchesSubCounty && !matchesSubCat) {
          return false;
        }
      }
      return true;
    });
  }, [projects, selectedSubCounty, selectedDocket, projectSearch]);

  // Filtered Feedback
  const filteredFeedback = useMemo(() => {
    return feedbacks.filter(f => {
      if (feedbackSubCountyFilter !== 'all' && f.sub_county !== feedbackSubCountyFilter) {
        return false;
      }
      if (feedbackReactionFilter !== 'all' && f.reaction_type !== feedbackReactionFilter) {
        return false;
      }
      return true;
    });
  }, [feedbacks, feedbackSubCountyFilter, feedbackReactionFilter]);

  // Overall citizen satisfaction pulse
  const feedbackMetrics = useMemo(() => {
    if (!feedbacks.length) return { avgRating: 5.0, count: 0, positiveRate: 98, praiseCount: 0, suggestionsCount: 0 };
    const totalRating = feedbacks.reduce((acc, curr) => acc + (curr.rating || 5), 0);
    const avg = Math.round((totalRating / feedbacks.length) * 10) / 10;
    const positive = feedbacks.filter(f => f.rating >= 4).length;
    const rate = Math.round((positive / feedbacks.length) * 100);
    const praise = feedbacks.filter(f => f.reaction_type === 'praise' || f.reaction_type === 'endorsement').length;
    const suggestions = feedbacks.filter(f => f.reaction_type === 'suggestion' || f.reaction_type === 'defect_alert').length;
    return {
      avgRating: avg,
      count: feedbacks.length,
      positiveRate: rate,
      praiseCount: praise,
      suggestionsCount: suggestions,
    };
  }, [feedbacks]);

  const getReactionBadge = (type: string) => {
    switch (type) {
      case 'praise':
        return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">Community Praise</span>;
      case 'endorsement':
        return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-100 text-blue-900 border border-blue-300">Official Endorsement</span>;
      case 'suggestion':
        return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">Constructive Suggestion</span>;
      case 'defect_alert':
        return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-100 text-rose-900 border border-rose-300">Maintenance Alert</span>;
      default:
        return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-900 border border-slate-300">Resident Feedback</span>;
    }
  };

  const getDocketIcon = (docketId?: string, category?: string) => {
    if (docketId?.includes('road') || category?.includes('road')) return Truck;
    if (docketId?.includes('water') || category?.includes('water')) return Droplets;
    if (docketId?.includes('health') || category?.includes('health')) return Stethoscope;
    if (docketId?.includes('agri') || category?.includes('agri')) return Wheat;
    if (docketId?.includes('edu') || category?.includes('school') || category?.includes('tvet')) return GraduationCap;
    if (docketId?.includes('sport') || category?.includes('sport')) return Trophy;
    return Landmark;
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const navigateToStaffPortal = (tab: 'login' | 'activate' = 'login') => {
    setCurrentView('staff-portal');
    setStaffTab(tab);
    window.location.hash = tab === 'activate' ? '#activate' : '#staff-login';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToLandingPage = () => {
    setCurrentView('landing');
    window.location.hash = '#';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F3F5F4] text-[#24332B] flex flex-col justify-between w-full overflow-x-hidden" style={{ fontFamily: 'var(--emc-font-family)' }}>
      {/* 1. Official County Top Government Bar (Full Width) */}
      <header className="border-b border-[#0D3B1F] bg-[#14532D] text-white px-4 sm:px-8 lg:px-12 xl:px-16 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs shrink-0 w-full z-20">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <img
            src={activeCrestUrl}
            alt="County Government of Elgeyo-Marakwet Coat of Arms"
            className="h-9 sm:h-11 lg:h-12 w-auto object-contain shrink-0 cursor-pointer drop-shadow-md"
            onClick={navigateToLandingPage}
            referrerPolicy="no-referrer"
          />
          <div className="space-y-0.5 min-w-0">
            <span
              onClick={navigateToLandingPage}
              className="font-bold text-white text-[12px] sm:text-sm md:text-[15px] lg:text-base tracking-tight block cursor-pointer hover:text-emerald-100 transition-colors leading-snug"
            >
              COUNTY GOVERNMENT OF ELGEYO-MARAKWET
            </span>
            <span className="text-[10px] sm:text-xs text-emerald-200 block font-mono font-medium tracking-wide truncate">
              Republic of Kenya · County Code 028 · Devolution Platform
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 w-full sm:w-auto shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono text-[#D4A72C]">
            <Award className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span className="font-bold uppercase tracking-wider">{brand.countyMotto}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {currentView === 'staff-portal' ? (
              <button
                onClick={navigateToLandingPage}
                className="w-full sm:w-auto justify-center px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg bg-[#0A2615] hover:bg-[#071F11] text-emerald-100 text-xs font-bold transition-all border border-[#14532D] flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Main Portal</span>
              </button>
            ) : (
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={() => navigateToStaffPortal('login')}
                  className="justify-center px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg bg-[#D4A72C] hover:bg-[#B88E1C] text-[#14532D] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm min-[360px]:whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                  <span>Staff Sign In</span>
                </button>
                <button
                  onClick={() => navigateToStaffPortal('activate')}
                  className="justify-center flex px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg bg-[#0A2615] hover:bg-[#071F11] text-emerald-200 hover:text-white text-xs font-semibold transition-all border border-emerald-900/60 items-center gap-1.5 cursor-pointer shadow-2xs min-[360px]:whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                  <span>Activate Account</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Official County Tri-Color Ribbon */}
      <div className="flex h-1.5 w-full overflow-hidden shrink-0 z-20">
        <div className="w-1/3 bg-[#8B4513]" title="Ochre top band" />
        <div className="w-1/3 bg-white" title="White central band" />
        <div className="w-1/3 bg-[#14532D]" title="Forest green bottom band" />
      </div>

      {/* 3. Main Content Container */}
      <main className="flex-1 w-full flex flex-col">
        {/* ============================================================== */}
        {/* VIEW 1: DEDICATED STAFF AUTHENTICATION PORTAL (LOGIN & ACTIVATE) */}
        {/* ============================================================== */}
        {currentView === 'staff-portal' && (
          <div className="w-full flex-1 flex flex-col bg-gradient-to-b from-[#EBF0ED] to-[#F3F5F4] py-6 sm:py-8 lg:py-10 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
            <div className="w-full space-y-6">
              {/* Staff Portal Header & Navigation Bar */}
              <div className="bg-white rounded-3xl border border-[#DCE3DE] p-4 sm:p-8 lg:px-10 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 min-w-0">
                  <img
                    src={activeCrestUrl}
                    alt="County Coat of Arms"
                    className="h-12 sm:h-16 w-auto object-contain shrink-0 self-start sm:self-center drop-shadow-xs"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#D4A72C]/20 text-[#8B4513] uppercase tracking-wider border border-[#D4A72C]/40">
                        County Code 028 · Official Access
                      </span>
                      <span className="text-[11px] text-[#52665A]">
                        Iten Executive Seat · Kerio Valley
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#14532D] tracking-tight">
                      EMC 360 Staff Portal
                    </h1>
                    <p className="text-xs text-[#52665A] mt-0.5">
                      Dedicated institutional authentication gateway and account provisioning for Elgeyo-Marakwet County staff.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={navigateToLandingPage}
                    className="px-4 py-2 rounded-xl bg-[#F3F5F4] hover:bg-[#E8ECE9] text-[#14532D] font-bold text-xs border border-[#DCE3DE] transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to County Portal</span>
                  </button>
                </div>
              </div>

              {/* Two Accessible Portal Tabs: Staff Login vs Activate Account */}
              <div className="flex items-center gap-2 p-1.5 bg-[#E2E8E4] rounded-2xl w-full sm:w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setStaffTab('login');
                    window.location.hash = '#staff-login';
                  }}
                  className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    staffTab === 'login'
                      ? 'bg-[#14532D] text-white shadow-sm'
                      : 'text-[#24332B] hover:text-[#14532D] hover:bg-white/50'
                  }`}
                >
                  <Lock className={`w-3.5 h-3.5 ${staffTab === 'login' ? 'text-[#D4A72C]' : ''}`} />
                  <span>1. Staff Login</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStaffTab('activate');
                    window.location.hash = '#activate';
                  }}
                  className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    staffTab === 'activate'
                      ? 'bg-[#14532D] text-white shadow-sm'
                      : 'text-[#24332B] hover:text-[#14532D] hover:bg-white/50'
                  }`}
                >
                  <KeyRound className={`w-3.5 h-3.5 ${staffTab === 'activate' ? 'text-[#D4A72C]' : ''}`} />
                  <span>2. Activate Account</span>
                </button>
              </div>

              {/* TAB 1: DEDICATED STAFF LOGIN */}
              {staffTab === 'login' && isInitialized && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                  {/* Left Column: Staff Sign In Form */}
                  <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-3xl border border-[#DCE3DE] p-6 sm:p-8 shadow-sm space-y-5">
                    <div className="border-b border-[#E8ECE9] pb-3.5">
                      <h2 className="text-base sm:text-lg font-bold text-[#14532D] flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#D4A72C]" />
                        Official Staff Credentials
                      </h2>
                      <p className="text-xs text-[#52665A] mt-1 leading-relaxed">
                        Sign in with your authorized email address, National ID number, or payroll reference.
                      </p>
                    </div>

                    {loginError && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{loginError}</span>
                      </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4 text-xs">
                      <div>
                        <label className="block text-[#24332B] font-bold mb-1.5">
                          Email Address / National ID / Payroll Number *
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                          <input
                            type="text"
                            required
                            placeholder="e.g. governor@elgeyomarakwet.go.ke or 24890123"
                            value={identifier}
                            onChange={e => setIdentifier(e.target.value)}
                            className="w-full pl-10 pr-3.5 py-2.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-xl text-[#24332B] text-xs focus:outline-hidden focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D] transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-[#24332B] font-bold">
                            Password *
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotPasswordOpen(true);
                              setForgotSubmitted(false);
                            }}
                            className="text-[11px] text-[#14532D] hover:underline font-semibold cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            placeholder="••••••••••••"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            className="w-full pl-10 pr-10 py-2.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-xl text-[#24332B] text-xs focus:outline-hidden focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D] transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(prev => !prev)}
                            className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                            title={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loginLoading}
                        className="w-full py-3 bg-[#14532D] hover:bg-[#166534] text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {loginLoading ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Verifying Credentials & Role Permissions...</span>
                          </>
                        ) : (
                          <>
                            <LogIn className="w-4 h-4 text-[#D4A72C]" />
                            <span>Sign In to EMC 360 Workspace</span>
                          </>
                        )}
                      </button>

                      <div className="pt-3 text-center border-t border-[#E8ECE9]">
                        <p className="text-[11px] text-[#52665A]">
                          Newly appointed officer or received an activation link?{' '}
                          <button
                            type="button"
                            onClick={() => setStaffTab('activate')}
                            className="text-[#14532D] hover:underline font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <span>Activate Account</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </p>
                      </div>
                    </form>

                    <div className="p-3.5 bg-[#F3F5F4] rounded-2xl border border-[#DCE3DE] text-[11px] text-[#52665A] space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-[#14532D]">
                        <ShieldCheck className="w-4 h-4 text-[#D4A72C]" />
                        <span>Statutory Governance Compliance</span>
                      </div>
                      <p className="leading-relaxed">
                        Access is restricted and audited under County Governments Act No. 17 of 2012. Authentication attempts and session activities are cryptographically logged.
                      </p>
                    </div>
                  </div>

                  {/* Right Column: Authorized 1-Click Evaluation Cadres */}
                  <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-3xl border border-[#DCE3DE] p-6 sm:p-8 lg:p-10 shadow-sm space-y-5">
                    <div className="border-b border-[#E8ECE9] pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-[#14532D] flex items-center gap-2">
                          <Award className="w-4 h-4 text-[#D4A72C]" />
                          Authorized Evaluation Cadres
                        </h2>
                        <p className="text-xs text-[#52665A] mt-0.5">
                          Select any pre-configured government cadre below for instant 1-click evaluation access.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 text-[10px] font-mono font-bold rounded-md border border-emerald-200 shrink-0 self-start sm:self-center">
                        9 Roles Available
                      </span>
                    </div>

                    <div className="grid grid-cols-1 min-[481px]:grid-cols-2 xl:grid-cols-3 gap-3">
                      {evaluationCadres.map(c => (
                        <button
                          key={c.email}
                          type="button"
                          onClick={() => handleQuickCadreLogin(c.email)}
                          disabled={loginLoading}
                          className="text-left p-3.5 rounded-2xl bg-[#F3F5F4] border border-[#DCE3DE] flex items-center justify-between shadow-2xs cursor-pointer"
                        >
                          <div className="min-w-0 pr-2 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#14532D] shrink-0" />
                              <p className="font-bold text-xs text-[#24332B] truncate">
                                {c.name}
                              </p>
                            </div>
                            <p className="text-[11px] font-semibold text-[#14532D] truncate pl-3.5">
                              {c.role}
                            </p>
                            <div className="flex items-center gap-2 pl-3.5">
                              <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded border ${c.badgeColor} truncate`}>
                                {c.category}
                              </span>
                            </div>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white text-[#D4A72C] border border-[#DCE3DE] shrink-0">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between text-[11px] text-[#52665A] border-t border-[#E8ECE9] gap-2">
                      <span>Evaluation credential: <code className="bg-[#F3F5F4] px-1.5 py-0.5 rounded border border-[#DCE3DE] font-mono font-bold text-[#14532D]">EMC360@County2026</code></span>
                      <span className="font-mono text-[#14532D] font-bold">1-Click Sign In</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: DEDICATED ACCOUNT ACTIVATION */}
              {staffTab === 'activate' && (
                <div className="w-full bg-white rounded-3xl border border-[#DCE3DE] p-6 sm:p-10 lg:p-12 shadow-sm">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                    {/* Guidance & Token Requirements */}
                    <div className="lg:col-span-5 xl:col-span-4 space-y-5">
                      <div className="flex items-center gap-3">
                        <img
                          src={activeCrestUrl}
                          alt="County Coat of Arms"
                          className="h-16 w-auto object-contain drop-shadow-xs"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <span className="text-[10px] font-mono text-[#D4A72C] font-bold uppercase tracking-wider block">
                            County Code 028 · Devolution Framework
                          </span>
                          <h2 className="text-lg font-semibold text-[#14532D] tracking-tight">
                            Officer Account Activation
                          </h2>
                        </div>
                      </div>

                      <p className="text-xs text-[#52665A] leading-relaxed">
                        Authorized appointed officers, CECMs, Chief Officers, and county technical staff activate their official accounts here using their secure, single-use invitation token.
                      </p>

                      <div className="space-y-3 pt-2">
                        <div className="p-3.5 bg-[#F3F5F4] rounded-2xl border border-[#DCE3DE] flex items-start gap-3 text-xs">
                          <KeyRound className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-[#24332B] block">Single-Use Token Verification</span>
                            <span className="text-[11px] text-[#52665A]">Issued by County ICT & Public Service Board.</span>
                          </div>
                        </div>

                        <div className="p-3.5 bg-[#F3F5F4] rounded-2xl border border-[#DCE3DE] flex items-start gap-3 text-xs">
                          <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-[#24332B] block">Automatic Role & Docket Binding</span>
                            <span className="text-[11px] text-[#52665A]">Binds your official account to your gazetted department.</span>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setStaffTab('login')}
                          className="text-xs text-[#14532D] hover:underline font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Already activated? Return to Staff Login</span>
                        </button>
                      </div>
                    </div>

                    {/* Activation Action Form */}
                    <div className="lg:col-span-7 xl:col-span-8 bg-[#F9FAF9] p-6 sm:p-8 lg:p-10 rounded-2xl border border-[#DCE3DE]">
                      {activationError && (
                        <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{activationError}</span>
                        </div>
                      )}

                      {inviteSuccess ? (
                        <div className="p-8 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-3 text-xs">
                          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                          <p className="font-semibold text-emerald-950 text-base">Account Activated Successfully</p>
                          <p className="text-emerald-800 leading-relaxed max-w-md mx-auto">
                            Your institutional credentials have been established and recorded. Redirecting to your authorized county workspace...
                          </p>
                        </div>
                      ) : !inviteDetails ? (
                        <div className="space-y-4 text-xs">
                          <div className="border-b border-[#E8ECE9] pb-3">
                            <h3 className="font-bold text-sm text-[#14532D]">Step 1: Enter Onboarding Token</h3>
                            <p className="text-slate-500 text-[11px] mt-0.5">
                              Enter the token received in your appointment letter or formal notification.
                            </p>
                          </div>

                          <div>
                            <label className="block text-[#24332B] font-bold mb-1.5">
                              Invitation Onboarding Token *
                            </label>
                            <input
                              type="text"
                              placeholder="Paste secure token (e.g. emc_inv_...)"
                              value={tokenInput}
                              onChange={e => setTokenInput(e.target.value)}
                              className="w-full px-4 py-3 bg-white border border-[#DCE3DE] rounded-xl text-[#24332B] text-xs font-mono focus:outline-hidden focus:border-[#14532D]"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={activationLoading || !tokenInput.trim()}
                            onClick={() => validateToken(tokenInput)}
                            className="w-full py-3 bg-[#14532D] hover:bg-[#166534] text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
                          >
                            {activationLoading ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                <span>Verifying Token Authenticity...</span>
                              </>
                            ) : (
                              <>
                                <KeyRound className="w-4 h-4 text-[#D4A72C]" />
                                <span>Verify Invitation & Set Password</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleCompleteSetup} className="space-y-4 text-xs">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                            <p className="text-[10px] text-emerald-700 uppercase font-mono font-bold tracking-wider">
                              Authorized Appointee Verified
                            </p>
                            <p className="font-bold text-slate-900 text-sm">{inviteDetails.fullName}</p>
                            <p className="text-slate-600 text-[11px]">{inviteDetails.email}</p>
                            <p className="text-[#14532D] font-semibold text-[11px] pt-1">
                              Assigned Role: <strong className="font-bold">{inviteDetails.role}</strong> · Docket: <strong className="font-bold">{inviteDetails.docketName || 'Countywide'}</strong>
                            </p>
                          </div>

                          <div>
                            <label className="block text-[#24332B] font-bold mb-1.5">Set Institutional Password *</label>
                            <div className="relative">
                              <input
                                type={showInvitePassword ? 'text' : 'password'}
                                required
                                placeholder="Min 8 characters (alphanumeric)"
                                value={invitePassword}
                                onChange={e => setInvitePassword(e.target.value)}
                                className="w-full px-4 py-2.5 pr-10 bg-white border border-[#DCE3DE] rounded-xl text-[#24332B] text-xs focus:outline-hidden focus:border-[#14532D]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowInvitePassword(prev => !prev)}
                                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[#24332B] font-bold mb-1.5">Confirm Institutional Password *</label>
                            <div className="relative">
                              <input
                                type={showConfirmPassword ? 'text' : 'password'}
                                required
                                placeholder="Re-enter password to confirm"
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                className="w-full px-4 py-2.5 pr-10 bg-white border border-[#DCE3DE] rounded-xl text-[#24332B] text-xs focus:outline-hidden focus:border-[#14532D]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirmPassword(prev => !prev)}
                                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={activationLoading}
                            className="w-full py-3 bg-[#14532D] hover:bg-[#166534] text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer flex items-center justify-center gap-2"
                          >
                            {activationLoading ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                <span>Activating Credentials...</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-4 h-4 text-[#D4A72C]" />
                                <span>Complete Account Activation & Sign In</span>
                              </>
                            )}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* VIEW 2: MAIN PUBLIC LANDING PAGE (HERO + SHOWCASE + FEEDBACK)  */}
        {/* ============================================================== */}
        {currentView === 'landing' && (
          <div className="w-full flex flex-col">
            {/* ------------------------------------------------------------ */}
            {/* A. HERO SECTION: FULL-WIDTH CONSTANT-MOTION MEDIA BACKING    */}
            {/* ------------------------------------------------------------ */}
            <section className="emc-hero-typography relative w-full overflow-hidden bg-gradient-to-br from-[#061C10] via-[#0B2C19] to-[#04140B] text-white border-b border-[#14532D]/40">
              {/* Constant Motion Media Backing from elgeyomarakwet.go.ke */}
              <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden select-none">
                {heroMotionMode === 'photos' ? (
                  // Perpetual Constant Motion Photo Stream with Smooth Cross-Fade
                  <div className="relative w-full h-full">
                    {officialPhotos.map((photo, index) => {
                      const isActive = index === currentMediaIdx;
                      return (
                        <div
                          key={photo.id}
                          className={`absolute inset-0 overflow-hidden transition-opacity duration-1000 ease-in-out ${
                            isActive ? 'opacity-35 z-10' : 'opacity-0 z-0'
                          }`}
                        >
                          <img
                            src={photo.localUrl || photo.sourceUrl}
                            alt={photo.title}
                            className={`w-full h-full object-cover scale-105 ${
                              isMotionActive ? 'animate-constant-motion' : ''
                            }`}
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  // Perpetual Constant Motion Video Stream from elgeyomarakwet.go.ke
                  <div className="relative w-full h-full overflow-hidden">
                    <iframe
                      src="https://www.youtube-nocookie.com/embed/qjvXmTvnyNo?autoplay=1&mute=1&loop=1&playlist=qjvXmTvnyNo&controls=0&showinfo=0&modestbranding=1&playsinline=1&enablejsapi=1&rel=0"
                      title="Elgeyo Marakwet County Government Official Video Stream"
                      className="w-[140%] h-[140%] -top-[20%] -left-[20%] absolute pointer-events-none object-cover opacity-35 mix-blend-screen scale-110"
                      allow="autoplay; encrypted-media"
                    />
                  </div>
                )}

                {/* Base Ambient Gradient Behind Map */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#04140B]/70 via-[#061E11]/45 to-[#04140B]/20" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#04140B]/75 via-transparent to-[#04140B]/35" />

                {/* Full-Section Edge-to-Edge Animated Elgeyo-Marakwet County Map Layer */}
                <div className="absolute inset-0 z-[1] pointer-events-none opacity-55 sm:opacity-75 lg:opacity-95">
                  <AnimatedCountyMapHero />
                </div>

                {/* Subtle Ambient Depth & Fine Coordinate Texture */}
                <div aria-hidden="true" className="pointer-events-none absolute -top-40 -left-40 w-96 h-96 rounded-full bg-[#14532D]/20 blur-3xl z-[2]" />
                <div
                  className="absolute inset-0 opacity-[0.07] z-[2]"
                  style={{
                    backgroundImage: `radial-gradient(rgba(212, 167, 44, 0.35) 1px, transparent 1px)`,
                    backgroundSize: '32px 32px',
                  }}
                />

                {/* Balanced Readability Scrim (Protects centered hero copy while keeping animated county map luminous) */}
                <div className="absolute inset-0 z-[3] bg-gradient-to-b from-[#04140B]/55 via-[#051B0F]/48 to-[#04140B]/72" />
              </div>

              {/* Hero Content: Full-Width Center-Aligned Executive Presentation */}
              <div className="relative z-10 w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 py-8 sm:py-10 lg:py-12 xl:py-14">
                <div className="w-full text-center flex flex-col items-center">
                  {/* Small Institutional Eyebrow Lockup (Center Aligned) */}
                  <div className="w-full max-w-3xl mx-auto mb-3 sm:mb-4 flex flex-col items-center">
                    <div className="h-[2px] w-10 sm:w-12 bg-[#D4A72C] mb-2.5 mx-auto" aria-hidden="true" />
                    <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] sm:text-[12px] lg:text-[13px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.16em] leading-[1.4] text-emerald-200 text-center">
                      <span>County Government of Elgeyo-Marakwet</span>
                      <span aria-hidden="true" className="text-[#D4A72C] font-bold">·</span>
                      <span className="text-white/90">Official Digital Platform</span>
                    </p>
                  </div>

                  {/* Executive Hero Headline (Balanced Fluid Scale & Center Alignment) */}
                  <h1 className="w-full max-w-3xl lg:max-w-4xl mx-auto text-[clamp(30px,21px+2.4vw,56px)] font-bold tracking-[-0.028em] leading-[1.08] text-center mb-4 sm:mb-5">
                    <span className="block text-white">One County.</span>
                    <span className="block text-white">One System.</span>
                    <span className="block text-[#D4A72C]">Better Decisions.</span>
                  </h1>

                  {/* Supporting Description (Standard Lead Copy, Centered) */}
                  <p className="w-full max-w-xl sm:max-w-2xl mx-auto text-[13px] sm:text-[15px] lg:text-base text-slate-100/92 font-normal leading-[1.6] tracking-[-0.005em] text-center mb-5 sm:mb-6">
                    A unified digital platform connecting county leadership, departments, projects, resources and service delivery through real-time information and intelligent monitoring.
                  </p>

                  {/* Action Buttons Centered Beneath Description */}
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 w-full mb-6 sm:mb-7">
                    <button
                      type="button"
                      onClick={() => setGalleryModalOpen(true)}
                      className="w-full sm:w-auto justify-center px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[40px] sm:min-h-[38px] rounded-xl bg-[#D4A72C] hover:bg-[#B88E1C] text-[#061C10] font-semibold text-xs sm:text-[13px] border border-[#F2D16B]/80 transition-colors flex items-center gap-2 cursor-pointer shadow-sm sm:whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#061C10] shrink-0" />
                      <span>Project Gallery (All Dockets)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => scrollToSection('subcounty-projects-section')}
                      className="w-full sm:w-auto justify-center px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[40px] sm:min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs sm:text-[13px] border border-white/25 transition-colors flex items-center gap-2 cursor-pointer backdrop-blur-sm sm:whitespace-nowrap shrink-0"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                      <span>Explore Sub-County Projects ({projects.length || 38})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCitizenHubOpen(true)}
                      className="w-full sm:w-auto justify-center px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[40px] sm:min-h-[38px] rounded-xl bg-[#14532D] hover:bg-[#196638] text-white font-semibold text-xs sm:text-[13px] border border-emerald-400/35 transition-colors flex items-center gap-2 cursor-pointer shadow-sm sm:whitespace-nowrap shrink-0"
                    >
                      <Megaphone className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                      <span>Citizen Services &amp; Notices</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => scrollToSection('citizen-feedback-section')}
                      className="w-full sm:w-auto justify-center px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[40px] sm:min-h-[38px] rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs sm:text-[13px] border border-white/25 transition-colors flex items-center gap-2 cursor-pointer backdrop-blur-sm sm:whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                      <span>Citizen Reactions &amp; Feedback</span>
                    </button>
                  </div>

                  {/* Full-Width Closing Governance Statement Bar */}
                  <div className="w-full mb-3 sm:mb-4">
                    <div className="w-full py-2 px-3.5 sm:px-4 rounded-xl bg-white/[0.08] backdrop-blur-sm border border-white/15 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 text-left">
                      <p className="text-[11px] sm:text-xs font-semibold text-white/95 tracking-[0.05em] sm:tracking-[0.07em] uppercase">
                        Intelligent Governance. Transparent Leadership. Transformative Development.
                      </p>
                      <span className="text-[11px] font-medium text-[#D4A72C] tracking-[0.06em] uppercase shrink-0">
                        County Government of Elgeyo-Marakwet · 028
                      </span>
                    </div>
                  </div>

                  {/* 4 Full-Width Sovereign Devolution Indicators */}
                  <div className="grid grid-cols-1 min-[481px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.08] backdrop-blur-sm border border-white/15 space-y-1 flex flex-col items-start justify-center text-left">
                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <Compass className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-200/90">Sub-Counties</span>
                      </div>
                      <p className="text-lg sm:text-xl lg:text-[22px] font-semibold tabular-nums text-white leading-tight">4 / 4</p>
                      <p className="text-[11px] text-slate-300/90 tabular-nums">20 Electoral Wards</p>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.08] backdrop-blur-sm border border-white/15 space-y-1 flex flex-col items-start justify-center text-left">
                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <Activity className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-200/90">Mapped Assets</span>
                      </div>
                      <p className="text-lg sm:text-xl lg:text-[22px] font-semibold tabular-nums text-white leading-tight">{projects.length || 38}</p>
                      <p className="text-[11px] text-slate-300/90">Field-Verified GIS</p>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.08] backdrop-blur-sm border border-white/15 space-y-1 flex flex-col items-start justify-center text-left">
                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <Star className="w-3.5 h-3.5 fill-[#D4A72C] text-[#D4A72C] shrink-0" />
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-200/90">Citizen Pulse</span>
                      </div>
                      <p className="text-lg sm:text-xl lg:text-[22px] font-semibold tabular-nums text-white leading-tight">{feedbackMetrics.positiveRate}%</p>
                      <p className="text-[11px] text-slate-300/90">Positive Feedback</p>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.08] backdrop-blur-sm border border-white/15 space-y-1 flex flex-col items-start justify-center text-left">
                      <div className="flex items-center gap-1.5 text-emerald-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-200/90">Compliance</span>
                      </div>
                      <p className="text-lg sm:text-xl lg:text-[22px] font-semibold tabular-nums text-white leading-tight">Act 17/12</p>
                      <p className="text-[11px] text-slate-300/90">Audited Platform</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ------------------------------------------------------------ */}
            {/* B. FULL-WIDTH SUB-COUNTY PROJECTS SHOWCASE WITH DOCKETS      */}
            {/* ------------------------------------------------------------ */}
            <section
              id="subcounty-projects-section"
              className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 py-8 md:py-10 bg-white border-b border-[#DCE3DE] space-y-5"
            >
              <div className="flex flex-col xl:flex-row xl:items-center justify-between pb-3.5 border-b border-[#E8ECE9] gap-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#14532D] shrink-0" />
                    <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-[#14532D] tracking-tight">
                      County Infrastructure & Capital Projects by Sub-County
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 font-normal mt-1 max-w-3xl leading-relaxed">
                    Explore physical capital investments, classified road corridors, gravity water schemes, hospitals, and TVET colleges across the 4 Sub-Counties of Elgeyo-Marakwet.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto min-w-0">
                  <div className="relative w-full sm:w-64 md:w-72 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search projects, wards, or specs..."
                      value={projectSearch}
                      onChange={e => setProjectSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 min-h-[38px] bg-white border border-slate-300 rounded-xl text-xs sm:text-[13px] font-medium text-slate-900 placeholder-slate-500 focus:outline-hidden focus:border-[#14532D] shadow-2xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setGalleryModalOpen(true)}
                    className="flex-1 sm:flex-initial justify-center px-3.5 py-2 min-h-[38px] rounded-xl bg-[#14532D] hover:bg-[#0D3B20] text-white font-semibold text-xs sm:text-[13px] transition-all flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>Project Gallery</span>
                  </button>
                  <span className="text-xs font-mono font-bold text-[#14532D] bg-emerald-100 px-3 py-2 rounded-xl border border-emerald-300 shrink-0">
                    {filteredProjects.length} Projects
                  </span>
                </div>
              </div>

              {/* Sub-County Selector (5 Wide Columns) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                    Select Sub-County:
                  </span>
                  <span className="text-xs text-slate-600 font-medium">
                    Active: <strong className="text-[#14532D] font-semibold">{selectedSubCounty === 'all' ? 'All 4 Sub-Counties' : selectedSubCounty}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 min-[481px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  {subCounties.map(sc => {
                    const countInSub =
                      sc.id === 'all'
                        ? projects.length
                        : projects.filter(p => p.subCounty === sc.id).length;
                    const isSelected = selectedSubCounty === sc.id;

                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setSelectedSubCounty(sc.id)}
                        className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#14532D] text-white border-[#14532D] shadow-md'
                            : 'bg-[#F8FAF9] text-slate-900 border-slate-200 hover:border-[#14532D]/60 hover:bg-[#EBF3ED]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-xs sm:text-sm truncate">{sc.label}</p>
                          <span
                            className={`text-[11px] tabular-nums px-2 py-0.5 rounded-md font-bold ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-white text-[#14532D] border border-slate-300'
                            }`}
                          >
                            {countInSub}
                          </span>
                        </div>
                        <p className={`text-[11px] font-medium mt-1 truncate ${isSelected ? 'text-emerald-100' : 'text-slate-600'}`}>
                          {sc.wards}
                        </p>
                        <p className={`text-[11px] font-semibold mt-0.5 truncate ${isSelected ? 'text-[#D4A72C]' : 'text-emerald-800'}`}>
                          {sc.countDesc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Departmental Docket Filter Selector */}
              <div className="space-y-2.5 pt-2.5 border-t border-[#E8ECE9]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                    Filter by Departmental Docket:
                  </span>
                  {selectedDocket !== 'all' && (
                    <button
                      onClick={() => setSelectedDocket('all')}
                      className="text-xs text-[#14532D] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear Docket Filter
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {docketFilters.map(d => {
                    const isSelected = selectedDocket === d.id;
                    const IconComp = d.icon;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDocket(d.id)}
                        className={`px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4A72C] text-[#061C10] shadow-sm border border-[#D4A72C]'
                            : 'bg-[#F3F5F4] text-slate-800 border border-slate-300 hover:border-[#14532D]/50 hover:bg-white'
                        }`}
                      >
                        <IconComp className={`w-3.5 h-3.5 ${isSelected ? 'text-[#061C10]' : d.color}`} />
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Projects Multi-Column Grid (Up to 4 columns on wide screens) */}
              {loadingData ? (
                <div className="py-12 text-center text-xs sm:text-sm text-slate-600 space-y-3">
                  <div className="w-7 h-7 border-3 border-[#14532D] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="font-semibold">Loading verified county infrastructure register across 4 Sub-Counties...</p>
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="py-12 text-center bg-[#F3F5F4] rounded-2xl border border-dashed border-slate-300 p-6 space-y-2">
                  <Layers className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="font-semibold text-sm text-slate-900">No infrastructure projects match this filter.</p>
                  <p className="text-xs text-slate-600 font-normal">Try selecting "All Dockets" or a different Sub-County.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
                  {filteredProjects.map(project => {
                    const IconComp = getDocketIcon(project.docketId, project.category);
                    return (
                      <div
                        key={project.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between space-y-3 shadow-xs"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-[#14532D] shrink-0 shadow-2xs">
                              <IconComp className="w-4 h-4 text-[#14532D]" />
                            </div>
                            <span className="tabular-nums text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-300">
                              {project.ref}
                            </span>
                          </div>

                          <div>
                            <h3 className="font-semibold text-xs sm:text-sm text-slate-900 line-clamp-2 leading-snug">
                              {project.name}
                            </h3>
                            <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#8B4513] shrink-0" />
                              <span className="font-semibold text-[#14532D]">{project.subCounty}</span>
                              {project.ward && <span className="text-slate-600 font-normal">· {project.ward} Ward</span>}
                            </div>
                          </div>

                          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-600 font-medium">Status:</span>
                              <strong className="text-emerald-800 font-semibold truncate max-w-[160px]">{project.status}</strong>
                            </div>
                            {project.subCategory && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-600 font-medium">Category:</span>
                                <span className="font-semibold text-slate-900 truncate max-w-[160px]">{project.subCategory}</span>
                              </div>
                            )}
                            {project.verificationSource && (
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                                <span className="text-slate-600 font-medium">Authority:</span>
                                <span className="text-[11px] font-medium text-slate-700 truncate max-w-[160px]">{project.verificationSource}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Footer: Rating & Action */}
                        <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-[#D4A72C] text-[#D4A72C]" />
                            <span>{project.avgRating || 5.0}</span>
                            <span className="text-[11px] text-slate-500 font-normal">({project.feedbackCount || 0})</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenFeedbackForProject(project)}
                            className="px-3 py-1.5 bg-white hover:bg-[#14532D] hover:text-white text-[#14532D] font-semibold text-xs rounded-xl border border-slate-300 hover:border-[#14532D] transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Share Reaction</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ------------------------------------------------------------ */}
            {/* C. FULL-WIDTH CITIZEN REACTIONS & FEEDBACK                   */}
            {/* ------------------------------------------------------------ */}
            <section
              id="citizen-feedback-section"
              className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 py-8 md:py-10 bg-[#F3F5F4] space-y-5"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between pb-3.5 border-b border-[#DCE3DE] gap-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D4A72C] ring-4 ring-[#D4A72C]/20" />
                    <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-[#14532D] tracking-tight">
                      Citizens Reactions & Community Feedback
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 font-normal mt-1 max-w-3xl leading-relaxed">
                    Direct resident voice, project feedback, and community sentiment from citizens across Keiyo North, Keiyo South, Marakwet West, and Marakwet East.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModalFormData({
                      projectId: '',
                      projectName: 'General County Infrastructure',
                      docketId: '',
                      subCounty: 'Keiyo North',
                      ward: '',
                      citizenName: '',
                      isAnonymous: false,
                      reactionType: 'praise',
                      rating: 5,
                      feedbackText: '',
                    });
                    setFeedbackSuccessMsg('');
                    setFeedbackModalOpen(true);
                  }}
                  className="px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white font-semibold text-xs sm:text-[13px] rounded-xl shadow-sm flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#D4A72C]" />
                  <span>Submit Citizen Reaction / Feedback</span>
                </button>
              </div>

              {/* Citizen Pulse KPI Ribbon (4 Full-Width Cards) */}
              <div className="grid grid-cols-1 min-[481px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 space-y-1 shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
                    Satisfaction Pulse
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-[#14532D]">{feedbackMetrics.positiveRate}%</span>
                    <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-900 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md">Positive Rating</span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 font-normal">Based on verified citizen reviews</p>
                </div>

                <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 space-y-1 shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
                    Verified Reactions
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-[#14532D]">{feedbackMetrics.count}</span>
                    <MessageSquare className="w-4 h-4 text-[#D4A72C]" />
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 font-normal">Across all 4 Sub-Counties</p>
                </div>

                <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 space-y-1 shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
                    Community Endorsements
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-blue-800">{feedbackMetrics.praiseCount}</span>
                    <HeartHandshake className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 font-normal">Praise & project milestone backing</p>
                </div>

                <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 space-y-1 shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
                    Civic Suggestions & Snags
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl font-bold tabular-nums text-amber-800">{feedbackMetrics.suggestionsCount}</span>
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 font-normal">Executive follow-up action items</p>
                </div>
              </div>

              {/* Feedback Filters Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#DCE3DE]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800 mr-1 w-full sm:w-auto">Filter by Sub-County:</span>
                  {['all', 'Keiyo North', 'Keiyo South', 'Marakwet West', 'Marakwet East'].map(sc => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setFeedbackSubCountyFilter(sc)}
                      className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                        feedbackSubCountyFilter === sc
                          ? 'bg-[#14532D] text-white shadow-xs'
                          : 'bg-white text-slate-800 border border-slate-200'
                      }`}
                    >
                      {sc === 'all' ? 'All Sub-Counties' : sc}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                  <span className="text-xs font-semibold text-slate-800">Reaction Type:</span>
                  <select
                    value={feedbackReactionFilter}
                    onChange={e => setFeedbackReactionFilter(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 min-h-[36px] bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 shadow-2xs focus:outline-hidden focus:border-[#14532D]"
                  >
                    <option value="all">All Reactions</option>
                    <option value="praise">Community Praise</option>
                    <option value="endorsement">Official Endorsement</option>
                    <option value="suggestion">Constructive Suggestions</option>
                    <option value="defect_alert">Maintenance Alerts</option>
                  </select>
                </div>
              </div>

              {/* Feedback Multi-Column Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
                {filteredFeedback.map(fb => {
                  const isLiked = likedFeedbackIds.has(fb.id);
                  return (
                    <div
                      key={fb.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between space-y-3 shadow-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">{fb.citizen_name}</span>
                            {fb.is_anonymous ? (
                              <span className="text-[11px] text-slate-600 font-medium shrink-0">(Anon)</span>
                            ) : null}
                          </div>
                          {getReactionBadge(fb.reaction_type)}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-[#8B4513] shrink-0" />
                          <span className="font-semibold text-[#14532D]">{fb.sub_county}</span>
                          {fb.ward && <span>· {fb.ward}</span>}
                          <span>·</span>
                          <span className="font-semibold text-slate-900 truncate">{fb.project_name}</span>
                        </div>

                        {/* Star Rating Display */}
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map(starNum => (
                            <Star
                              key={starNum}
                              className={`w-3.5 h-3.5 ${
                                starNum <= (fb.rating || 5)
                                  ? 'fill-[#D4A72C] text-[#D4A72C]'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>

                        <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed font-normal bg-slate-50/80 p-3 rounded-xl border border-slate-200 shadow-2xs">
                          “{fb.feedback_text}”
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-700">
                        <span className="text-[11px] font-mono font-bold text-slate-600">
                          {fb.created_at ? new Date(fb.created_at).toLocaleDateString() : 'Verified Resident'}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleLikeFeedback(fb.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isLiked
                              ? 'bg-emerald-100 text-emerald-950 border border-emerald-300'
                              : 'bg-slate-100 hover:bg-slate-200 text-[#14532D] border border-slate-300'
                          }`}
                        >
                          <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-emerald-800 text-emerald-800' : 'text-[#14532D]'}`} />
                          <span>Endorse ({fb.likes_count || 0})</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* 4. Forgot Password Modal (County ICT Helpdesk) */}
      {forgotPasswordOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#DCE3DE] shadow-2xl max-w-md w-full p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8ECE9]">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#14532D]" />
                <h3 className="font-bold text-base text-[#14532D]">Staff Password Recovery</h3>
              </div>
              <button
                type="button"
                onClick={() => setForgotPasswordOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotSubmitted ? (
              <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="font-bold text-emerald-950 text-sm">Recovery Request Dispatched</p>
                <p className="text-emerald-800 leading-relaxed">
                  A verification token reset notice has been sent to the registered institutional inbox for <strong className="font-mono">{forgotEmail}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setForgotPasswordOpen(false)}
                  className="mt-2 px-4 py-2 bg-[#14532D] text-white font-bold rounded-xl text-xs"
                >
                  Close Window
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 text-xs">
                <p className="text-[#52665A] leading-relaxed">
                  Enter your official email address or National ID number. The County ICT Security Administrator will issue a single-use credential reset link.
                </p>

                <div>
                  <label className="block text-[#24332B] font-bold mb-1.5">Official County Email / Staff ID *</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. officer@elgeyomarakwet.go.ke"
                    value={forgotEmail}
                    onChange={e => setForgotEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-xl text-xs text-[#24332B] focus:outline-hidden focus:border-[#14532D]"
                  />
                </div>

                <div className="p-3 bg-[#F3F5F4] rounded-xl border border-[#DCE3DE] space-y-1 text-[11px] text-[#52665A]">
                  <div className="flex items-center gap-1.5 font-bold text-[#14532D]">
                    <PhoneCall className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>Emergency ICT Service Desk</span>
                  </div>
                  <p className="break-all sm:break-normal">Extension: <code className="font-mono font-bold text-[#24332B]">42000</code> · Email: <code className="font-mono font-bold text-[#24332B]">support.ict@elgeyomarakwet.go.ke</code></p>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E8ECE9]">
                  <button
                    type="button"
                    onClick={() => setForgotPasswordOpen(false)}
                    className="px-4 py-2 border border-[#DCE3DE] rounded-xl text-xs font-semibold text-[#52665A] hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#14532D] hover:bg-[#166534] text-white font-bold text-xs rounded-xl shadow-xs"
                  >
                    Send Reset Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 5. Interactive Citizen Feedback Submission Modal */}
      {feedbackModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <div>
                <h3 className="font-semibold text-base sm:text-lg text-[#14532D] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#D4A72C]" />
                  <span>Share Citizen Reaction & Feedback</span>
                </h3>
                <p className="text-xs text-slate-600 font-normal mt-1">
                  Your voice directly empowers transparent and accountable county delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {feedbackSuccessMsg ? (
              <div className="p-5 bg-emerald-50 border border-emerald-300 rounded-2xl text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                <p className="font-semibold text-emerald-950 text-sm sm:text-base">{feedbackSuccessMsg}</p>
                <p className="text-xs text-emerald-800 font-normal">Your reaction has been published to the county portal.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmitFeedback} className="space-y-3.5">
                <div>
                  <label className="block text-slate-900 font-semibold text-xs mb-1">Project Name *</label>
                  <input
                    type="text"
                    required
                    value={modalFormData.projectName}
                    onChange={e => setModalFormData({ ...modalFormData, projectName: e.target.value })}
                    placeholder="e.g. Iten County Referral Hospital Oxygen Plant"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] text-slate-900 font-medium focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-900 font-semibold text-xs mb-1">Sub-County *</label>
                    <select
                      value={modalFormData.subCounty}
                      onChange={e => setModalFormData({ ...modalFormData, subCounty: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-900 focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                    >
                      <option value="Keiyo North">Keiyo North</option>
                      <option value="Keiyo South">Keiyo South</option>
                      <option value="Marakwet West">Marakwet West</option>
                      <option value="Marakwet East">Marakwet East</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-900 font-semibold text-xs mb-1">Ward (Optional)</label>
                    <input
                      type="text"
                      value={modalFormData.ward}
                      onChange={e => setModalFormData({ ...modalFormData, ward: e.target.value })}
                      placeholder="e.g. Tambach, Metkei, Endo"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] text-slate-900 font-medium focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-900 font-semibold text-xs mb-1">Your Name / Title</label>
                    <input
                      type="text"
                      disabled={modalFormData.isAnonymous}
                      value={modalFormData.citizenName}
                      onChange={e => setModalFormData({ ...modalFormData, citizenName: e.target.value })}
                      placeholder="e.g. Kiprono Koech (Farmer)"
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] text-slate-900 font-medium disabled:opacity-50 focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                    />
                  </div>

                  <div className="flex items-center sm:pt-5">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={modalFormData.isAnonymous}
                        onChange={e => setModalFormData({ ...modalFormData, isAnonymous: e.target.checked })}
                        className="w-4 h-4 rounded text-[#14532D] focus:ring-[#14532D]"
                      />
                      <span>Post Anonymously</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-900 font-semibold text-xs mb-1">Reaction Category *</label>
                  <select
                    value={modalFormData.reactionType}
                    onChange={e => setModalFormData({ ...modalFormData, reactionType: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-900 focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                  >
                    <option value="praise">Community Praise (Commend county work)</option>
                    <option value="endorsement">Official Endorsement (Support project milestone)</option>
                    <option value="suggestion">Constructive Suggestion (Recommend enhancement)</option>
                    <option value="defect_alert">Maintenance Alert (Report snag or repair needed)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-900 font-semibold text-xs mb-1">Star Rating (1 to 5 Stars)</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map(starNum => (
                      <button
                        key={starNum}
                        type="button"
                        onClick={() => setModalFormData({ ...modalFormData, rating: starNum })}
                        className="p-1 rounded cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            starNum <= modalFormData.rating
                              ? 'fill-[#D4A72C] text-[#D4A72C]'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-bold text-[#14532D] ml-1.5">
                      {modalFormData.rating} / 5 Stars
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-900 font-semibold text-xs mb-1">Your Feedback Message *</label>
                  <textarea
                    required
                    rows={3}
                    value={modalFormData.feedbackText}
                    onChange={e => setModalFormData({ ...modalFormData, feedbackText: e.target.value })}
                    placeholder="Share specific observations on this project, service quality, or civic impact on the local community..."
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-[13px] text-slate-900 font-medium focus:outline-hidden focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setFeedbackModalOpen(false)}
                    className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingFeedback}
                    className="px-5 py-2 bg-[#14532D] hover:bg-[#166534] text-white font-semibold text-xs rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    {submittingFeedback ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Publish Citizen Reaction</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. FULL-WIDTH DARK FOOTER (BALANCED 4-COLUMN DISTRIBUTION)     */}
      {/* ============================================================== */}
      <footer className="w-full bg-[#071F11] text-slate-200 border-t border-[#133F23] mt-auto shrink-0 z-20">
        {/* Tri-Color Top Accent Line */}
        <div className="flex h-1 w-full overflow-hidden">
          <div className="w-1/3 bg-[#8B4513]" />
          <div className="w-1/3 bg-white/70" />
          <div className="w-1/3 bg-[#14532D]" />
        </div>

        {/* 4-Column Balanced Grid */}
        <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 py-8 lg:py-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
            {/* Column 1: Crest & Institutional Headquarters */}
            <div className="space-y-3.5 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={activeCrestUrl}
                  alt="County Coat of Arms"
                  className="h-12 w-auto object-contain drop-shadow-md shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-white text-xs sm:text-sm tracking-tight leading-snug break-words">
                    COUNTY GOVERNMENT OF ELGEYO-MARAKWET
                  </h4>
                  <span className="text-[10px] text-[#D4A72C] tabular-nums font-semibold block break-words">
                    County Code 028 · Republic of Kenya
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed break-words">
                P.O. Box 220 - 30700, Iten, Kenya<br />
                County Executive Headquarters, Iten Municipality<br />
                Great Rift Valley & Kerio Valley Escarpment
              </p>

              <div className="text-[11px] text-emerald-300 font-mono break-words">
                Official Portal: <a href="https://elgeyomarakwet.go.ke" target="_blank" rel="noreferrer" className="underline hover:text-white">elgeyomarakwet.go.ke</a>
              </div>
            </div>

            {/* Column 2: Administrative Sub-Counties & Wards */}
            <div className="space-y-3 min-w-0">
              <h5 className="font-bold text-white text-xs uppercase tracking-wider text-[#D4A72C] flex items-center gap-1.5">
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Administrative Sub-Counties</span>
              </h5>
              <ul className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
                <li className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1">
                  <span>Keiyo North Sub-County</span>
                  <span className="text-[10px] text-emerald-300 font-mono">Iten Seat</span>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1">
                  <span>Keiyo South Sub-County</span>
                  <span className="text-[10px] text-emerald-300 font-mono">Chepkorio Seat</span>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1">
                  <span>Marakwet West Sub-County</span>
                  <span className="text-[10px] text-emerald-300 font-mono">Kapsowar Seat</span>
                </li>
                <li className="flex flex-wrap items-center justify-between gap-2">
                  <span>Marakwet East Sub-County</span>
                  <span className="text-[10px] text-emerald-300 font-mono">Chesoi / Tot Seat</span>
                </li>
              </ul>
              <p className="text-[10px] text-slate-400 font-mono">20 Constitutionally Gazetted Electoral Wards</p>
            </div>

            {/* Column 3: Legal & Statutory Framework */}
            <div className="space-y-3 min-w-0">
              <h5 className="font-bold text-white text-xs uppercase tracking-wider text-[#D4A72C] flex items-center gap-1.5">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Statutory Governance Framework</span>
              </h5>
              <ul className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
                <li className="border-b border-white/10 pb-1">
                  Constitution of Kenya 2010 (Chapter 11 Devolution)
                </li>
                <li className="border-b border-white/10 pb-1">
                  County Governments Act No. 17 of 2012
                </li>
                <li className="border-b border-white/10 pb-1">
                  Public Finance Management Act (PFMA) 2012
                </li>
                <li>
                  Kenya Data Protection Act No. 24 of 2019
                </li>
              </ul>
            </div>

            {/* Column 4: Platform Security & County Heritage */}
            <div className="space-y-3 min-w-0">
              <h5 className="font-bold text-white text-xs uppercase tracking-wider text-[#D4A72C] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>EMC 360 Security Architecture</span>
              </h5>
              <p className="text-xs text-slate-300 leading-relaxed">
                Cryptographic audit trails and Role-Based Access Control (RBAC) enforce strict administrative boundaries for the Governor, CECMs, and Accounting Officers.
              </p>
              <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">County Motto:</span>
                  <strong className="text-[#D4A72C] font-bold">{brand.countyMotto}</strong>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Typography Standard:</span>
                  <span className="text-emerald-300 font-semibold">Inter (EMC 360 Official)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Legal & Copyright Bar */}
          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left text-[11px] text-slate-400 gap-3">
            <p>
              © 2026 County Government of Elgeyo-Marakwet · All Rights Reserved.
            </p>
            <p className="font-mono text-[10px] text-emerald-300">
              Devolved Republic of Kenya · One County. One System. Informed Decisions. Better Services.
            </p>
          </div>
        </div>
      </footer>

      <ProjectGalleryModal
        isOpen={galleryModalOpen}
        onClose={() => setGalleryModalOpen(false)}
        initialProjects={projects}
      />

      <PublicCitizenHubModal
        isOpen={citizenHubOpen}
        onClose={() => setCitizenHubOpen(false)}
      />
    </div>
  );
};
