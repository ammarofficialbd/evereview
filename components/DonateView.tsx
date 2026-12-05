'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Heart,
  LogIn,
  Sparkles,
} from 'lucide-react';
import { useFirebase } from './FirebaseProvider';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { submitDonationPledge } from '@/lib/reviews-service';
import { sanitizeExternalUrl } from '@/lib/geo';
import {
  DONATION_CURRENCIES,
  VALIDATION_LIMITS,
  type DonationCurrency,
} from '@/lib/types';

export function DonateView() {
  const {
    user,
    authBusy,
    signInWithGoogle,
    donationConfig,
    publicDonations,
  } = useFirebase();

  const [selectedAmount, setSelectedAmount] = useState<number>(
    donationConfig.suggestedAmounts[1] || donationConfig.suggestedAmounts[0] || 5
  );
  const [customAmount, setCustomAmount] = useState<string>('');
  const [currency, setCurrency] = useState<DonationCurrency>('USD');
  const [donorName, setDonorName] = useState('');
  const [method, setMethod] = useState('Direct Support');
  const [message, setMessage] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const primaryUrl = sanitizeExternalUrl(donationConfig.primaryLinkUrl);
  const secondaryUrl = sanitizeExternalUrl(donationConfig.secondaryLinkUrl);

  const effectiveAmount =
    customAmount.trim() !== '' ? Number(customAmount) : selectedAmount;

  const handlePledgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }

    setSubmitting(true);
    try {
      await submitDonationPledge({
        user: activeUser,
        donorName: donorName || activeUser.displayName || 'Community Supporter',
        amount: effectiveAmount,
        currency,
        method,
        message,
        isPublic,
      });
      setCustomAmount('');
      setMessage('');
      setNotice('Thank you for supporting Evereview! Your support note has been recorded.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to record support pledge.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="contour-dark-bg text-white py-10 sm:py-14">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-[#EDE722] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Directory</span>
            </Link>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest">
                  <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E]">
                    Voluntary Support
                  </span>
                  <span className="text-[#16B59C]">No Pricing Plans · 100% Free Site</span>
                </div>
                <h1 className="font-display text-4xl sm:text-6xl font-extrabold italic uppercase leading-[0.94]">
                  {donationConfig.headline}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  {donationConfig.description}
                </p>
              </div>

              <div className="lg:col-span-4 bg-[#0D1E2E] border border-white/15 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2.5 text-[#EDE722]">
                  <Heart className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    Why Donate?
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16B59C] shrink-0 mt-0.5" />
                    <span>Keeps item &amp; business listings completely free</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16B59C] shrink-0 mt-0.5" />
                    <span>Helps cover server, map &amp; database hosting costs</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#16B59C] shrink-0 mt-0.5" />
                    <span>Zero obligation — give only if you want to</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="contour-light-bg py-10 sm:py-14">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: Direct Links + Support Pledge Form */}
            <div className="lg:col-span-7 space-y-6">
              {(primaryUrl || secondaryUrl || donationConfig.directNote) && (
                <div className="bg-white rounded-2xl border-2 border-[#08141E] p-6 space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                    Direct Donation Channels
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {primaryUrl && (
                      <a
                        href={primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors"
                      >
                        <Heart className="w-4 h-4" />
                        <span>{donationConfig.primaryLinkLabel || 'Donate Online'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {secondaryUrl && (
                      <a
                        href={secondaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#08141E] text-white text-xs font-extrabold uppercase tracking-wider hover:bg-[#13293F] transition-colors"
                      >
                        <span>
                          {donationConfig.secondaryLinkLabel || 'Alternative Link'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#16B59C]" />
                      </a>
                    )}
                  </div>
                  {donationConfig.directNote && (
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-4 text-sm text-[#08141E] whitespace-pre-wrap leading-relaxed">
                      {donationConfig.directNote}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 sm:p-8 space-y-5">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                    Community Supporter Wall
                  </div>
                  <h2 className="font-display text-3xl font-extrabold italic uppercase text-[#08141E]">
                    Log a Voluntary Support Pledge
                  </h2>
                  <p className="text-xs text-[#5A606B]">
                    After donating via the links above (or to pledge support), leave an optional note for the community supporter wall.
                  </p>
                </div>

                <form onSubmit={(e) => void handlePledgeSubmit(e)} className="space-y-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-bold uppercase tracking-wider text-[#26323F]">
                      Choose Amount
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {donationConfig.suggestedAmounts.map((amt) => {
                        const active = customAmount.trim() === '' && selectedAmount === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              setSelectedAmount(amt);
                              setCustomAmount('');
                            }}
                            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                              active
                                ? 'bg-[#08141E] text-[#EDE722]'
                                : 'bg-[#FAF9F5] border border-[#D6D3C4] text-[#08141E] hover:border-[#08141E]'
                            }`}
                          >
                            {amt} {currency}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="don-custom-amt"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Custom Amount
                      </label>
                      <input
                        id="don-custom-amt"
                        type="number"
                        min={1}
                        max={100000}
                        step="any"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        placeholder={String(selectedAmount)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="don-currency"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Currency
                      </label>
                      <select
                        id="don-currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as DonationCurrency)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      >
                        {DONATION_CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="don-method"
                        className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                      >
                        Method
                      </label>
                      <input
                        id="don-method"
                        type="text"
                        maxLength={40}
                        value={method}
                        onChange={(e) => setMethod(e.target.value)}
                        placeholder="bKash / PayPal / Card"
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="don-name"
                      className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                    >
                      Your Name (Optional)
                    </label>
                    <input
                      id="don-name"
                      type="text"
                      maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                      placeholder={user?.displayName || 'Community Supporter'}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="don-msg"
                      className="block text-xs font-bold uppercase tracking-wider text-[#26323F]"
                    >
                      Supporter Message (Optional)
                    </label>
                    <textarea
                      id="don-msg"
                      rows={3}
                      maxLength={VALIDATION_LIMITS.DONATION_MESSAGE_MAX}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Leave an encouraging note for the Evereview community..."
                      className="w-full px-3 py-2 rounded-lg border border-[#D6D3C4] bg-[#FAF9F5] text-sm text-[#08141E]"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-[#26323F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="w-4 h-4 accent-[#08141E]"
                    />
                    <span>Show my name &amp; note on the public Supporter Wall</span>
                  </label>

                  {errorMsg && (
                    <div role="alert" className="text-xs font-semibold text-[#E63928]">
                      {errorMsg}
                    </div>
                  )}
                  {notice && (
                    <div role="status" className="text-xs font-semibold text-[#148F55]">
                      {notice}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || authBusy}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#EDE722] text-[#08141E] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F5F049] transition-colors disabled:opacity-60"
                  >
                    {user ? (
                      <>
                        <Heart className="w-4 h-4" />
                        <span>
                          {submitting
                            ? 'Recording...'
                            : `Confirm Support (${effectiveAmount || 0} ${currency})`}
                        </span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>
                          {authBusy ? 'Signing in...' : 'Sign in & Support'}
                        </span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>

            {/* RIGHT: Recent Supporters */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white rounded-2xl border border-[#DFDDD0] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0E948C]">
                      Thank You
                    </div>
                    <h2 className="font-display text-2xl font-extrabold italic uppercase text-[#08141E]">
                      Community Supporters
                    </h2>
                  </div>
                  <Sparkles className="w-5 h-5 text-[#EDE722] fill-current" />
                </div>

                {publicDonations.length === 0 ? (
                  <p className="text-sm text-[#5A606B] leading-relaxed">
                    Be the first supporter on the wall! Donations are completely optional and help keep Evereview free for everyone.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {publicDonations.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-xl bg-[#FAF9F5] border border-[#E2E0D4] p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#08141E]">
                            {d.donorName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#EDE722] text-[#08141E] text-[11px] font-extrabold tabular-nums">
                            {d.amount} {d.currency}
                          </span>
                        </div>
                        {d.message && (
                          <p className="text-xs text-[#26323F] leading-relaxed">
                            &ldquo;{d.message}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
