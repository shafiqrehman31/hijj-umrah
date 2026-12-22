import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  hashSecret,
  sanitizeId,
  testConnection,
} from '../firebase';
import {
  DEFAULT_NAVIGATION,
  DEFAULT_PACKAGES,
  DEFAULT_SITE_CONTENT,
} from '../data/defaultSiteData';
import { replaceBrandAndDomainDeep } from '../utils/brandReplacer';
import {
  formatWhatsAppDigits,
  replaceContactDetailsDeep,
  sanitizeLegacyAtolDeep,
} from '../utils/contactUtils';
import {
  firePlatformConversionPixels,
  initAdPixels,
  registerAdEventRecorder,
  resolveVisitorAttribution,
} from '../utils/adAttribution';
import {
  AdEventRecord,
  AdEventType,
  AdminNotification,
  AdminSettings,
  AppNotification,
  BookingRecord,
  BookingStatus,
  NavigationConfig,
  PaymentMethod,
  PaymentRecord,
  QuoteRecord,
  SiteCmsData,
  TravelPackage,
} from '../types';

export interface QuoteSubmissionInput {
  departureDate: string;
  departureAirport: string;
  adults: number;
  children: number;
  infants: number;
  email: string;
  fullName: string;
  phone: string;
  packageReservation?: {
    packageTitle: string;
    nights: number;
    totalAmountGbp: number;
    notes?: string;
  };
}

export interface QuoteSubmissionResult {
  quoteId: string;
  emailSubject: string;
  emailBody: string;
  emailDelivered: boolean;
  senderEmail: string;
  fullName: string;
  phone: string;
  departureDate: string;
  departureAirport: string;
  adults: number;
  children: number;
  infants: number;
  packageTitle?: string;
}

export interface CreateBookingInput {
  pkg: TravelPackage;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  departureDate: string;
  departureAirport: string;
  adults: number;
  children: number;
  infants: number;
  payMode: 'deposit' | 'full' | 'later';
  paymentMethod: PaymentMethod;
  notes?: string;
}

interface FirebaseContextValue {
  authReady: boolean;
  cmsReady: boolean;
  currentUser: User | null;
  isAdminUser: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;

  packages: TravelPackage[];
  siteContent: SiteCmsData;
  navigation: NavigationConfig;
  adminRouteSlug: string;

  userBookings: BookingRecord[];
  userPayments: PaymentRecord[];
  userNotifications: AppNotification[];

  adminQuotes: QuoteRecord[];
  adminBookings: BookingRecord[];
  adminNotifications: AdminNotification[];
  adminAdEvents: AdEventRecord[];
  adminSettings: AdminSettings | null;

  submitQuote: (input: QuoteSubmissionInput) => Promise<QuoteSubmissionResult>;
  createBooking: (input: CreateBookingInput) => Promise<BookingRecord>;
  makeMockPayment: (
    booking: BookingRecord,
    amountGbp: number,
    method: PaymentMethod
  ) => Promise<void>;
  toggleDocumentSubmitted: (
    booking: BookingRecord,
    field: 'passportSubmitted' | 'vaccineSubmitted'
  ) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;

  // Admin Operations
  savePackage: (pkg: TravelPackage) => Promise<void>;
  deletePackage: (packageId: string) => Promise<void>;
  saveSiteSection: <K extends keyof SiteCmsData>(
    sectionKey: K,
    payload: SiteCmsData[K]
  ) => Promise<void>;
  saveNavigationConfig: (config: NavigationConfig) => Promise<void>;
  updateQuoteStatus: (
    quoteId: string,
    status: QuoteRecord['status'],
    adminNotes?: string
  ) => Promise<void>;
  deleteQuote: (quoteId: string) => Promise<void>;
  deleteQuotesBatch: (quoteIds: string[]) => Promise<void>;
  updateBookingStatusAndNotify: (
    booking: BookingRecord,
    newStatus: BookingStatus,
    notificationTitle: string,
    notificationMessage: string,
    notificationType?: AppNotification['type']
  ) => Promise<void>;
  sendAutomatedCustomerReminder: (
    booking: BookingRecord,
    title: string,
    message: string,
    type: AppNotification['type']
  ) => Promise<void>;
  markAdminNotifRead: (notifId: string) => Promise<void>;
  verifyAdminSecondaryLogin: (username: string, password: string) => Promise<boolean>;
  updateAdminCredentials: (
    newUsername: string,
    newPassword: string,
    newRouteSlug: string
  ) => Promise<void>;
  updateGlobalBrandAndDomain: (
    newBrandName: string,
    newDomainName: string,
    syncEmailAndSocials?: boolean
  ) => Promise<void>;
  updateContactDetails: (nextContact: SiteCmsData['contact']) => Promise<void>;
  recordTestPhoneClick: () => Promise<void>;
  seedDefaultsNow: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const CMS_CACHE_KEY = 'hidayah_cms_cache_v2';
const PKGS_CACHE_KEY = 'hidayah_pkgs_cache_v1';
const NAV_CACHE_KEY = 'hidayah_nav_cache_v1';

function readLocalCache<T>(key: string, fallback: T): { data: T; hit: boolean } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { data: fallback, hit: false };
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return { data: fallback, hit: false };
    const parsed = JSON.parse(raw) as T;
    if (!parsed || typeof parsed !== 'object') return { data: fallback, hit: false };
    return { data: parsed, hit: true };
  } catch {
    return { data: fallback, hit: false };
  }
}

function writeLocalCache(key: string, value: unknown): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialCmsCache = useMemo(() => readLocalCache<SiteCmsData>(CMS_CACHE_KEY, DEFAULT_SITE_CONTENT), []);
  const initialPkgsCache = useMemo(() => readLocalCache<TravelPackage[]>(PKGS_CACHE_KEY, DEFAULT_PACKAGES), []);
  const initialNavCache = useMemo(() => readLocalCache<NavigationConfig>(NAV_CACHE_KEY, DEFAULT_NAVIGATION), []);

  const [authReady, setAuthReady] = useState(false);
  const [cmsReady, setCmsReady] = useState<boolean>(initialCmsCache.hit);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [packages, setPackages] = useState<TravelPackage[]>(
    Array.isArray(initialPkgsCache.data) && initialPkgsCache.data.length > 0
      ? initialPkgsCache.data
      : DEFAULT_PACKAGES
  );
  const [siteContent, setSiteContent] = useState<SiteCmsData>(() =>
    sanitizeLegacyAtolDeep({
      ...DEFAULT_SITE_CONTENT,
      ...initialCmsCache.data,
      contact: {
        ...DEFAULT_SITE_CONTENT.contact,
        ...(initialCmsCache.data?.contact || {}),
      },
      branding: {
        ...DEFAULT_SITE_CONTENT.branding,
        ...(initialCmsCache.data?.branding || {}),
        socialLinks: {
          ...DEFAULT_SITE_CONTENT.branding.socialLinks,
          ...(initialCmsCache.data?.branding?.socialLinks || {}),
        },
      },
      pages: initialCmsCache.data?.pages?.items?.length
        ? initialCmsCache.data.pages
        : DEFAULT_SITE_CONTENT.pages,
    })
  );
  const [navigation, setNavigation] = useState<NavigationConfig>(initialNavCache.data);

  const [userBookings, setUserBookings] = useState<BookingRecord[]>([]);
  const [userPayments, setUserPayments] = useState<PaymentRecord[]>([]);
  const [userNotifications, setUserNotifications] = useState<AppNotification[]>([]);

  const [adminQuotes, setAdminQuotes] = useState<QuoteRecord[]>([]);
  const [adminBookings, setAdminBookings] = useState<BookingRecord[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [adminAdEvents, setAdminAdEvents] = useState<AdEventRecord[]>([]);
  const [adminSettings, setAdminSettings] = useState<AdminSettings | null>(null);

  const isAdminUser = useMemo(() => {
    if (!currentUser || !currentUser.emailVerified) return false;
    return currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
  }, [currentUser]);

  // Safety timeout so first uncached cold load never stalls if Firestore is offline
  useEffect(() => {
    if (cmsReady) return;
    const timer = window.setTimeout(() => setCmsReady(true), 2200);
    return () => window.clearTimeout(timer);
  }, [cmsReady]);

  // 1. Test connection + Auth state listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // 2. Public live packages listener
  useEffect(() => {
    const q = query(collection(db, 'packages'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const loaded = snap.docs
            .map((d) => ({ ...(d.data() as TravelPackage), id: d.id }))
            .sort((a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99));
          setPackages(loaded);
          writeLocalCache(PKGS_CACHE_KEY, loaded);
        } else {
          setPackages(DEFAULT_PACKAGES);
        }
      },
      (err) => {
        console.warn('Packages snapshot fallback:', err.message);
      }
    );
    return () => unsub();
  }, []);

  // 3. Public live CMS siteContent listener
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'siteContent'),
      (snap) => {
        if (!snap.empty) {
          setSiteContent((prev) => {
            const next = { ...prev };
            snap.docs.forEach((d) => {
              const data = d.data() as { sectionKey?: keyof SiteCmsData; payload?: unknown };
              if (data.sectionKey && data.payload !== undefined) {
                if (
                  (data.sectionKey === 'airlines' || data.sectionKey === 'articles') &&
                  !Array.isArray(data.payload) &&
                  typeof data.payload === 'object' &&
                  data.payload !== null &&
                  'items' in data.payload
                ) {
                  (next as Record<string, unknown>)[data.sectionKey] = (
                    data.payload as { items: unknown }
                  ).items;
                } else if (data.sectionKey === 'contact' && typeof data.payload === 'object' && data.payload !== null) {
                  next.contact = {
                    ...prev.contact,
                    ...(data.payload as SiteCmsData['contact']),
                    domainName:
                      (data.payload as Partial<SiteCmsData['contact']>).domainName ||
                      prev.contact.domainName ||
                      'hidayahtravels.co.uk',
                  };
                } else {
                  (next as Record<string, unknown>)[data.sectionKey] = data.payload;
                }
              }
            });
            const cleanedNext = sanitizeLegacyAtolDeep(next);
            writeLocalCache(CMS_CACHE_KEY, cleanedNext);
            return cleanedNext;
          });
        }
        setCmsReady(true);
      },
      (err) => {
        console.warn('SiteContent snapshot fallback:', err.message);
        setCmsReady(true);
      }
    );
    return () => unsub();
  }, []);

  // 4. Public live navigation listener
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'navigation', 'main'),
      (snap) => {
        if (snap.exists()) {
          const navData = snap.data() as NavigationConfig;
          setNavigation(navData);
          writeLocalCache(NAV_CACHE_KEY, navData);
        }
      },
      (err) => {
        console.warn('Navigation snapshot fallback:', err.message);
      }
    );
    return () => unsub();
  }, []);

  // 5. Authenticated User Dashboard listeners
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified) {
      setUserBookings([]);
      setUserPayments([]);
      setUserNotifications([]);
      return;
    }

    const bookingsQ = query(
      collection(db, 'bookings'),
      where('userId', '==', currentUser.uid)
    );
    const unsubBookings = onSnapshot(
      bookingsQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as BookingRecord), id: d.id }));
        setUserBookings(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );

    const paymentsQ = query(
      collection(db, 'payments'),
      where('userId', '==', currentUser.uid)
    );
    const unsubPayments = onSnapshot(
      paymentsQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as PaymentRecord), id: d.id }));
        setUserPayments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    const notifsQ = query(
      collection(db, 'notifications'),
      where('userId', '==', currentUser.uid)
    );
    const unsubNotifs = onSnapshot(
      notifsQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as AppNotification), id: d.id }));
        setUserNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubBookings();
      unsubPayments();
      unsubNotifs();
    };
  }, [authReady, currentUser]);

  // 6. Admin-only real-time listeners + automatic first-run seeding
  useEffect(() => {
    if (!authReady || !isAdminUser) {
      setAdminQuotes([]);
      setAdminBookings([]);
      setAdminNotifications([]);
      setAdminAdEvents([]);
      setAdminSettings(null);
      return;
    }

    const unsubQuotes = onSnapshot(
      query(collection(db, 'quotes'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setAdminQuotes(snap.docs.map((d) => ({ ...(d.data() as QuoteRecord), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'quotes')
    );

    const unsubAdminBookings = onSnapshot(
      query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setAdminBookings(snap.docs.map((d) => ({ ...(d.data() as BookingRecord), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );

    const unsubAdminNotifs = onSnapshot(
      query(collection(db, 'adminNotifications'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setAdminNotifications(
          snap.docs.map((d) => ({ ...(d.data() as AdminNotification), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminNotifications')
    );

    const unsubAdminAdEvents = onSnapshot(
      query(collection(db, 'adEvents'), orderBy('createdAt', 'desc'), limit(500)),
      (snap) => {
        setAdminAdEvents(
          snap.docs.map((d) => ({ ...(d.data() as AdEventRecord), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'adEvents')
    );

    const unsubAdminSettings = onSnapshot(
      doc(db, 'adminSettings', 'security'),
      async (snap) => {
        if (snap.exists()) {
          setAdminSettings(snap.data() as AdminSettings);
        } else {
          // Initialize default admin security credentials (admin / AqdasAdmin2026!)
          const defaultHash = await hashSecret('AqdasAdmin2026!');
          const initSettings: AdminSettings = {
            username: 'admin',
            passwordHash: defaultHash,
            adminRouteSlug: 'admin',
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'adminSettings', 'security'), initSettings);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'adminSettings/security')
    );

    // Seed CMS & Packages if Firestore hasn't been initialized yet
    (async () => {
      try {
        const navSnap = await getDoc(doc(db, 'navigation', 'main'));
        if (!navSnap.exists()) {
          await seedDefaultsInternal();
        }
      } catch (e) {
        console.warn('Auto-seed check skipped:', e);
      }
    })();

    return () => {
      unsubQuotes();
      unsubAdminBookings();
      unsubAdminNotifs();
      unsubAdminAdEvents();
      unsubAdminSettings();
    };
  }, [authReady, isAdminUser]);

  // 7. Initialize Facebook Pixel / TikTok Pixel when configured & record 1 visit event per session
  useEffect(() => {
    if (siteContent.adTracking) {
      initAdPixels(siteContent.adTracking);
    }
  }, [siteContent.adTracking]);

  const adminRouteSlugRef = useRef<string>(navigation.adminRouteSlug || 'admin');
  useEffect(() => {
    adminRouteSlugRef.current = navigation.adminRouteSlug || 'admin';
  }, [navigation.adminRouteSlug]);

  const lastClickEventAtRef = useRef<Record<string, number>>({});

  const recordAdEvent = async (
    eventType: AdEventType,
    estimatedValueGbp?: number,
    clickLocation?: string,
    allowFromAdmin?: boolean
  ): Promise<void> => {
    if (typeof window === 'undefined') return;
    if (!allowFromAdmin) {
      const hash = window.location.hash.replace(/^#/, '').toLowerCase();
      const adminSlug = (adminRouteSlugRef.current || 'admin').toLowerCase();
      if (hash === adminSlug || hash === 'admin') return;
    }

    // Only deduplicate page visits once per session; record EVERY phone/WhatsApp click
    // (guarded only by a 1.2s anti-double-tap debounce so accidental double-fires don't duplicate).
    if (eventType === 'visit') {
      const dedupeKey = 'hidayah_ad_evt_visit_v1';
      try {
        if (window.sessionStorage.getItem(dedupeKey)) return;
        window.sessionStorage.setItem(dedupeKey, '1');
      } catch {
        // Proceed if sessionStorage is restricted
      }
    } else if (eventType === 'phone_click' || eventType === 'whatsapp_click') {
      const now = Date.now();
      const lastAt = lastClickEventAtRef.current[eventType] || 0;
      if (!allowFromAdmin && now - lastAt < 1200) return;
      lastClickEventAtRef.current[eventType] = now;
    }

    const attr = resolveVisitorAttribution();
    const eventId = `adev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sessionIdClean = sanitizeId(attr.sessionId).slice(0, 64) || `sess_${Date.now()}`;

    const payload: Record<string, unknown> = {
      sessionId: sessionIdClean,
      platform: attr.platform,
      eventType,
      utmSource: attr.utmSource.slice(0, 80),
      utmMedium: attr.utmMedium.slice(0, 80),
      utmCampaign: attr.utmCampaign.slice(0, 120),
      landingPath: attr.landingPath.slice(0, 160),
      referrerHost: attr.referrerHost.slice(0, 120),
      hasClickId: Boolean(attr.hasClickId),
      createdAt: serverTimestamp(),
    };

    if (clickLocation && clickLocation.trim()) {
      payload.clickLocation = clickLocation.trim().slice(0, 80);
    }

    if (
      typeof estimatedValueGbp === 'number' &&
      Number.isFinite(estimatedValueGbp) &&
      estimatedValueGbp >= 0
    ) {
      payload.estimatedValueGbp = Math.min(500000, Math.round(estimatedValueGbp));
    }

    try {
      await setDoc(doc(db, 'adEvents', eventId), payload);
    } catch (err) {
      console.warn(
        'Ad event tracking skipped:',
        err instanceof Error ? err.message : 'unknown error'
      );
    }
  };

  const recordTestPhoneClick = async (): Promise<void> => {
    const win = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag === 'function') {
      win.gtag('event', 'conversion', {
        send_to: 'AW-18607195092/8QLUCJnTv84dENSHzahF',
        value: 1.0,
        currency: 'GBP',
      });
    }
    win.dataLayer.push({
      event: 'phone_click',
      send_to: 'AW-18607195092/8QLUCJnTv84dENSHzahF',
      phone_number: '0203 642 3999',
      click_location: 'Admin Test Verification',
    });
    await recordAdEvent('phone_click', undefined, 'Admin Test Verification', true);
  };

  useEffect(() => {
    registerAdEventRecorder((eventType, estimatedValueGbp, clickLocation) => {
      void recordAdEvent(eventType, estimatedValueGbp, clickLocation);
    });
    void recordAdEvent('visit');
    return () => registerAdEventRecorder(null);
    // Run once on mount for visitor session attribution
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const serializeSectionPayload = (payload: unknown) => {
    return Array.isArray(payload) ? { items: payload } : payload;
  };

  const seedDefaultsInternal = async () => {
    const batch = writeBatch(db);
    DEFAULT_PACKAGES.forEach((pkg) => {
      const ref = doc(db, 'packages', sanitizeId(pkg.id));
      batch.set(ref, { ...pkg, updatedAt: serverTimestamp() });
    });

    (Object.keys(DEFAULT_SITE_CONTENT) as Array<keyof SiteCmsData>).forEach((key) => {
      const ref = doc(db, 'siteContent', sanitizeId(key));
      batch.set(ref, {
        sectionKey: key,
        payload: serializeSectionPayload(DEFAULT_SITE_CONTENT[key]),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'navigation', 'main'), {
      ...DEFAULT_NAVIGATION,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  };

  const signInWithGoogle = async (): Promise<User | null> => {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const dispatchCustomerEmail = async (params: {
    to: string;
    recipientName: string;
    subject: string;
    text: string;
    brandName: string;
    replyTo: string;
    summary?: {
      referenceId: string;
      customerName: string;
      customerEmail: string;
      phone: string;
      departureDate: string;
      departureAirport: string;
      adults: number;
      children: number;
      infants: number;
      packageTitle?: string;
      nights?: number;
      estimatedTotalGbp?: number;
      notes?: string;
      agencyPhone?: string;
      agencyWhatsapp?: string;
      agencyAddress?: string;
      domainName?: string;
    };
  }): Promise<{ delivered: boolean; from: string }> => {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 8000);
      const emailRes = await fetch('/api/send-quote-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(params),
      });
      window.clearTimeout(timeoutId);
      if (emailRes.ok) {
        const data = (await emailRes.json()) as {
          delivered?: boolean;
          from?: string;
        };
        return {
          delivered: Boolean(data.delivered),
          from: data.from || 'info@hidayahtravels.co.uk',
        };
      }
    } catch {
      // Non-blocking fallback when email provider endpoint is unavailable
    }
    return { delivered: false, from: 'info@hidayahtravels.co.uk' };
  };

  const submitQuote = async (input: QuoteSubmissionInput): Promise<QuoteSubmissionResult> => {
    const quoteId = `quote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const notifId = `admn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const activeBrand = siteContent.contact.brandName || 'Hidayah Travels';
    const activeDomain = siteContent.contact.domainName || 'hidayahtravels.co.uk';
    const activeAtol = (siteContent.contact.atolNumber || '').trim();
    const atolSuffix = activeAtol && !activeAtol.includes('11842') ? ` (${activeAtol})` : '';
    const pkgInfo = input.packageReservation;
    const emailSubject = pkgInfo
      ? `Your ${activeBrand} Reservation Inquiry: ${pkgInfo.packageTitle}`
      : `Your ${activeBrand} UK Umrah & Hajj Quote Request (${input.departureAirport})`;
    const cleanFullName = input.fullName.trim();
    const cleanEmail = input.email.trim();
    const cleanPhone = input.phone.trim();
    const emailBody = [
      `Assalamu Alaikum ${cleanFullName},`,
      '',
      pkgInfo
        ? `JazakAllahu Khayran for reserving "${pkgInfo.packageTitle}" with ${activeBrand}${atolSuffix}.`
        : `JazakAllahu Khayran for requesting a tailored pilgrimage quote with ${activeBrand}${atolSuffix}.`,
      '',
      'Summary of Your Inquiry:',
      `• Customer Name: ${cleanFullName}`,
      `• Email Address: ${cleanEmail}`,
      `• Contact Number: ${cleanPhone}`,
      ...(pkgInfo
        ? [
            `• Selected Package: ${pkgInfo.packageTitle} (${pkgInfo.nights} Nights)`,
            `• Estimated Total: £${pkgInfo.totalAmountGbp.toLocaleString()}`,
          ]
        : []),
      `• Departure Date: ${input.departureDate}`,
      `• Departure Airport: ${input.departureAirport}`,
      `• Travellers: ${input.adults} Adult(s), ${input.children} Child(ren), ${input.infants} Infant(s)`,
      ...(pkgInfo?.notes ? [`• Special Requests: ${pkgInfo.notes}`] : []),
      `• Reference ID: ${quoteId.toUpperCase()}`,
      '',
      'One of our senior UK Umrah specialists is reviewing live flight fares and Makkah/Madinah hotel availability for your exact dates and will contact you shortly to finalize everything.',
      '',
      `Need immediate assistance? Call ${siteContent.contact.phone} or WhatsApp +${formatWhatsAppDigits(siteContent.contact.whatsappNumber)}.`,
      '',
      'Warm regards,',
      `${activeBrand} UK Pilgrim Advisory Desk`,
      `${activeDomain} · ${siteContent.contact.officeAddress}`,
    ].join('\n');

    const attr = resolveVisitorAttribution();

    const quotePayload: Record<string, unknown> = {
      departureDate: input.departureDate,
      departureAirport: input.departureAirport,
      adults: Number(input.adults),
      children: Number(input.children),
      infants: Number(input.infants),
      email: input.email.trim(),
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      status: 'New',
      emailTemplateSubject: emailSubject.slice(0, 200),
      emailTemplateBody: emailBody.slice(0, 4000),
      adPlatform: attr.platform,
      ...(attr.utmCampaign ? { adCampaign: attr.utmCampaign.slice(0, 120) } : {}),
      ...(pkgInfo
        ? {
            adminNotes: `Package: ${pkgInfo.packageTitle} | Est. £${pkgInfo.totalAmountGbp.toLocaleString()}${
              pkgInfo.notes ? ` | Notes: ${pkgInfo.notes}` : ''
            }`.slice(0, 1000),
          }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (currentUser && currentUser.emailVerified) {
      quotePayload.userId = currentUser.uid;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'quotes', quoteId), quotePayload);
    batch.set(doc(db, 'adminNotifications', notifId), {
      title: pkgInfo
        ? `New Package Reservation from ${input.fullName.trim()}`.slice(0, 160)
        : `New Quote Request from ${input.fullName.trim()}`.slice(0, 160),
      message: `${pkgInfo ? `${pkgInfo.packageTitle} · ` : ''}${input.adults} Adults · ${input.departureAirport} · Depart ${input.departureDate} · ${input.phone}`.slice(0, 600),
      category: 'quote',
      relatedId: quoteId,
      read: false,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      firePlatformConversionPixels('quote_lead', pkgInfo?.totalAmountGbp);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `quotes/${quoteId}`);
    }

    const emailOutcome = await dispatchCustomerEmail({
      to: cleanEmail,
      recipientName: cleanFullName,
      subject: emailSubject,
      text: emailBody,
      brandName: activeBrand,
      replyTo: siteContent.contact.email || 'info@hidayahtravels.co.uk',
      summary: {
        referenceId: quoteId.toUpperCase(),
        customerName: cleanFullName,
        customerEmail: cleanEmail,
        phone: cleanPhone,
        departureDate: input.departureDate,
        departureAirport: input.departureAirport,
        adults: Number(input.adults),
        children: Number(input.children),
        infants: Number(input.infants),
        ...(pkgInfo
          ? {
              packageTitle: pkgInfo.packageTitle,
              nights: pkgInfo.nights,
              estimatedTotalGbp: pkgInfo.totalAmountGbp,
              notes: pkgInfo.notes,
            }
          : {}),
        agencyPhone: siteContent.contact.phone,
        agencyWhatsapp: formatWhatsAppDigits(siteContent.contact.whatsappNumber),
        agencyAddress: siteContent.contact.officeAddress,
        domainName: activeDomain,
      },
    });

    return {
      quoteId,
      emailSubject,
      emailBody,
      emailDelivered: emailOutcome.delivered,
      senderEmail: emailOutcome.from,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      departureDate: input.departureDate,
      departureAirport: input.departureAirport,
      adults: Number(input.adults),
      children: Number(input.children),
      infants: Number(input.infants),
      packageTitle: pkgInfo?.packageTitle,
    };
  };

  const createBooking = async (input: CreateBookingInput): Promise<BookingRecord> => {
    if (!currentUser || !currentUser.emailVerified) {
      throw new Error('Please sign in with Google to complete your booking.');
    }

    const bookingId = `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const bookingRef = `HT-${Math.floor(100000 + Math.random() * 900000)}`;
    const payingTravellers = input.adults + input.children;
    const totalAmountGbp = Math.round(input.pkg.priceGbp * payingTravellers + input.infants * 195);

    let paidAmountGbp = 0;
    let paymentStatus: BookingRecord['paymentStatus'] = 'Unpaid';
    if (input.payMode === 'deposit') {
      paidAmountGbp = Math.min(totalAmountGbp, 250 * Math.max(1, input.adults));
      paymentStatus = paidAmountGbp >= totalAmountGbp ? 'Paid in Full' : 'Deposit Paid';
    } else if (input.payMode === 'full') {
      paidAmountGbp = totalAmountGbp;
      paymentStatus = 'Paid in Full';
    }

    const bookingAttr = resolveVisitorAttribution();

    const bookingDoc = {
      bookingRef,
      userId: currentUser.uid,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone.trim(),
      packageId: input.pkg.id,
      packageTitle: input.pkg.title,
      departureDate: input.departureDate,
      departureAirport: input.departureAirport,
      adults: input.adults,
      children: input.children,
      infants: input.infants,
      totalAmountGbp,
      paidAmountGbp,
      paymentStatus,
      bookingStatus: 'Inquiry Received' as BookingStatus,
      passportSubmitted: false,
      vaccineSubmitted: false,
      notes: input.notes?.trim() || '',
      adPlatform: bookingAttr.platform,
      ...(bookingAttr.utmCampaign ? { adCampaign: bookingAttr.utmCampaign.slice(0, 120) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', bookingId), bookingDoc);

    // Atomic slot update on package if package exists in Firestore
    const pkgRef = doc(db, 'packages', input.pkg.id);
    const pkgSnap = await getDoc(pkgRef);
    if (pkgSnap.exists() && (pkgSnap.data().availableSlots ?? 0) > 0) {
      const curr = pkgSnap.data() as TravelPackage;
      batch.update(pkgRef, {
        availableSlots: Math.max(0, curr.availableSlots - 1),
        bookedSlots: (curr.bookedSlots || 0) + 1,
        lastBookingId: bookingId,
        updatedAt: serverTimestamp(),
      });
    }

    // Record mock payment if deposit or full
    if (paidAmountGbp > 0) {
      const paymentId = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, 'payments', paymentId), {
        bookingId,
        userId: currentUser.uid,
        amountGbp: paidAmountGbp,
        method: input.paymentMethod,
        referenceCode: `TXN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        status: input.paymentMethod === 'UK Bank Transfer (FPS)' ? 'Pending Verification' : 'Completed',
        createdAt: serverTimestamp(),
      });
    }

    // Automated customer notifications: Booking Confirmation + Visa Document Reminder
    const notif1 = `notif-${Date.now()}-a`;
    const notif2 = `notif-${Date.now()}-b`;
    batch.set(doc(db, 'notifications', notif1), {
      userId: currentUser.uid,
      bookingId,
      title: `Booking Received: ${bookingRef}`,
      message: `Your reservation for ${input.pkg.title} departing ${input.departureDate} from ${input.departureAirport} is registered.`,
      type: 'booking_status',
      read: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notif2), {
      userId: currentUser.uid,
      bookingId,
      title: 'Action Needed: Visa Document Reminder',
      message: `Please mark your 6-month valid Passport and ACWY Vaccination Certificate as ready in your dashboard so we can begin Saudi Nusuk visa processing.`,
      type: 'visa_reminder',
      read: false,
      createdAt: serverTimestamp(),
    });

    // Instant Admin Notification
    const admNotifId = `admn-${Date.now()}-bk`;
    batch.set(doc(db, 'adminNotifications', admNotifId), {
      title: `New Booking ${bookingRef} · £${totalAmountGbp.toLocaleString()}`,
      message: `${input.customerName} booked ${input.pkg.title} (${paymentStatus}, £${paidAmountGbp} paid).`,
      category: 'booking',
      relatedId: bookingId,
      read: false,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      firePlatformConversionPixels('booking', totalAmountGbp);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `bookings/${bookingId}`);
    }

    const activeBrand = siteContent.contact.brandName || 'Hidayah Travels';
    const activeDomain = siteContent.contact.domainName || 'hidayahtravels.co.uk';
    const bookingSubject = `Your ${activeBrand} Booking Confirmation (${bookingRef}) — ${input.pkg.title}`;
    const bookingBody = [
      `Assalamu Alaikum ${input.customerName.trim()},`,
      '',
      `JazakAllahu Khayran for booking "${input.pkg.title}" with ${activeBrand}.`,
      '',
      'Summary of Your Inquiry:',
      `• Customer Name: ${input.customerName.trim()}`,
      `• Email Address: ${input.customerEmail.trim()}`,
      `• Contact Number: ${input.customerPhone.trim()}`,
      `• Selected Package: ${input.pkg.title} (${input.pkg.nights} Nights)`,
      `• Estimated Total: £${totalAmountGbp.toLocaleString()}`,
      `• Departure Date: ${input.departureDate}`,
      `• Departure Airport: ${input.departureAirport}`,
      `• Travellers: ${input.adults} Adult(s), ${input.children} Child(ren), ${input.infants} Infant(s)`,
      ...(input.notes?.trim() ? [`• Special Requests: ${input.notes.trim()}`] : []),
      `• Reference ID: ${bookingRef}`,
      '',
      'Our UK pilgrim advisory desk will confirm your flight & hotel allocation shortly.',
      `Need immediate assistance? Call ${siteContent.contact.phone} or reply to ${siteContent.contact.email}.`,
      '',
      'Warm regards,',
      `${activeBrand} UK Pilgrim Advisory Desk`,
      `${activeDomain} · ${siteContent.contact.officeAddress}`,
    ].join('\n');

    void dispatchCustomerEmail({
      to: input.customerEmail.trim(),
      recipientName: input.customerName.trim(),
      subject: bookingSubject,
      text: bookingBody,
      brandName: activeBrand,
      replyTo: siteContent.contact.email || 'info@hidayahtravels.co.uk',
      summary: {
        referenceId: bookingRef,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail.trim(),
        phone: input.customerPhone.trim(),
        departureDate: input.departureDate,
        departureAirport: input.departureAirport,
        adults: Number(input.adults),
        children: Number(input.children),
        infants: Number(input.infants),
        packageTitle: input.pkg.title,
        nights: input.pkg.nights,
        estimatedTotalGbp: totalAmountGbp,
        notes: input.notes?.trim() || undefined,
        agencyPhone: siteContent.contact.phone,
        agencyWhatsapp: formatWhatsAppDigits(siteContent.contact.whatsappNumber),
        agencyAddress: siteContent.contact.officeAddress,
        domainName: activeDomain,
      },
    });

    return { ...bookingDoc, id: bookingId };
  };

  const makeMockPayment = async (
    booking: BookingRecord,
    amountGbp: number,
    method: PaymentMethod
  ) => {
    if (!currentUser || !currentUser.emailVerified) return;
    const newPaid = Math.min(booking.totalAmountGbp, booking.paidAmountGbp + amountGbp);
    const newPaymentStatus: BookingRecord['paymentStatus'] =
      newPaid >= booking.totalAmountGbp ? 'Paid in Full' : 'Deposit Paid';

    const paymentId = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const notifId = `notif-${Date.now()}-pay`;
    const admNotifId = `admn-${Date.now()}-pay`;
    const refCode = `TXN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      paidAmountGbp: newPaid,
      paymentStatus: newPaymentStatus,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'payments', paymentId), {
      bookingId: booking.id,
      userId: currentUser.uid,
      amountGbp,
      method,
      referenceCode: refCode,
      status: method === 'UK Bank Transfer (FPS)' ? 'Pending Verification' : 'Completed',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      userId: currentUser.uid,
      bookingId: booking.id,
      title: `Payment Receipt · £${amountGbp.toLocaleString()}`,
      message: `${method} recorded (${refCode}) for booking ${booking.bookingRef}. Current balance paid: £${newPaid.toLocaleString()} of £${booking.totalAmountGbp.toLocaleString()}.`,
      type: 'payment_receipt',
      read: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminNotifications', admNotifId), {
      title: `Mock Payment £${amountGbp.toLocaleString()} · ${booking.bookingRef}`,
      message: `${booking.customerName} submitted £${amountGbp} via ${method}.`,
      category: 'payment',
      relatedId: booking.id,
      read: false,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
    }
  };

  const toggleDocumentSubmitted = async (
    booking: BookingRecord,
    field: 'passportSubmitted' | 'vaccineSubmitted'
  ) => {
    if (!currentUser || !currentUser.emailVerified) return;
    const nextVal = !booking[field];
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      [field]: nextVal,
      updatedAt: serverTimestamp(),
    });
    if (nextVal) {
      const notifId = `notif-${Date.now()}-doc`;
      batch.set(doc(db, 'notifications', notifId), {
        userId: currentUser.uid,
        bookingId: booking.id,
        title:
          field === 'passportSubmitted'
            ? 'Passport Details Logged'
            : 'ACWY Vaccination Logged',
        message: `Our UK visa desk has received your update for booking ${booking.bookingRef} and will verify it shortly.`,
        type: 'visa_reminder',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  const markNotificationRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  // --- Admin Operations ---
  const savePackage = async (pkg: TravelPackage) => {
    const id = sanitizeId(pkg.id || `pkg-${Date.now()}`);
    const cleanedPkg = Object.fromEntries(
      Object.entries({
        ...pkg,
        id,
        makkahNights: Number(pkg.makkahNights ?? Math.ceil(pkg.nights / 2)),
        madinahNights: Number(pkg.madinahNights ?? Math.floor(pkg.nights / 2)),
        updatedAt: serverTimestamp(),
      }).filter(([, value]) => value !== undefined)
    );
    try {
      await setDoc(doc(db, 'packages', id), cleanedPkg);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `packages/${id}`);
    }
  };

  const deletePackage = async (packageId: string) => {
    try {
      await deleteDoc(doc(db, 'packages', packageId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `packages/${packageId}`);
    }
  };

  const saveSiteSection = async <K extends keyof SiteCmsData>(
    sectionKey: K,
    payload: SiteCmsData[K]
  ) => {
    const id = sanitizeId(sectionKey);
    try {
      await setDoc(doc(db, 'siteContent', id), {
        sectionKey,
        payload: serializeSectionPayload(payload),
        updatedAt: serverTimestamp(),
      });
      setSiteContent((prev) => {
        const next = { ...prev, [sectionKey]: payload };
        writeLocalCache(CMS_CACHE_KEY, next);
        return next;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `siteContent/${id}`);
    }
  };

  const saveNavigationConfig = async (config: NavigationConfig) => {
    try {
      await setDoc(doc(db, 'navigation', 'main'), {
        ...config,
        updatedAt: serverTimestamp(),
      });
      setNavigation(config);
      writeLocalCache(NAV_CACHE_KEY, config);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'navigation/main');
    }
  };

  const updateQuoteStatus = async (
    quoteId: string,
    status: QuoteRecord['status'],
    adminNotes?: string
  ) => {
    try {
      await updateDoc(doc(db, 'quotes', quoteId), {
        status,
        ...(adminNotes !== undefined ? { adminNotes } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `quotes/${quoteId}`);
    }
  };

  const deleteQuote = async (quoteId: string) => {
    try {
      await deleteDoc(doc(db, 'quotes', quoteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `quotes/${quoteId}`);
    }
  };

  const deleteQuotesBatch = async (quoteIds: string[]) => {
    if (quoteIds.length === 0) return;
    try {
      // Firestore batches support up to 500 operations; chunk safely at 400
      for (let i = 0; i < quoteIds.length; i += 400) {
        const chunk = quoteIds.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.delete(doc(db, 'quotes', id));
        });
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'quotes/batch');
    }
  };

  const updateBookingStatusAndNotify = async (
    booking: BookingRecord,
    newStatus: BookingStatus,
    notificationTitle: string,
    notificationMessage: string,
    notificationType: AppNotification['type'] = 'booking_status'
  ) => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      bookingStatus: newStatus,
      updatedAt: serverTimestamp(),
    });
    const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'notifications', notifId), {
      userId: booking.userId,
      bookingId: booking.id,
      title: notificationTitle,
      message: notificationMessage,
      type: notificationType,
      read: false,
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  const sendAutomatedCustomerReminder = async (
    booking: BookingRecord,
    title: string,
    message: string,
    type: AppNotification['type']
  ) => {
    const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        userId: booking.userId,
        bookingId: booking.id,
        title,
        message,
        type,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  const markAdminNotifRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'adminNotifications', notifId), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adminNotifications/${notifId}`);
    }
  };

  const verifyAdminSecondaryLogin = async (
    username: string,
    password: string
  ): Promise<boolean> => {
    if (!adminSettings) return false;
    const hash = await hashSecret(password);
    return adminSettings.username === username.trim() && adminSettings.passwordHash === hash;
  };

  const updateAdminCredentials = async (
    newUsername: string,
    newPassword: string,
    newRouteSlug: string
  ) => {
    const cleanSlug = sanitizeId(newRouteSlug).toLowerCase() || 'admin';
    const passwordHash = newPassword.trim()
      ? await hashSecret(newPassword.trim())
      : adminSettings?.passwordHash || (await hashSecret('AqdasAdmin2026!'));

    const batch = writeBatch(db);
    batch.set(doc(db, 'adminSettings', 'security'), {
      username: newUsername.trim(),
      passwordHash,
      adminRouteSlug: cleanSlug,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'navigation', 'main'), {
      ...navigation,
      adminRouteSlug: cleanSlug,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'adminSettings/security');
    }
  };

  const updateGlobalBrandAndDomain = async (
    newBrandName: string,
    newDomainName: string,
    syncEmailAndSocials = true
  ) => {
    const oldBrand = siteContent.contact.brandName || 'Hidayah Travels';
    const oldDomain = siteContent.contact.domainName || 'hidayahtravels.co.uk';
    const cleanBrand = newBrandName.trim() || oldBrand;
    const cleanDomain =
      newDomainName.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || oldDomain;

    const updatedSiteContent = replaceBrandAndDomainDeep(
      siteContent,
      oldBrand,
      cleanBrand,
      oldDomain,
      cleanDomain
    );

    updatedSiteContent.contact = {
      ...updatedSiteContent.contact,
      brandName: cleanBrand,
      domainName: cleanDomain,
      ...(syncEmailAndSocials && oldDomain !== cleanDomain
        ? {
            email: updatedSiteContent.contact.email.includes('@')
              ? `${updatedSiteContent.contact.email.split('@')[0]}@${cleanDomain}`
              : `info@${cleanDomain}`,
          }
        : {}),
    };

    if (!syncEmailAndSocials) {
      updatedSiteContent.branding = siteContent.branding;
    }

    const updatedNav = replaceBrandAndDomainDeep(
      navigation,
      oldBrand,
      cleanBrand,
      oldDomain,
      cleanDomain
    );

    const batch = writeBatch(db);
    (Object.keys(updatedSiteContent) as Array<keyof SiteCmsData>).forEach((key) => {
      batch.set(doc(db, 'siteContent', sanitizeId(key)), {
        sectionKey: key,
        payload: serializeSectionPayload(updatedSiteContent[key]),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'navigation', 'main'), {
      ...updatedNav,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setSiteContent(updatedSiteContent);
      setNavigation(updatedNav);
      writeLocalCache(CMS_CACHE_KEY, updatedSiteContent);
      writeLocalCache(NAV_CACHE_KEY, updatedNav);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteContent/globalBrandUpdate');
    }
  };

  const updateContactDetails = async (nextContact: SiteCmsData['contact']) => {
    const prevContact = siteContent.contact;
    const cleanedContact: SiteCmsData['contact'] = {
      ...prevContact,
      ...nextContact,
      phone: nextContact.phone.trim(),
      whatsappNumber: formatWhatsAppDigits(nextContact.whatsappNumber),
      email: nextContact.email.trim(),
      officeAddress: nextContact.officeAddress.trim(),
      atolNumber: nextContact.atolNumber.trim(),
      aboutTagline: nextContact.aboutTagline.trim(),
      copyrightText: nextContact.copyrightText.trim(),
    };

    const updatedPages = replaceContactDetailsDeep(
      siteContent.pages,
      prevContact,
      cleanedContact
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'siteContent', 'contact'), {
      sectionKey: 'contact',
      payload: cleanedContact,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'siteContent', 'pages'), {
      sectionKey: 'pages',
      payload: updatedPages,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setSiteContent((prev) => {
        const next: SiteCmsData = {
          ...prev,
          contact: cleanedContact,
          pages: updatedPages,
        };
        writeLocalCache(CMS_CACHE_KEY, next);
        return next;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteContent/contact');
    }
  };

  const seedDefaultsNow = async () => {
    await seedDefaultsInternal();
  };

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        cmsReady,
        currentUser,
        isAdminUser,
        signInWithGoogle,
        signOutUser,
        packages,
        siteContent,
        navigation,
        adminRouteSlug: navigation.adminRouteSlug || 'admin',
        userBookings,
        userPayments,
        userNotifications,
        adminQuotes,
        adminBookings,
        adminNotifications,
        adminAdEvents,
        adminSettings,
        submitQuote,
        createBooking,
        makeMockPayment,
        toggleDocumentSubmitted,
        markNotificationRead,
        savePackage,
        deletePackage,
        saveSiteSection,
        saveNavigationConfig,
        updateQuoteStatus,
        deleteQuote,
        deleteQuotesBatch,
        updateBookingStatusAndNotify,
        sendAutomatedCustomerReminder,
        markAdminNotifRead,
        verifyAdminSecondaryLogin,
        updateAdminCredentials,
        updateGlobalBrandAndDomain,
        updateContactDetails,
        recordTestPhoneClick,
        seedDefaultsNow,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
