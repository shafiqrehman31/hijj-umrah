import React, { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { InfoModal, InfoModalState } from './components/InfoModal';
import { MonthsAndWhySection } from './components/MonthsAndWhySection';
import { PackageBookingModal } from './components/PackageBookingModal';
import { PackageSections } from './components/PackageSections';
import { PageView } from './components/PageView';
import { PartnersStepsTestimonialsFaq } from './components/PartnersStepsTestimonialsFaq';
import { ThankYouPage, ThankYouPageData } from './components/ThankYouPage';
import { TrustSection } from './components/TrustSection';
import { UserDashboardModal } from './components/UserDashboardModal';
import {
  FirebaseProvider,
  QuoteSubmissionResult,
  useFirebase,
} from './context/FirebaseContext';
import { TravelPackage } from './types';

const THANK_YOU_STORAGE_KEY = 'hidayah_last_thankyou_v1';

const MainAppShell: React.FC = () => {
  const { siteContent, adminRouteSlug, cmsReady } = useFirebase();

  const parseHash = (hashStr: string, slug: string) => {
    const clean = hashStr.replace(/^#/, '');
    if (clean.toLowerCase() === slug.toLowerCase()) {
      return { mode: 'admin' as const, pageSlug: '' };
    }
    if (clean.toLowerCase() === 'thank-you') {
      return { mode: 'thank-you' as const, pageSlug: '' };
    }
    if (clean.toLowerCase().startsWith('page/')) {
      return { mode: 'page' as const, pageSlug: clean.slice(5) };
    }
    return { mode: 'home' as const, pageSlug: '' };
  };

  const [routeState, setRouteState] = useState<{
    mode: 'home' | 'page' | 'admin' | 'thank-you';
    pageSlug: string;
  }>(() => parseHash(window.location.hash, 'admin'));

  const [thankYouData, setThankYouData] = useState<ThankYouPageData | null>(() => {
    try {
      const raw = sessionStorage.getItem(THANK_YOU_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ThankYouPageData) : null;
    } catch {
      return null;
    }
  });

  const [selectedPkg, setSelectedPkg] = useState<TravelPackage | null>(null);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalState>({ type: 'none' });

  // Sync hash routing with configurable adminRouteSlug, #thank-you, and #page/<slug>
  useEffect(() => {
    const handleHashChange = () => {
      const clean = window.location.hash.replace(/^#/, '');
      if (clean.toLowerCase() === 'dashboard') {
        setDashboardOpen(true);
        return;
      }
      const next = parseHash(window.location.hash, adminRouteSlug);
      setRouteState(next);
      if (next.mode === 'page' || next.mode === 'thank-you') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [adminRouteSlug]);

  // Dynamically sync browser Favicon & Page Title when updated in Admin Panel
  useEffect(() => {
    const brand = siteContent.contact.brandName || 'Hidayah Travels';
    const titleStr = `${brand} — UK Hajj & Umrah Pilgrimage Agency`;
    document.title = titleStr;
    const ogTitle = document.querySelector("meta[property='og:title']");
    if (ogTitle) ogTitle.setAttribute('content', titleStr);

    const fav = siteContent.branding?.faviconUrl;
    if (!fav) return;
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = fav;
  }, [siteContent.branding?.faviconUrl, siteContent.contact.brandName]);

  // Notify Google Tag Manager dataLayer on SPA route changes
  useEffect(() => {
    const win = window as unknown as {
      dataLayer?: Array<Record<string, unknown>>;
    };
    win.dataLayer = win.dataLayer || [];
    const pagePath =
      routeState.mode === 'page'
        ? `/#page/${routeState.pageSlug}`
        : routeState.mode === 'thank-you'
          ? '/#thank-you'
          : routeState.mode === 'admin'
            ? `/#${adminRouteSlug}`
            : '/';
    win.dataLayer.push({
      event: 'page_view',
      page_path: pagePath,
      page_title: document.title,
      page_location: window.location.href,
    });
  }, [routeState.mode, routeState.pageSlug, adminRouteSlug]);

  const scrollToElement = (id: string) => {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  const openPage = (slug: string) => {
    window.location.hash = `#page/${slug}`;
    setRouteState({ mode: 'page', pageSlug: slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openThankYou = (result: QuoteSubmissionResult, recipientEmail: string) => {
    const nextData: ThankYouPageData = { result, recipientEmail };
    setThankYouData(nextData);
    try {
      sessionStorage.setItem(THANK_YOU_STORAGE_KEY, JSON.stringify(nextData));
    } catch {
      // Ignore storage quota restrictions
    }
    setSelectedPkg(null);
    window.location.hash = '#thank-you';
    setRouteState({ mode: 'thank-you', pageSlug: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goHome = (scrollId?: string) => {
    window.location.hash = '#home';
    setRouteState({ mode: 'home', pageSlug: '' });
    if (scrollId) {
      scrollToElement(scrollId);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const LEGACY_SCROLL_TO_PAGE: Record<string, string> = {
    'packages-3-star': '3-star-umrah',
    'packages-4-star': '4-star-umrah',
    'packages-5-star': '5-star-umrah',
    'packages-ramadan': 'ramadan-umrah',
    'footer-contact': 'contact-us',
    'months-section': 'january-umrah',
    'hajj-all': 'hajj-packages',
    'umrah-all': 'umrah-packages',
  };

  const handleAction = (actionType: string, target: string) => {
    if (actionType === 'home') {
      goHome();
      return;
    }

    if (actionType === 'page') {
      openPage(target);
      return;
    }

    if (actionType === 'scroll') {
      if (LEGACY_SCROLL_TO_PAGE[target]) {
        openPage(LEGACY_SCROLL_TO_PAGE[target]);
      } else {
        goHome(target);
      }
      return;
    }

    if (actionType === 'filter-month') {
      openPage(`${target.toLowerCase()}-umrah`);
      return;
    }

    if (actionType === 'filter-category' || actionType === 'filter-city') {
      openPage(LEGACY_SCROLL_TO_PAGE[target] || target);
      return;
    }

    if (actionType === 'modal') {
      openPage(target);
    }
  };

  const openAdminPortal = () => {
    window.location.hash = `#${adminRouteSlug}`;
    setRouteState({ mode: 'admin', pageSlug: '' });
  };

  if (routeState.mode === 'admin') {
    return (
      <AdminDashboard
        onExitAdmin={() => goHome()}
        onSlugChanged={(newSlug) => {
          window.location.hash = `#${newSlug}`;
        }}
      />
    );
  }

  if (!cmsReady) {
    return (
      <div className="min-h-screen bg-[#FAFAF8] flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-2 border-[#0B3B2E]/20 border-t-[#0B3B2E] animate-spin" />
      </div>
    );
  }

  const activeCmsPage =
    routeState.mode === 'page'
      ? siteContent.pages.items.find((p) => p.slug === routeState.pageSlug) ||
        siteContent.pages.items[0]
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-slate-900">
      <Header
        onAction={handleAction}
        onOpenQuoteModal={() => goHome('quote-form')}
      />

      <main className="flex-1">
        {routeState.mode === 'thank-you' ? (
          <ThankYouPage
            data={thankYouData}
            onBackHome={() => goHome()}
            onExplorePackages={() => openPage('umrah-packages')}
          />
        ) : activeCmsPage ? (
          <PageView
            page={activeCmsPage}
            onBackHome={() => goHome()}
            onSelectPackage={(pkg) => setSelectedPkg(pkg)}
            onQuoteSuccess={openThankYou}
          />
        ) : (
          <>
            {/* Section 1: Makkah Liquid Glass Hero + Quote Form */}
            <HeroSection
              onOpenBeatPrice={() => openPage('beat-my-price')}
              onQuoteSuccess={openThankYou}
            />

            {/* Section 2: Your Trust, Our Priority */}
            <TrustSection
              onVerifyAtol={() => setInfoModal({ type: 'atol' })}
              onReadReviews={() => scrollToElement('pilgrim-stories')}
              onWatchVideo={() => {
                if (siteContent.videoSection.videos[0]) {
                  setInfoModal({
                    type: 'video',
                    video: siteContent.videoSection.videos[0],
                  });
                }
              }}
            />

            {/* Sections 3, 4, 5, 6, 7: 3★ (Basmalah), 4★, 5★, Ramadan, Limited Time Premium (2-col) */}
            <PackageSections
              activeFilter={null}
              onClearFilter={() => {}}
              onSelectDetails={(pkg) => setSelectedPkg(pkg)}
            />

            {/* Section 8: Choose Your Umrah Month + Why Choose Us */}
            <MonthsAndWhySection
              onSelectMonth={(month) => openPage(`${month.toLowerCase()}-umrah`)}
            />

            {/* Sections 9, 10, 11, 12, 13: Airlines, Process Steps, Stories, Video Testimonials, FAQ */}
            <PartnersStepsTestimonialsFaq
              onOpenStoriesModal={() => setInfoModal({ type: 'stories' })}
              onSelectVideo={(video) => setInfoModal({ type: 'video', video })}
            />
          </>
        )}
      </main>

      <Footer onAction={handleAction} />

      {/* Package Details & Real-Time Slot Booking Modal */}
      <PackageBookingModal
        pkg={selectedPkg}
        onClose={() => setSelectedPkg(null)}
        onBookingCreated={() => {
          setSelectedPkg(null);
          setDashboardOpen(true);
        }}
        onReservationSubmitted={openThankYou}
      />

      {/* Pilgrim Dashboard Modal (Accessible after booking or via #dashboard) */}
      <UserDashboardModal
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        onOpenAdminShortcut={openAdminPortal}
      />

      {/* ATOL / Stories / Video / Email Confirmation Modal */}
      <InfoModal
        state={infoModal}
        onClose={() => setInfoModal({ type: 'none' })}
        onScrollToQuote={() => goHome('quote-form')}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <MainAppShell />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
