import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Info,
  MapPin,
  MousePointerClick,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AdEventRecord, AdPlatform } from '../types';
import { AD_PLATFORM_LABELS } from '../utils/adAttribution';

interface AdminPhoneClicksProps {
  adEvents: AdEventRecord[];
  phoneNumber: string;
  onSendTestClick: () => Promise<void>;
  onToast: (msg: string) => void;
}

type TimeRangeKey = 'today' | '7d' | '30d' | 'all';

const PLATFORM_ORDER: AdPlatform[] = [
  'google_ads',
  'whatsapp_ads',
  'facebook_ads',
  'tiktok_ads',
  'direct',
];

const PLATFORM_BAR_COLORS: Record<AdPlatform, string> = {
  google_ads: 'bg-[#0B3B2E]',
  whatsapp_ads: 'bg-[#15803D]',
  facebook_ads: 'bg-[#1D4ED8]',
  tiktok_ads: 'bg-[#111827]',
  direct: 'bg-[#9A7414]',
};

const PLATFORM_BADGE_STYLES: Record<AdPlatform, string> = {
  google_ads: 'bg-[#0B3B2E]/10 text-[#0B3B2E] border-[#0B3B2E]/20',
  whatsapp_ads: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  facebook_ads: 'bg-blue-50 text-blue-800 border-blue-200',
  tiktok_ads: 'bg-slate-100 text-slate-900 border-slate-300',
  direct: 'bg-amber-50 text-amber-800 border-amber-200',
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

function formatUkDateTime(ms: number): string {
  if (!ms) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export const AdminPhoneClicks: React.FC<AdminPhoneClicksProps> = ({
  adEvents,
  phoneNumber,
  onSendTestClick,
  onToast,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('30d');
  const [platformFilter, setPlatformFilter] = useState<AdPlatform | 'all'>('all');
  const [sendingTest, setSendingTest] = useState(false);

  // Live tag health checks run directly in the current browser document
  const diagnostics = useMemo(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return {
        hasGtagJs: false,
        hasGtm: false,
        hasGtagFn: false,
        hasPhoneConfig: false,
      };
    }
    const scripts = Array.from(document.querySelectorAll('script'));
    const hasGtagJs = scripts.some((s) =>
      (s.src || '').includes('googletagmanager.com/gtag/js?id=AW-18607195092')
    );
    const hasGtm = scripts.some((s) =>
      (s.src || '').includes('googletagmanager.com/gtm.js?id=GTM-TVBB2B9C')
    );
    const win = window as unknown as { gtag?: unknown };
    const hasGtagFn = typeof win.gtag === 'function';
    const hasPhoneConfig = Boolean(document.getElementById('google-ads-phone-conversion'));
    return { hasGtagJs, hasGtm, hasGtagFn, hasPhoneConfig };
  }, []);

  const allPhoneClicks = useMemo(() => {
    return adEvents
      .filter((evt) => evt.eventType === 'phone_click')
      .map((evt) => ({
        ...evt,
        tsMs: parseTimestampMs(evt.createdAt),
      }))
      .sort((a, b) => b.tsMs - a.tsMs);
  }, [adEvents]);

  const cutoffMs = useMemo(() => {
    const now = new Date();
    if (timeRange === 'today') {
      now.setHours(0, 0, 0, 0);
      return now.getTime();
    }
    if (timeRange === '7d') return Date.now() - 7 * 24 * 60 * 60 * 1000;
    if (timeRange === '30d') return Date.now() - 30 * 24 * 60 * 60 * 1000;
    return 0;
  }, [timeRange]);

  const todayStartMs = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);

  const filteredClicks = useMemo(() => {
    return allPhoneClicks.filter((evt) => {
      if (cutoffMs > 0 && evt.tsMs > 0 && evt.tsMs < cutoffMs) return false;
      if (platformFilter !== 'all' && evt.platform !== platformFilter) return false;
      return true;
    });
  }, [allPhoneClicks, cutoffMs, platformFilter]);

  const rangeAllPlatformClicks = useMemo(() => {
    return allPhoneClicks.filter((evt) => {
      if (cutoffMs > 0 && evt.tsMs > 0 && evt.tsMs < cutoffMs) return false;
      return true;
    });
  }, [allPhoneClicks, cutoffMs]);

  const todayClicksCount = useMemo(() => {
    return allPhoneClicks.filter((evt) => evt.tsMs === 0 || evt.tsMs >= todayStartMs).length;
  }, [allPhoneClicks, todayStartMs]);

  const paidClicksCount = useMemo(() => {
    return rangeAllPlatformClicks.filter((evt) => evt.platform !== 'direct').length;
  }, [rangeAllPlatformClicks]);

  const platformBreakdown = useMemo(() => {
    const total = rangeAllPlatformClicks.length;
    return PLATFORM_ORDER.map((platform) => {
      const count = rangeAllPlatformClicks.filter((e) => e.platform === platform).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        platform,
        label: AD_PLATFORM_LABELS[platform],
        count,
        pct,
      };
    });
  }, [rangeAllPlatformClicks]);

  const locationBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const evt of rangeAllPlatformClicks) {
      const key = (evt.clickLocation || 'Unspecified Phone Link').trim();
      map.set(key, (map.get(key) || 0) + 1);
    }
    const total = rangeAllPlatformClicks.length;
    return Array.from(map.entries())
      .map(([location, count]) => ({
        location,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [rangeAllPlatformClicks]);

  const topLocation = locationBreakdown[0] || null;

  const handleTestClick = async () => {
    setSendingTest(true);
    try {
      await onSendTestClick();
      onToast(
        'Test phone click sent to Google Ads tag & logged in Firestore. It should appear at the top of the table below.'
      );
    } catch {
      onToast('Could not log test phone click. Please verify your admin session.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'DateTime',
      'Platform',
      'Campaign',
      'UTM Source',
      'Button / Location',
      'Landing Path',
      'Has Ad Click ID',
      'Session ID',
    ];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredClicks.map((evt) =>
      [
        formatUkDateTime(evt.tsMs),
        AD_PLATFORM_LABELS[evt.platform],
        evt.utmCampaign || '',
        evt.utmSource || '',
        evt.clickLocation || 'Unspecified Phone Link',
        evt.landingPath || '/',
        evt.hasClickId ? 'Yes' : 'No',
        evt.sessionId,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [header.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hidayah-phone-clicks-${timeRange}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast(`Exported ${filteredClicks.length} phone click records to CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Tracking Health & Verification Banner */}
      <div className="bg-[#0B3B2E] text-white rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#E5C158] uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>Google Ads Phone Call Conversion Diagnostics</span>
            </div>
            <h3 className="font-display text-2xl font-semibold text-white">
              Tracking Number: <span className="font-mono-num text-[#E5C158]">{phoneNumber}</span>
            </h3>
            <p className="text-xs text-stone-200 max-w-2xl leading-relaxed">
              Every click on any phone link (header top bar, mobile drawer, footer, package cards, sidebar, or thank-you page) now fires{' '}
              <span className="font-mono-num text-white">AW-18607195092/8QLUCJnTv84dENSHzahF</span>{' '}
              and logs here immediately without skipping repeat clicks in the same session.
            </p>
          </div>

          <button
            type="button"
            disabled={sendingTest}
            onClick={handleTestClick}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C59B27] hover:bg-[#d7ac35] text-[#081A14] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sendingTest ? 'animate-spin' : ''}`} />
            <span>{sendingTest ? 'Sending Test...' : 'Send Test Phone Click'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/15 text-xs">
          {[
            { label: 'Google Ads gtag.js (AW-18607195092)', ok: diagnostics.hasGtagJs },
            { label: 'GTM Container (GTM-TVBB2B9C)', ok: diagnostics.hasGtm },
            { label: 'gtag() Function Ready', ok: diagnostics.hasGtagFn },
            { label: 'Phone Conversion Snippet (0203 642 3999)', ok: diagnostics.hasPhoneConfig },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-2 rounded-lg bg-white/8 border border-white/15 px-3 py-2"
            >
              {item.ok ? (
                <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
              )}
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-white/10 border border-[#C59B27]/40 px-3.5 py-2.5 text-xs text-stone-100 leading-relaxed">
          <Info className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
          <span>
            <strong>Important note about number swapping:</strong> Google Ads{' '}
            <code className="font-mono-num text-[#E5C158]">phone_conversion_number</code> only replaces{' '}
            <span className="font-mono-num">0203 642 3999</span> with a Google forwarding number for real visitors who click an active Google Ad (<code className="font-mono-num">gclid</code>). Direct/UTM preview visits keep showing your real number, while click conversions fire and log below on every click.
          </span>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'today', label: 'Today' },
              { key: '7d', label: 'Last 7 Days' },
              { key: '30d', label: 'Last 30 Days' },
              { key: 'all', label: 'All Time' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTimeRange(item.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                timeRange === item.key
                  ? 'bg-[#0B3B2E] text-white border-[#0B3B2E]'
                  : 'bg-white text-slate-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as AdPlatform | 'all')}
            className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-slate-700"
          >
            <option value="all">All Platforms</option>
            {PLATFORM_ORDER.map((p) => (
              <option key={p} value={p}>
                {AD_PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-slate-500">Phone Clicks ({timeRange === 'all' ? 'All Time' : timeRange})</p>
            <PhoneCall className="w-4 h-4 text-[#0B3B2E]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#0B3B2E]">
            {rangeAllPlatformClicks.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {allPhoneClicks.length} total recorded in database
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-slate-500">Clicks Today</p>
            <MousePointerClick className="w-4 h-4 text-[#9A7414]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-slate-900">
            {todayClicksCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Includes header, footer &amp; card calls
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-slate-500">From Paid Ads</p>
            <ExternalLink className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#1D4ED8]">
            {paidClicksCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {rangeAllPlatformClicks.length > 0
              ? `${Math.round((paidClicksCount / rangeAllPlatformClicks.length) * 100)}% of clicks in period`
              : 'Google, WhatsApp, Facebook & TikTok'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-slate-500">Top Button Location</p>
            <MapPin className="w-4 h-4 text-[#9A7414]" />
          </div>
          <p className="text-base font-bold text-slate-900 truncate mt-1">
            {topLocation ? topLocation.location : 'No clicks yet'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
            {topLocation ? `${topLocation.count} click(s) · ${topLocation.pct}%` : 'Click any phone link to record'}
          </p>
        </div>
      </div>

      {/* Breakdown by Ad Platform & Button Location */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <h4 className="font-semibold text-sm text-slate-900">
            Phone Clicks by Ad Platform
          </h4>
          <div className="space-y-3">
            {platformBreakdown.map((item) => (
              <div key={item.platform} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="font-mono-num text-slate-600">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${PLATFORM_BAR_COLORS[item.platform]}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <h4 className="font-semibold text-sm text-slate-900">
            Phone Clicks by Button / Page Location
          </h4>
          {locationBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No phone clicks recorded in this time window yet. Use &ldquo;Send Test Phone Click&rdquo; above or click the header phone number on the live website.
            </p>
          ) : (
            <div className="space-y-3">
              {locationBreakdown.slice(0, 8).map((item) => (
                <div key={item.location} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-3">
                    <span className="font-medium text-slate-800 truncate">
                      {item.location}
                    </span>
                    <span className="font-mono-num text-slate-600 shrink-0">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#C59B27] transition-all"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Phone Clicks Log Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900">
              Recent Phone Clicks Log ({filteredClicks.length})
            </h4>
            <p className="text-xs text-slate-500">
              Real-time log of every tap/click on {phoneNumber} across desktop and mobile
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAFAF8] border-b border-stone-200 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                <th className="px-4 py-3 font-semibold">Platform</th>
                <th className="px-4 py-3 font-semibold">Campaign</th>
                <th className="px-4 py-3 font-semibold">Button / Location</th>
                <th className="px-4 py-3 font-semibold">Landing Page</th>
                <th className="px-4 py-3 font-semibold text-center">Ad Click ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredClicks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No phone clicks match this filter yet. Click{' '}
                    <strong className="text-slate-700">Send Test Phone Click</strong> above to verify real-time tracking immediately.
                  </td>
                </tr>
              ) : (
                filteredClicks.map((evt) => (
                  <tr key={evt.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {formatUkDateTime(evt.tsMs)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          PLATFORM_BADGE_STYLES[evt.platform]
                        }`}
                      >
                        {AD_PLATFORM_LABELS[evt.platform]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-[180px] truncate">
                      {evt.utmCampaign || (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {evt.clickLocation || (
                        <span className="text-slate-400 font-normal">Unspecified Phone Link</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-slate-600 max-w-[200px] truncate">
                      {evt.landingPath || '/'}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      {evt.hasClickId ? (
                        <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                          Yes
                        </span>
                      ) : (
                        <span className="text-slate-400">No</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
