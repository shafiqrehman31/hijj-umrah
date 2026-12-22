import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MailCheck,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { QuoteSubmissionResult, useFirebase } from '../context/FirebaseContext';
import {
  buildWhatsAppUrl,
  formatWhatsAppDigits,
  trackPhoneCallConversion,
  trackWhatsAppClick,
} from '../utils/contactUtils';

export interface ThankYouPageData {
  result: QuoteSubmissionResult;
  recipientEmail: string;
}

interface ThankYouPageProps {
  data: ThankYouPageData | null;
  onBackHome: () => void;
  onExplorePackages: () => void;
}

export const ThankYouPage: React.FC<ThankYouPageProps> = ({
  data,
  onBackHome,
  onExplorePackages,
}) => {
  const { siteContent } = useFirebase();
  const { contact } = siteContent;
  const [copied, setCopied] = useState(false);

  // Inject Google Ads Submit Lead Form conversion snippet into <head> right after Google tag ONLY on Thank You Page
  useEffect(() => {
    const scriptId = 'google-ads-lead-conversion';
    if (document.getElementById(scriptId)) return;

    const commentNode = document.createComment(
      ' Event snippet for Submit Lead Form conversion page '
    );
    const scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.text = `\n  gtag('event', 'conversion', {'send_to': 'AW-18607195092/J1zuCOGRssQdENSHzahF'});\n`;

    const phoneConfigScript = document.getElementById('google-ads-phone-conversion');
    if (phoneConfigScript && phoneConfigScript.parentNode === document.head) {
      phoneConfigScript.after(commentNode, scriptEl);
    } else {
      document.head.appendChild(commentNode);
      document.head.appendChild(scriptEl);
    }

    return () => {
      commentNode.remove();
      scriptEl.remove();
    };
  }, []);

  const cleanPhone = contact.phone.replace(/\s+/g, '');
  const refCode = data?.result.quoteId
    ? data.result.quoteId.toUpperCase().slice(0, 12)
    : 'HT-UK-QUOTE';

  const waMessage = data
    ? `Assalamu Alaikum ${contact.brandName}, I just submitted a quote request (Ref: ${refCode}) for ${data.result.departureAirport} departing ${data.result.departureDate}. My name is ${data.result.fullName}.`
    : `Assalamu Alaikum ${contact.brandName}, I just submitted an Umrah & Hajj inquiry.`;

  const waUrl = buildWhatsAppUrl(contact.whatsappNumber, waMessage);

  const handleCopySummary = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(
        `Reference: ${refCode}\n${data.result.emailSubject}\n\n${data.result.emailBody}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  if (!data) {
    return (
      <section className="bg-[#FAFAF8] py-16 md:py-24 px-4">
        <div className="max-w-2xl mx-auto bg-white border border-stone-200 rounded-2xl p-8 md:p-10 text-center space-y-5 shadow-xs">
          <div className="w-16 h-16 rounded-full bg-[#0B3B2E]/10 text-[#0B3B2E] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-slate-900">
            Thank You for Contacting {contact.brandName}
          </h1>
          <p className="text-sm md:text-base text-slate-600 leading-relaxed">
            Our UK pilgrimage specialists are ready to prepare a tailored Umrah or Hajj
            quote with direct flights, Haram-view hotels, and full visa assistance.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onBackHome}
              className="px-5 py-2.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082A21] text-white text-sm font-semibold cursor-pointer"
            >
              Return to Homepage
            </button>
            <button
              type="button"
              onClick={onExplorePackages}
              className="px-5 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 text-sm font-semibold cursor-pointer"
            >
              Browse Umrah Packages
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { result, recipientEmail } = data;
  const totalTravellers = result.adults + result.children + result.infants;

  return (
    <article className="bg-[#FAFAF8] min-h-[75vh]">
      {/* Deep Emerald Hero Confirmation Banner */}
      <section className="bg-[#0B3B2E] text-white border-b border-[#C59B27]/30">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-10 md:py-14">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-stone-100 mb-6 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Homepage</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#C59B27]/20 border border-[#C59B27]/45 text-[#E5C158] text-xs font-semibold tracking-wide">
                <CheckCircle2 className="w-4 h-4" />
                <span>REQUEST CONFIRMED · THANK YOU</span>
              </div>
              <h1
                className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                JazakAllahu Khayran, {result.fullName || 'Valued Guest'}!
              </h1>
              <p className="text-sm sm:text-base text-stone-200 leading-relaxed">
                Your pilgrimage inquiry has been received by{' '}
                <strong className="text-white">{contact.brandName}</strong>. A
                dedicated UK travel advisor is already preparing your tailored options.
              </p>
            </div>

            <div className="bg-[#082A21] border border-white/15 rounded-xl px-5 py-4 shrink-0 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-stone-300">
                Inquiry Reference
              </p>
              <p className="font-mono-num text-xl font-bold text-[#E5C158]">
                {refCode}
              </p>
              <p className="text-xs text-stone-300">
                {result.packageTitle
                  ? result.packageTitle
                  : 'Bespoke Best-Price Quote'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-10 md:py-12">
        {/* Instant Email Notification Status Banner */}
        <div className="bg-white border border-[#0B3B2E]/20 rounded-xl p-5 md:p-6 mb-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B3B2E] text-[#E5C158] flex items-center justify-center shrink-0">
              <MailCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-semibold text-slate-900">
                {result.emailDelivered
                  ? 'Instant Email Notification Sent'
                  : 'Instant Email Confirmation Prepared'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {result.emailDelivered ? (
                  <>
                    A confirmation email from{' '}
                    <strong className="text-slate-900">
                      {result.senderEmail || 'info@hidayahtravels.co.uk'}
                    </strong>{' '}
                    has been sent instantly to{' '}
                    <strong className="text-slate-900">{recipientEmail}</strong>.
                  </>
                ) : (
                  <>
                    Confirmation details from{' '}
                    <strong className="text-slate-900">
                      {result.senderEmail || 'info@hidayahtravels.co.uk'}
                    </strong>{' '}
                    prepared for{' '}
                    <strong className="text-slate-900">{recipientEmail}</strong>{' '}
                    and logged directly to our UK desk for immediate follow-up.
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-[#FAFAF8] hover:bg-stone-100 text-xs font-semibold text-slate-800 shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#0B3B2E]" />
                <span>Copied Confirmation</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-600" />
                <span>Copy Email Summary</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Itinerary Summary + What Happens Next + Email Copy */}
          <div className="lg:col-span-8 space-y-6">
            {/* Journey Details Card */}
            <div className="bg-white border border-stone-200 rounded-xl p-6">
              <h3 className="font-display text-2xl font-semibold text-slate-900 mb-4">
                Your Submitted Journey Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-3.5 flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Departure Date</p>
                    <p className="font-semibold text-slate-900 font-mono-num">
                      {result.departureDate}
                    </p>
                  </div>
                </div>
                <div className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-3.5 flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">UK Departure Airport</p>
                    <p className="font-semibold text-slate-900">
                      {result.departureAirport}
                    </p>
                  </div>
                </div>
                <div className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-3.5 flex items-start gap-3">
                  <Users className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Travellers ({totalTravellers})</p>
                    <p className="font-semibold text-slate-900">
                      {result.adults} {result.adults === 1 ? 'Adult' : 'Adults'}
                      {result.children > 0 ? `, ${result.children} Child(ren)` : ''}
                      {result.infants > 0 ? `, ${result.infants} Infant(s)` : ''}
                    </p>
                  </div>
                </div>
                <div className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-3.5 flex items-start gap-3">
                  <PackageCheck className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Customer &amp; Contact Details</p>
                    <p className="font-semibold text-slate-900">
                      {result.fullName}
                    </p>
                    <p className="text-xs font-medium text-slate-700 break-all">
                      {recipientEmail}
                    </p>
                    <p className="text-xs text-slate-600 font-mono-num">{result.phone}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Clear Next Steps */}
            <div className="bg-white border border-stone-200 rounded-xl p-6">
              <h3 className="font-display text-2xl font-semibold text-slate-900 mb-4">
                What Happens Next
              </h3>
              <ol className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <li className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-4 space-y-1.5">
                  <span className="inline-flex w-6 h-6 rounded-full bg-[#0B3B2E] text-[#E5C158] text-xs font-bold items-center justify-center">
                    1
                  </span>
                  <p className="text-sm font-semibold text-slate-900">
                    Check Your Inbox
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Your instant acknowledgement with reference {refCode} has been
                    issued to {recipientEmail}.
                  </p>
                </li>
                <li className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-4 space-y-1.5">
                  <span className="inline-flex w-6 h-6 rounded-full bg-[#0B3B2E] text-[#E5C158] text-xs font-bold items-center justify-center">
                    2
                  </span>
                  <p className="text-sm font-semibold text-slate-900">
                    Flight &amp; Hotel Matching
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Our UK desk checks live airline seats from {result.departureAirport} and Haram-distance rooms.
                  </p>
                </li>
                <li className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-4 space-y-1.5">
                  <span className="inline-flex w-6 h-6 rounded-full bg-[#0B3B2E] text-[#E5C158] text-xs font-bold items-center justify-center">
                    3
                  </span>
                  <p className="text-sm font-semibold text-slate-900">
                    Best-Price Itinerary Call
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Receive tailored package options by email and WhatsApp — zero
                    obligation until you confirm.
                  </p>
                </li>
              </ol>
            </div>

            {/* Email Copy Preview */}
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Mail className="w-4 h-4 text-[#0B3B2E]" />
                  <span>Customer Notification Summary</span>
                </div>
                <span className="text-[11px] font-mono-num text-slate-500">
                  Ref: {refCode}
                </span>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <p>
                  <strong>From:</strong> {contact.brandName} &lt;
                  {result.senderEmail || 'info@hidayahtravels.co.uk'}&gt;
                </p>
                <p>
                  <strong>To:</strong> {recipientEmail}
                </p>
                <p>
                  <strong>Subject:</strong> {result.emailSubject}
                </p>
              </div>
              <pre className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-4 whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 leading-relaxed">
                {result.emailBody}
              </pre>
            </div>
          </div>

          {/* Right Sidebar: Direct Speak With Desk + Navigation */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-[#0B3B2E] text-white rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E5C158] uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>Priority UK Pilgrim Desk</span>
              </div>
              <h3 className="font-display text-2xl font-semibold">
                Want Instant Answers?
              </h3>
              <p className="text-xs text-stone-200 leading-relaxed">
                Quote your reference{' '}
                <strong className="text-white font-mono-num">{refCode}</strong> on
                phone or WhatsApp for immediate flight &amp; hotel rates.
              </p>

              <div className="space-y-2.5 pt-2 border-t border-white/15 text-sm">
                <a
                  href={`tel:${cleanPhone}`}
                  onClick={() => trackPhoneCallConversion('Thank You Page Link')}
                  className="flex items-center gap-2.5 hover:text-[#E5C158] font-mono-num"
                >
                  <Phone className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <span>{contact.phone}</span>
                </a>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsAppClick('Thank You Page Link')}
                  className="flex items-center gap-2.5 hover:text-[#4ade80] font-mono-num"
                >
                  <MessageCircle className="w-4 h-4 text-[#4ade80] shrink-0" />
                  <span>+{formatWhatsAppDigits(contact.whatsappNumber)}</span>
                </a>
                <a
                  href={`mailto:${contact.email}`}
                  className="flex items-center gap-2.5 hover:text-white break-all"
                >
                  <Mail className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <span>{contact.email}</span>
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <a
                  href={`tel:${cleanPhone}`}
                  onClick={() => trackPhoneCallConversion('Thank You Call Button')}
                  className="py-2.5 px-3 rounded-lg bg-[#C59B27] hover:bg-[#d8ad37] text-[#081A14] text-xs font-bold text-center"
                >
                  Call UK Desk
                </a>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWhatsAppClick('Thank You WhatsApp Button')}
                  className="py-2.5 px-3 rounded-lg bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold text-center"
                >
                  WhatsApp Us
                </a>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Continue Exploring
              </p>
              <button
                type="button"
                onClick={onExplorePackages}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B3B2E] hover:bg-[#082A21] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                View All Umrah Packages
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="w-full py-2.5 px-4 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 text-xs font-semibold cursor-pointer transition-colors"
              >
                Return to Homepage
              </button>
            </div>
          </aside>
        </div>
      </section>
    </article>
  );
};
