import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Megaphone,
  MousePointerClick,
  Save,
  TrendingUp,
} from 'lucide-react';
import {
  AdEventRecord,
  AdPlatform,
  AdTrackingConfig,
  BookingRecord,
  QuoteRecord,
} from '../types';
import { AD_PLATFORM_LABELS } from '../utils/adAttribution';

interface AdminAdTrackingProps {
  adEvents: AdEventRecord[];
  quotes: QuoteRecord[];
  bookings: BookingRecord[];
  domainName: string;
  adTrackingConfig: AdTrackingConfig;
  onSaveConfig: (config: AdTrackingConfig) => Promise<void>;
  onToast: (msg: string) => void;
}

type TimeRangeKey = 'today' | '7d' | '30d' | 'all';

interface PlatformStats {
  platform: AdPlatform;
  label: string;
  visitors: number;
  quoteLeads: number;
  bookings: number;
  phoneClicks: number;
  whatsappClicks: number;
  totalInteractions: number;
  conversionRatePct: number;
  estimatedValueGbp: number;
  monthlyBudgetGbp: number;
  costPerLeadGbp: number | null;
}

type PaidAdPlatform = Exclude<AdPlatform, 'direct'>;

const PAID_PLATFORMS: PaidAdPlatform[] = [
  'google_ads',
  'whatsapp_ads',
  'facebook_ads',
  'tiktok_ads',
];

const ALL_PLATFORMS: AdPlatform[] = [...PAID_PLATFORMS, 'direct'];

const PLATFORM_ACCENT: Record<
  AdPlatform,
  { bar: string; text: string; shortTag: string; description: string }
> = {
  google_ads: {
    bar: 'bg-[#0B3B2E]',
    text: 'text-[#0B3B2E]',
    shortTag: 'GTM-TVBB2B9C · AW-18607195092',
    description: 'Search, Performance Max & Phone Call Conversions',
  },
  whatsapp_ads: {
    bar: 'bg-[#15803D]',
    text: 'text-[#15803D]',
    shortTag: 'Click-to-WhatsApp · 0203 642 3999',
    description: 'WhatsApp Ad Campaigns & Direct Chat Inquiries',
  },
  facebook_ads: {
    bar: 'bg-[#1D4ED8]',
    text: 'text-[#1D4ED8]',
    shortTag: 'Meta Pixel (Facebook & Instagram)',
    description: 'Facebook & Instagram Feed, Reels & Lead Campaigns',
  },
  tiktok_ads: {
    bar: 'bg-[#111827]',
    text: 'text-[#111827]',
    shortTag: 'TikTok Pixel (ttclid & Events)',
    description: 'TikTok Video Ads & In-Feed Pilgrimage Campaigns',
  },
  direct: {
    bar: 'bg-[#9A7414]',
    text: 'text-[#9A7414]',
    shortTag: 'Direct URL & Organic Search',
    description: 'Visitors without Paid Ad Parameters',
  },
};

function parseTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export const AdminAdTracking: React.FC<AdminAdTrackingProps> = ({
  adEvents,
  quotes,
  bookings,
  domainName,
  adTrackingConfig,
  onSaveConfig,
  onToast,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('30d');
  const [draft, setDraft] = useState<AdTrackingConfig>(adTrackingConfig);
  const [saving, setSaving] = useState(false);
  const [campaignTag, setCampaignTag] = useState('umrah_uk_2027');
  const [copiedPlatform, setCopiedPlatform] = useState<AdPlatform | null>(null);

  useEffect(() => {
    setDraft(adTrackingConfig);
  }, [adTrackingConfig]);

  const rangeCutoffMs = useMemo(() => {
    const now = Date.now();
    if (timeRange === 'today') {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return start.getTime();
    }
    if (timeRange === '7d') return now - 7 * 86400000;
    if (timeRange === '30d') return now - 30 * 86400000;
    return 0;
  }, [timeRange]);

  const filteredEvents = useMemo(
    () =>
      adEvents.filter((evt) => {
        if (rangeCutoffMs === 0) return true;
        const ts = parseTimestampMs(evt.createdAt);
        return ts === 0 || ts >= rangeCutoffMs;
      }),
    [adEvents, rangeCutoffMs]
  );

  const filteredQuotes = useMemo(
    () =>
      quotes.filter((q) => {
        if (rangeCutoffMs === 0) return true;
        const ts = parseTimestampMs(q.createdAt);
        return ts === 0 || ts >= rangeCutoffMs;
      }),
    [quotes, rangeCutoffMs]
  );

  const filteredBookings = useMemo(
    () =>
      bookings.filter((b) => {
        if (rangeCutoffMs === 0) return true;
        const ts = parseTimestampMs(b.createdAt);
        return ts === 0 || ts >= rangeCutoffMs;
      }),
    [bookings, rangeCutoffMs]
  );

  const platformStats = useMemo<PlatformStats[]>(() => {
    return ALL_PLATFORMS.map((platform) => {
      const evts = filteredEvents.filter((e) => e.platform === platform);
      const uniqueVisitSessions = new Set(
        evts.filter((e) => e.eventType === 'visit').map((e) => e.sessionId)
      );
      // Fallback: count unique sessions across all event types on that platform if visit wasn't logged
      const allSessions = new Set(evts.map((e) => e.sessionId));
      const eventLeads = evts.filter((e) => e.eventType === 'quote_lead').length;
      const attributedQuotesCount = filteredQuotes.filter(
        (q) => q.adPlatform === platform
      ).length;
      const quoteLeads = Math.max(eventLeads, attributedQuotesCount);

      const eventBookings = evts.filter((e) => e.eventType === 'booking').length;
      const attributedBookings = filteredBookings.filter(
        (b) => b.adPlatform === platform
      );
      const bookingCount = Math.max(eventBookings, attributedBookings.length);

      const phoneClicks = evts.filter((e) => e.eventType === 'phone_click').length;
      const whatsappClicks = evts.filter((e) => e.eventType === 'whatsapp_click').length;

      const visitors = Math.max(
        uniqueVisitSessions.size,
        allSessions.size,
        quoteLeads + bookingCount
      );
      const totalConversions = quoteLeads + bookingCount;
      const totalInteractions = totalConversions + phoneClicks + whatsappClicks;
      const conversionRatePct =
        visitors > 0 ? Math.min(100, (totalConversions / visitors) * 100) : 0;

      const eventsValue = evts.reduce((sum, e) => sum + (e.estimatedValueGbp || 0), 0);
      const bookingsValue = attributedBookings.reduce(
        (sum, b) => sum + (b.totalAmountGbp || 0),
        0
      );
      const estimatedValueGbp = Math.max(eventsValue, bookingsValue);

      const monthlyBudgetGbp =
        platform === 'direct' ? 0 : draft.monthlyBudgets[platform] || 0;
      const costPerLeadGbp =
        monthlyBudgetGbp > 0 && totalConversions > 0
          ? monthlyBudgetGbp / totalConversions
          : null;

      return {
        platform,
        label: AD_PLATFORM_LABELS[platform],
        visitors,
        quoteLeads,
        bookings: bookingCount,
        phoneClicks,
        whatsappClicks,
        totalInteractions,
        conversionRatePct,
        estimatedValueGbp,
        monthlyBudgetGbp,
        costPerLeadGbp,
      };
    });
  }, [filteredEvents, filteredQuotes, filteredBookings, draft.monthlyBudgets]);

  const paidStats = useMemo(
    () => platformStats.filter((s) => s.platform !== 'direct'),
    [platformStats]
  );

  const totals = useMemo(() => {
    return platformStats.reduce(
      (acc, row) => ({
        visitors: acc.visitors + row.visitors,
        leads: acc.leads + row.quoteLeads,
        bookings: acc.bookings + row.bookings,
        phoneClicks: acc.phoneClicks + row.phoneClicks,
        whatsappClicks: acc.whatsappClicks + row.whatsappClicks,
      }),
      { visitors: 0, leads: 0, bookings: 0, phoneClicks: 0, whatsappClicks: 0 }
    );
  }, [platformStats]);

  const topTrafficPaid = useMemo(() => {
    const sorted = [...paidStats].sort((a, b) => b.visitors - a.visitors);
    return sorted[0]?.visitors > 0 ? sorted[0] : null;
  }, [paidStats]);

  const topConvertingPaid = useMemo(() => {
    const withLeads = paidStats.filter((p) => p.quoteLeads + p.bookings > 0);
    if (withLeads.length === 0) return null;
    return [...withLeads].sort((a, b) => {
      if (b.quoteLeads + b.bookings !== a.quoteLeads + a.bookings) {
        return b.quoteLeads + b.bookings - (a.quoteLeads + a.bookings);
      }
      return b.conversionRatePct - a.conversionRatePct;
    })[0];
  }, [paidStats]);

  const campaignRows = useMemo(() => {
    const map = new Map<
      string,
      {
        platform: AdPlatform;
        campaign: string;
        sessions: Set<string>;
        leads: number;
        bookings: number;
        phoneClicks: number;
        whatsappClicks: number;
        valueGbp: number;
      }
    >();

    for (const evt of filteredEvents) {
      const campaign = evt.utmCampaign?.trim() || '(Untagged / Auto-Detected)';
      const key = `${evt.platform}::${campaign}`;
      if (!map.has(key)) {
        map.set(key, {
          platform: evt.platform,
          campaign,
          sessions: new Set(),
          leads: 0,
          bookings: 0,
          phoneClicks: 0,
          whatsappClicks: 0,
          valueGbp: 0,
        });
      }
      const entry = map.get(key)!;
      entry.sessions.add(evt.sessionId);
      if (evt.eventType === 'quote_lead') entry.leads += 1;
      if (evt.eventType === 'booking') entry.bookings += 1;
      if (evt.eventType === 'phone_click') entry.phoneClicks += 1;
      if (evt.eventType === 'whatsapp_click') entry.whatsappClicks += 1;
      if (evt.estimatedValueGbp) entry.valueGbp += evt.estimatedValueGbp;
    }

    return Array.from(map.values())
      .map((item) => {
        const visitors = item.sessions.size;
        const conversions = item.leads + item.bookings;
        return {
          ...item,
          visitors,
          conversionPct: visitors > 0 ? (conversions / visitors) * 100 : 0,
        };
      })
      .sort((a, b) => b.visitors - a.visitors);
  }, [filteredEvents]);

  const maxBarVisitors = Math.max(1, ...platformStats.map((p) => p.visitors));

  const cleanDomain = (domainName || 'hidayahtravels.co.uk')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const sanitizedCampaign =
    campaignTag
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 60) || 'umrah_uk';

  const buildTrackingLink = (platform: AdPlatform) => {
    const medium = platform === 'google_ads' ? 'cpc' : 'paid_social';
    return `https://${cleanDomain}/?utm_source=${platform}&utm_medium=${medium}&utm_campaign=${encodeURIComponent(
      sanitizedCampaign
    )}`;
  };

  const handleCopyUrl = async (platform: AdPlatform) => {
    const url = buildTrackingLink(platform);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPlatform(platform);
      setTimeout(() => setCopiedPlatform(null), 2200);
      onToast(`${AD_PLATFORM_LABELS[platform]} tracking link copied.`);
    } catch {
      onToast(url);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Platform',
      'Visitors',
      'Quote Leads',
      'Bookings',
      'Phone Clicks',
      'WhatsApp Clicks',
      'Conversion Rate (%)',
      'Est Value (GBP)',
      'Monthly Budget (GBP)',
      'Cost Per Lead (GBP)',
    ];
    const rows = platformStats.map((r) => [
      r.label,
      r.visitors,
      r.quoteLeads,
      r.bookings,
      r.phoneClicks,
      r.whatsappClicks,
      r.conversionRatePct.toFixed(1),
      r.estimatedValueGbp,
      r.monthlyBudgetGbp,
      r.costPerLeadGbp !== null ? r.costPerLeadGbp.toFixed(2) : 'N/A',
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `hidayah-ad-platform-report-${timeRange}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFb = draft.facebookPixelId.trim();
    const cleanTt = draft.tiktokPixelId.trim();

    if (cleanFb && !/^\d{8,24}$/.test(cleanFb)) {
      onToast('Facebook Pixel ID must be 8–24 digits (from Meta Events Manager).');
      return;
    }
    if (cleanTt && !/^[A-Za-z0-9]{8,32}$/.test(cleanTt)) {
      onToast('TikTok Pixel ID must be 8–32 alphanumeric characters.');
      return;
    }

    setSaving(true);
    try {
      const normalized: AdTrackingConfig = {
        googleAdsTagId: draft.googleAdsTagId.trim() || 'GTM-TVBB2B9C / AW-18607195092',
        facebookPixelId: cleanFb,
        tiktokPixelId: cleanTt,
        monthlyBudgets: {
          google_ads: Math.max(0, Number(draft.monthlyBudgets.google_ads) || 0),
          whatsapp_ads: Math.max(0, Number(draft.monthlyBudgets.whatsapp_ads) || 0),
          facebook_ads: Math.max(0, Number(draft.monthlyBudgets.facebook_ads) || 0),
          tiktok_ads: Math.max(0, Number(draft.monthlyBudgets.tiktok_ads) || 0),
        },
      };
      await onSaveConfig(normalized);
      setDraft(normalized);
      onToast('Facebook Pixel, TikTok Pixel & ad budgets saved and activated.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Control & Filter Row */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Multi-Platform Ad Attribution &amp; Investment Guide
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Track live visitors, quote leads, phone calls, WhatsApp clicks, and bookings across Google Ads, WhatsApp Ads, Facebook Ads, and TikTok Ads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg"
            role="group"
            aria-label="Filter timeframe"
          >
            {(
              [
                { key: 'today', label: 'Today' },
                { key: '7d', label: '7 Days' },
                { key: '30d', label: '30 Days' },
                { key: 'all', label: 'All Time' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTimeRange(item.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timeRange === item.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Investment Decision Insight Banner */}
      <div className="bg-[#0B3B2E] text-white rounded-xl p-5 border border-[#C59B27]/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E5C158]">
            <TrendingUp className="w-4 h-4" />
            <span>Platform Investment Recommendation</span>
          </div>
          <p className="text-sm text-stone-100 leading-relaxed">
            {topConvertingPaid ? (
              <>
                <strong className="text-white">{topConvertingPaid.label}</strong> is currently leading in conversions with{' '}
                <strong className="font-mono-num text-[#E5C158]">
                  {topConvertingPaid.quoteLeads + topConvertingPaid.bookings}
                </strong>{' '}
                leads/bookings ({topConvertingPaid.conversionRatePct.toFixed(1)}% conv. rate)
                {topTrafficPaid && topTrafficPaid.platform !== topConvertingPaid.platform ? (
                  <>
                    , while <strong className="text-white">{topTrafficPaid.label}</strong> brings the most ad visitors ({topTrafficPaid.visitors}).
                  </>
                ) : (
                  <> and the highest ad visitor volume ({topConvertingPaid.visitors} visitors).</>
                )}
              </>
            ) : topTrafficPaid ? (
              <>
                <strong className="text-white">{topTrafficPaid.label}</strong> is driving the highest paid traffic right now ({topTrafficPaid.visitors} visitors). Monitor incoming quote submissions to compare conversion cost.
              </>
            ) : (
              <>
                Tracking is live for Google Ads, WhatsApp Ads, Facebook Ads, and TikTok Ads. Copy the tagged tracking links below into your ad campaigns to compare visitor volume and cost per lead per platform.
              </>
            )}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 shrink-0 border-t md:border-t-0 md:border-l border-white/15 pt-3 md:pt-0 md:pl-5">
          <div>
            <p className="text-[11px] text-stone-300">Total Visitors</p>
            <p className="font-mono-num text-xl font-bold text-white">{totals.visitors}</p>
          </div>
          <div>
            <p className="text-[11px] text-stone-300">Quote Leads</p>
            <p className="font-mono-num text-xl font-bold text-[#E5C158]">{totals.leads}</p>
          </div>
          <div>
            <p className="text-[11px] text-stone-300">Call / WA Clicks</p>
            <p className="font-mono-num text-xl font-bold text-white">
              {totals.phoneClicks + totals.whatsappClicks}
            </p>
          </div>
        </div>
      </div>

      {/* 4 Paid Platforms Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {paidStats.map((stat) => {
          const meta = PLATFORM_ACCENT[stat.platform];
          const isPixelConfigured =
            stat.platform === 'google_ads' ||
            stat.platform === 'whatsapp_ads' ||
            (stat.platform === 'facebook_ads' && Boolean(draft.facebookPixelId)) ||
            (stat.platform === 'tiktok_ads' && Boolean(draft.tiktokPixelId));
          const isTopLead = topConvertingPaid?.platform === stat.platform;

          return (
            <div
              key={stat.platform}
              className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h4 className="font-semibold text-slate-900 text-sm">{stat.label}</h4>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      isPixelConfigured ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isPixelConfigured ? 'Tracking Active' : 'Add Pixel ID'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{meta.shortTag}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 py-3 border-y border-stone-100">
                <div>
                  <p className="text-[11px] text-slate-500">Visitors</p>
                  <p className="font-mono-num text-2xl font-bold text-slate-900">
                    {stat.visitors}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Leads + Bookings</p>
                  <p className="font-mono-num text-2xl font-bold text-[#0B3B2E]">
                    {stat.quoteLeads + stat.bookings}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Call / WA Clicks</p>
                  <p className="font-mono-num text-sm font-semibold text-slate-800">
                    {stat.phoneClicks} Call / {stat.whatsappClicks} WA
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Conv. Rate</p>
                  <p className="font-mono-num text-sm font-semibold text-slate-800">
                    {stat.conversionRatePct.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  {stat.costPerLeadGbp !== null ? (
                    <>
                      CPL:{' '}
                      <strong className="font-mono-num text-slate-900">
                        £{stat.costPerLeadGbp.toFixed(2)}
                      </strong>
                    </>
                  ) : stat.monthlyBudgetGbp > 0 ? (
                    <>Budget: £{stat.monthlyBudgetGbp.toLocaleString()}</>
                  ) : (
                    <span>No spend entered</span>
                  )}
                </span>
                {isTopLead && (
                  <span className="font-semibold text-[#0B3B2E]">Best Converter</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Visual Traffic Share & Conversions Breakdown */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0B3B2E]" />
            <h4 className="font-semibold text-slate-900 text-sm">
              Where Your Users Are Coming From (All Channels)
            </h4>
          </div>
          <span className="text-xs text-slate-500 font-mono-num">
            {totals.visitors} total sessions
          </span>
        </div>

        <div className="space-y-3.5">
          {platformStats.map((row) => {
            const pct =
              totals.visitors > 0 ? (row.visitors / totals.visitors) * 100 : 0;
            const barWidth =
              row.visitors > 0
                ? Math.max(4, Math.round((row.visitors / maxBarVisitors) * 100))
                : 0;
            return (
              <div key={row.platform} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{row.label}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">
                      {PLATFORM_ACCENT[row.platform].description}
                    </span>
                  </div>
                  <div className="font-mono-num text-slate-700 flex items-center gap-3">
                    <span>
                      <strong>{row.visitors}</strong> visitors ({pct.toFixed(1)}%)
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-[#0B3B2E] font-semibold">
                      {row.quoteLeads + row.bookings} leads/bookings
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span>{row.phoneClicks + row.whatsappClicks} call/WA</span>
                  </div>
                </div>
                <div className="h-2.5 w-full bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      PLATFORM_ACCENT[row.platform].bar
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Campaign Level Breakdown Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-[#0B3B2E]" />
            <h4 className="font-semibold text-slate-900 text-sm">
              Campaign Attribution Breakdown
            </h4>
          </div>
          <span className="text-xs text-slate-500 font-mono-num">
            {campaignRows.length} tracked campaign group(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAFAF8] border-b border-stone-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Platform</th>
                <th className="px-4 py-3 font-semibold">Campaign (utm_campaign)</th>
                <th className="px-4 py-3 font-semibold text-right">Visitors</th>
                <th className="px-4 py-3 font-semibold text-right">Quote Leads</th>
                <th className="px-4 py-3 font-semibold text-right">Phone Clicks</th>
                <th className="px-4 py-3 font-semibold text-right">WA Clicks</th>
                <th className="px-4 py-3 font-semibold text-right">Bookings</th>
                <th className="px-4 py-3 font-semibold text-right">Conv. %</th>
                <th className="px-4 py-3 font-semibold text-right">Est. Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {campaignRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No visitor events recorded in this timeframe yet. Traffic from Google Ads, WhatsApp Ads, Facebook Ads, TikTok Ads, and Direct visits will appear here automatically.
                  </td>
                </tr>
              ) : (
                campaignRows.map((row) => (
                  <tr
                    key={`${row.platform}-${row.campaign}`}
                    className="hover:bg-stone-50/70"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {AD_PLATFORM_LABELS[row.platform]}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-600">
                      {row.campaign}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-semibold text-slate-900">
                      {row.visitors}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right text-[#0B3B2E] font-semibold">
                      {row.leads}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right text-slate-700">
                      {row.phoneClicks}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right text-slate-700">
                      {row.whatsappClicks}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right text-slate-700">
                      {row.bookings}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right text-slate-700">
                      {row.conversionPct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-semibold text-slate-900">
                      {row.valueGbp > 0 ? `£${row.valueGbp.toLocaleString()}` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pixel Setup (Facebook & TikTok) + Monthly Spend + Ad Tracking Link Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pixel IDs & Monthly Budgets */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-5"
        >
          <div className="border-b border-stone-100 pb-3">
            <h4 className="font-semibold text-slate-900 text-sm">
              Ad Platform Pixels &amp; Monthly Ad Spend (£ GBP)
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Google Ads (`GTM-TVBB2B9C`) &amp; WhatsApp Ads tracking are built in. Enter your Facebook Pixel ID and TikTok Pixel ID below to fire live Meta &amp; TikTok conversion events automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Facebook / Meta Pixel ID
              </label>
              <input
                type="text"
                value={draft.facebookPixelId}
                onChange={(e) =>
                  setDraft({ ...draft, facebookPixelId: e.target.value })
                }
                placeholder="e.g. 1234567890123456"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:border-[#0B3B2E]"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Fires PageView, Lead, Contact (Call/WA) &amp; Purchase events.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                TikTok Pixel ID
              </label>
              <input
                type="text"
                value={draft.tiktokPixelId}
                onChange={(e) =>
                  setDraft({ ...draft, tiktokPixelId: e.target.value })
                }
                placeholder="e.g. C9ABCD1234EFGH5678"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono focus:outline-none focus:border-[#0B3B2E]"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Fires Page, SubmitForm, Contact (Call/WA) &amp; CompletePayment.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-stone-100">
            <p className="text-xs font-semibold text-slate-700 mb-3">
              Monthly Ad Budget per Platform (£ GBP — for Cost Per Lead calculation)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PAID_PLATFORMS.map((plat) => (
                <div key={plat}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {AD_PLATFORM_LABELS[plat]} (£)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={draft.monthlyBudgets[plat]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        monthlyBudgets: {
                          ...draft.monthlyBudgets,
                          [plat]: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono-num focus:outline-none focus:border-[#0B3B2E]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082A21] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Pixels & Budgets'}</span>
            </button>
          </div>
        </form>

        {/* Right: Campaign UTM Link Builder */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#0B3B2E]" />
              <h4 className="font-semibold text-slate-900 text-sm">
                Ad Campaign Tracking Links
              </h4>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Use these destination URLs in Google Ads, WhatsApp Ads, Facebook Ads, and TikTok Ads so every click is tracked accurately.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Campaign Name Tag
            </label>
            <input
              type="text"
              value={campaignTag}
              onChange={(e) => setCampaignTag(e.target.value)}
              placeholder="e.g. ramadan_umrah_uk"
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-mono focus:outline-none focus:border-[#0B3B2E]"
            />
          </div>

          <div className="space-y-2.5">
            {PAID_PLATFORMS.map((plat) => {
              const url = buildTrackingLink(plat);
              const isCopied = copiedPlatform === plat;
              return (
                <div
                  key={plat}
                  className="bg-[#FAFAF8] border border-stone-200 rounded-lg p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {AD_PLATFORM_LABELS[plat]}
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/?utm_source=${plat}&utm_medium=${
                          plat === 'google_ads' ? 'cpc' : 'paid_social'
                        }&utm_campaign=${encodeURIComponent(sanitizedCampaign)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0B3B2E]"
                        title="Test this tracking link in a new tab"
                      >
                        <span>Test</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(plat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B3B2E] hover:bg-[#082A21] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy URL</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 break-all">
                    {url}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
