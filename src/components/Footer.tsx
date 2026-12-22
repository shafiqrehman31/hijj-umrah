import React from 'react';
import {
  ArrowRight,
  Building2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plane,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  buildWhatsAppUrl,
  formatWhatsAppDigits,
  trackPhoneCallConversion,
  trackWhatsAppClick,
} from '../utils/contactUtils';
import { SocialIcons } from './SocialIcons';

interface FooterProps {
  onAction: (actionType: string, target: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onAction }) => {
  const { siteContent } = useFirebase();
  const { contact, branding } = siteContent;

  const activeAtol =
    contact.atolNumber && !contact.atolNumber.includes('11842')
      ? contact.atolNumber.trim()
      : '';
  const footerAtolNumber = activeAtol
    ? activeAtol.replace(/^ATOL\s*(Number\s*)?/i, '').trim()
    : '12834';
  const cleanPhone = contact.phone.replace(/\s+/g, '');
  const waUrl = buildWhatsAppUrl(
    contact.whatsappNumber,
    `Assalamu Alaikum ${contact.brandName}, I would like to inquire about your Umrah & Hajj packages.`
  );

  return (
    <footer
      id="footer-contact"
      className="bg-[#071913] text-stone-200 border-t border-[#C59B27]/25"
    >
      {/* Pre-Footer Consultation CTA Banner */}
      <div className="bg-gradient-to-r from-[#0B3B2E] via-[#0E4838] to-[#0B3B2E] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C158]">
              Dedicated UK Pilgrimage Specialists
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-white">
              Planning Your Sacred Umrah or Hajj Journey?
            </h2>
            <p className="text-xs sm:text-sm text-stone-200">
              Speak directly with our UK advisory team for live Haram-view room rates, direct flights, and visa processing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onAction('scroll', 'quote-form')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C59B27] hover:bg-[#d8ad37] text-[#071913] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <span>Request Free Quote</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={`tel:${cleanPhone}`}
              onClick={() => trackPhoneCallConversion('Footer CTA Bar')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-semibold font-mono-num transition-colors"
            >
              <Phone className="w-4 h-4 text-[#E5C158]" />
              <span>{contact.phone}</span>
            </a>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackWhatsAppClick('Footer CTA Bar')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803d]/35 hover:bg-[#15803d]/55 border border-[#4ade80]/35 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-[#4ade80]" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main 4-Column Structured Footer */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-12 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 pb-10 border-b border-white/10">
          {/* Column 1: Brand, About, Registration & Socials */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={contact.brandName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-auto object-contain"
                />
              )}
              <div>
                <span className="font-display text-2xl font-bold text-white block leading-none">
                  {contact.brandName}
                </span>
                <span className="text-[11px] uppercase tracking-[0.14em] text-[#E5C158]">
                  UK Hajj &amp; Umrah Travel Agency
                </span>
              </div>
            </div>

            <p className="text-sm text-stone-300 leading-relaxed">
              {contact.aboutTagline}
            </p>

            {/* White Credential Card matching reference screenshot */}
            <div className="bg-white text-slate-900 rounded-2xl p-4 shadow-md space-y-3 max-w-sm border border-stone-200/80">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 text-[#B78916] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold text-slate-900 tracking-tight">
                  Project of Aqdas Travel Ltd
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 text-[#B78916] flex items-center justify-center shrink-0">
                  <Plane className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold text-slate-900 font-mono-num tracking-tight">
                  ATOL Number {footerAtolNumber}
                </span>
              </div>
            </div>

            {/* 5-Star Rating Pill matching screenshot */}
            <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/15 text-xs">
              <div className="flex items-center gap-0.5 text-[#E5C158]">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                ))}
              </div>
              <span className="font-bold text-white font-mono-num">4.9/5</span>
              <span className="text-stone-400">— 1,250+ Reviews</span>
            </div>

            <div className="pt-1">
              <p className="text-xs font-medium text-stone-400 mb-2.5">
                Connect With {contact.brandName}
              </p>
              <SocialIcons links={branding.socialLinks} variant="dark" />
            </div>
          </div>

          {/* Column 2: Our Packages */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#E5C158] uppercase">
              Our Packages
            </h3>
            <ul className="space-y-2.5 text-sm text-stone-300">
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', 'umrah-packages')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  All Umrah Packages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', '3-star-umrah')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  3 Star Umrah Packages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', '4-star-umrah')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  4 Star Umrah Packages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', '5-star-umrah')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  5 Star Umrah Packages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', 'ramadan-umrah')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  Ramadan Umrah
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', 'easter-umrah')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  Easter Umrah
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onAction('page', 'hajj-packages')}
                  className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
                >
                  Hajj Packages
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Quick Links & Pilgrimage Guides */}
          <div className="lg:col-span-3 space-y-3.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#E5C158] uppercase">
              Quick Links &amp; Guides
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-sm text-stone-300">
              <button
                type="button"
                onClick={() => onAction('page', 'about-us')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                About Us
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'umrah-guide')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                Complete Umrah Guide
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'hajj-guide')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                Hajj Rituals Guide
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'first-time-umrah-guide')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                First Time Umrah Guide
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'transportation-services')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                VIP Ground Transport
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'visa-documentation')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                Umrah Visa Requirements
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'beat-my-price')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                Beat My Price Guarantee
              </button>
              <button
                type="button"
                onClick={() => onAction('page', 'contact-us')}
                className="hover:text-[#E5C158] transition-colors cursor-pointer text-left"
              >
                Contact Us
              </button>
            </div>
          </div>

          {/* Column 4: Get In Touch & Opening Hours */}
          <div className="lg:col-span-3 space-y-3.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#E5C158] uppercase">
              Get In Touch
            </h3>
            <ul className="space-y-3 text-xs sm:text-sm text-stone-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#C59B27] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{contact.officeAddress}</span>
              </li>
              <li>
                <a
                  href={`tel:${cleanPhone}`}
                  onClick={() => trackPhoneCallConversion('Footer Contact List')}
                  className="flex items-center gap-2.5 hover:text-white font-mono-num"
                >
                  <Phone className="w-4 h-4 text-[#C59B27] shrink-0" />
                  <span>{contact.phone}</span>
                </a>
              </li>
              <li>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsAppClick('Footer Contact List')}
                  className="flex items-center gap-2.5 hover:text-[#4ade80] font-mono-num"
                >
                  <MessageCircle className="w-4 h-4 text-[#4ade80] shrink-0" />
                  <span>+{formatWhatsAppDigits(contact.whatsappNumber)} (WhatsApp)</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${contact.email}`}
                  className="flex items-center gap-2.5 hover:text-white break-all"
                >
                  <Mail className="w-4 h-4 text-[#C59B27] shrink-0" />
                  <span>{contact.email}</span>
                </a>
              </li>
              <li className="flex items-start gap-2.5 pt-1 text-xs text-stone-400">
                <Clock className="w-4 h-4 text-[#C59B27] shrink-0 mt-0.5" />
                <div>
                  <p className="text-stone-200 font-medium">Opening Hours</p>
                  <p>Mon – Sun: 9:00 AM – 9:00 PM (UK)</p>
                  <p>24/7 On-Ground Makkah &amp; Madinah Support</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* Prominent Official Accreditations & Trusted Seals Bar */}
        <div className="py-7 border-b border-white/10">
          <div className="rounded-2xl bg-gradient-to-r from-[#0B281E] via-[#0E3225] to-[#0B281E] border border-[#C59B27]/30 px-5 py-6 md:px-8 md:py-7 shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-1 lg:max-w-xs shrink-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] text-[#E5C158] uppercase">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Officially Accredited &amp; Verified</span>
                </div>
                <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                  Authorised UK pilgrimage specialists with direct Ministry visa
                  processing, IATA airline ticketing, and protected bookings.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 flex-1 items-center">
                {/* 1. Ministry of Hajj - Kingdom of Saudi Arabia */}
                <div className="flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#C59B27]/45 transition-colors">
                  <svg
                    viewBox="0 0 64 64"
                    className="w-12 h-12 shrink-0 text-stone-100"
                    role="img"
                    aria-label="Ministry of Hajj Kingdom of Saudi Arabia"
                  >
                    {/* Date Palm Crown */}
                    <path
                      d="M32 10v24"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M32 13c-5-6-13-6-18-2 5 0 11 2 18 6M32 13c5-6 13-6 18-2-5 0-11 2-18 6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M32 17c-6-4-14-3-18 2 6-1 12 0 18 4M32 17c6-4 14-3 18 2-6-1-12 0-18 4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M32 11c-2-5-5-7-8-8 3 2 6 5 8 10M32 11c2-5 5-7 8-8-3 2-6 5-8 10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    {/* Crossed Swords */}
                    <path
                      d="M12 40c10 10 26 12 40 2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M52 40c-10 10-26 12-40 2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M21 51l4-4M43 51l-4-4"
                      stroke="#E5C158"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="leading-tight">
                    <p className="text-[12px] sm:text-[13px] font-bold tracking-wide text-white uppercase">
                      Ministry of Hajj
                    </p>
                    <p className="text-[9.5px] font-semibold tracking-wider text-[#E5C158] uppercase mt-0.5">
                      Kingdom of Saudi Arabia
                    </p>
                    <p className="text-[8.5px] tracking-wider text-stone-300 uppercase mt-0.5">
                      Authorized Hajj &amp; Umrah Agent
                    </p>
                  </div>
                </div>

                {/* 2. IATA Accredited Winged Globe */}
                <div className="flex flex-col items-center justify-center px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#C59B27]/45 transition-colors">
                  <svg
                    viewBox="0 0 130 62"
                    className="h-12 w-auto text-white"
                    role="img"
                    aria-label="IATA Accredited Agency"
                  >
                    {/* Left & Right Wings */}
                    <path
                      d="M12 18h36v3.5H16zM17 24h31v3.5H21zM23 30h25v3.5H27z"
                      fill="currentColor"
                    />
                    <path
                      d="M118 18H82v3.5h32zM113 24H82v3.5h27zM107 30H82v3.5h21z"
                      fill="currentColor"
                    />
                    {/* Centre Globe */}
                    <circle
                      cx="65"
                      cy="24"
                      r="13"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <ellipse
                      cx="65"
                      cy="24"
                      rx="6.2"
                      ry="13"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="65"
                      y1="11"
                      x2="65"
                      y2="37"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="52"
                      y1="24"
                      x2="78"
                      y2="24"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M54 17.5h22M54 30.5h22"
                      stroke="currentColor"
                      strokeWidth="1.3"
                    />
                    {/* IATA Bold Italic Wordmark */}
                    <text
                      x="65"
                      y="57"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="21"
                      fontWeight="900"
                      fontStyle="italic"
                      letterSpacing="2"
                      fontFamily="Plus Jakarta Sans, Arial, sans-serif"
                    >
                      IATA
                    </text>
                  </svg>
                  <span className="text-[9px] font-medium tracking-[0.14em] text-stone-300 uppercase mt-0.5">
                    Accredited Ticketing Partner
                  </span>
                </div>

                {/* 3. ATOL / UK Financial Protection Circular Seal */}
                <button
                  type="button"
                  onClick={() => onAction('page', 'atol-protection')}
                  className="flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#C59B27]/45 transition-colors cursor-pointer text-left"
                >
                  <svg
                    viewBox="0 0 80 80"
                    className="w-14 h-14 shrink-0"
                    role="img"
                    aria-label="ATOL Protected Seal"
                  >
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="#071913"
                      stroke="#E5C158"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="31"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="1"
                      opacity="0.45"
                    />
                    {/* Top Arc Label */}
                    <text
                      x="40"
                      y="17"
                      textAnchor="middle"
                      fill="#E5C158"
                      fontSize="7.5"
                      fontWeight="800"
                      letterSpacing="0.8"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {footerAtolNumber}
                    </text>
                    {/* Tilted Center Crescent Box */}
                    <g transform="rotate(-7 40 40)">
                      <rect
                        x="25"
                        y="23"
                        width="30"
                        height="30"
                        rx="3"
                        fill="#FFFFFF"
                      />
                      <circle cx="42" cy="36" r="10.5" fill="#0B3B2E" />
                      <circle cx="46" cy="35" r="8.5" fill="#FFFFFF" />
                      <text
                        x="40"
                        y="50.5"
                        textAnchor="middle"
                        fill="#071913"
                        fontSize="6.5"
                        fontWeight="900"
                        letterSpacing="0.7"
                      >
                        ATOL
                      </text>
                    </g>
                    {/* Bottom Seal Text */}
                    <text
                      x="40"
                      y="68"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="7.2"
                      fontWeight="800"
                      letterSpacing="1.1"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      PROTECTED
                    </text>
                  </svg>
                  <div className="leading-tight">
                    <p className="text-[12px] sm:text-[13px] font-bold tracking-wide text-white uppercase">
                      ATOL {footerAtolNumber} Protected
                    </p>
                    <p className="text-[10px] font-medium text-[#E5C158] mt-0.5">
                      Project of Aqdas Travel Ltd
                    </p>
                    <p className="text-[9.5px] text-stone-300 mt-0.5 underline underline-offset-2">
                      View Protection Details
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Legal Links Strip (No Admin Link, No ATOL 11842) */}
        <div className="pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <p>{contact.copyrightText}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => onAction('page', 'privacy-policy')}
              className="hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onAction('page', 'terms-conditions')}
              className="hover:text-white cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => onAction('page', 'atol-protection')}
              className="hover:text-white cursor-pointer"
            >
              Financial Protection
            </button>
            <button
              type="button"
              onClick={() => onAction('page', 'cookie-policy')}
              className="hover:text-white cursor-pointer"
            >
              Cookie Policy
            </button>
            <button
              type="button"
              onClick={() => onAction('page', 'refund-cancellation-policy')}
              className="hover:text-white cursor-pointer"
            >
              Refund Policy
            </button>
            <button
              type="button"
              onClick={() => onAction('page', 'complaints-procedure')}
              className="hover:text-white cursor-pointer"
            >
              Complaints Procedure
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
