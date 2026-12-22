"use client";

import { useDialogFocus } from "@/components/dialogFocus";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { scrollToSection } from "@/components/smooth-scroll";
import { KEYFRAMES } from "@/scenes/store/keyframes";
import { useCheckout } from "@/stores/checkout";
import { driveTime, useProfile, type Boards, type ProfileOrder, type PublicProfile, type Stats } from "@/stores/profile";

/**
 * The visitor's profile, as a member card over the scene: opened from the
 * "Profile" button in the nav and offered after a purchase.
 *
 * Signed out: an email field, then the six-digit code that was mailed (or
 * the link in that email, which lands here already signed in — `?login=`).
 * First time in: pick the handle shown in the ranking. After that: the way
 * on (play the arcades, go to the shop), arcade records, purchases, the
 * store's ranking, and Settings (handle, email, delete). Signing out is in
 * the footer; signing in again takes the email and a new code.
 */

const INK = "#0d0e10";
const PAPER = "#f7f7f3";
const MUTED = "#8e9196";
const COBALT = "#165dfa";

const ERRORS: Record<string, string> = {
  invalid: "Check what you typed and try again.",
  forbidden: "This request could not be verified. Reload the page and try again.",
  rate_limited: "Too many tries. Wait a few minutes and try again.",
  unavailable: "Profiles are not available right now. Try again in a moment.",
  offline: "No connection. Check it and try again.",
  wrong_code: "That code is wrong or has expired. Check it, or ask for a new one.",
  signed_out: "Your session has ended. Sign in again.",
  handle_invalid: "Use 3 to 14 letters, numbers or underscores.",
  handle_reserved: "That handle is not available. Try another one.",
  handle_taken: "Someone already plays under that handle. Try another one.",
  email_taken: "Another profile already uses that email.",
  email_same: "That is already your email.",
};
const explain = (code: string) => ERRORS[code] ?? ERRORS.unavailable;

const formatDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" });

function Label({ children }: { children: ReactNode }) {
  return <p className="profile-label">{children}</p>;
}

function Problem({ code }: { code: string | null }) {
  return (
    <p role="alert" className="profile-problem" style={{ visibility: code ? "visible" : "hidden" }}>
      {code ? explain(code) : " "}
    </p>
  );
}

// ---- Signed out ----------------------------------------------------------------

function SignIn({ pendingGames }: { pendingGames: number }) {
  const emailHint = useProfile((s) => s.emailHint);
  const available = useProfile((s) => s.available);
  const requestCode = useProfile((s) => s.requestCode);
  const verify = useProfile((s) => s.verify);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(emailHint);
  const [code, setCode] = useState("");
  // Honeypot: off-screen and unlabelled for people, tempting for form-filling bots.
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const hasBought = useCheckout((s) => s.orders.length > 0);

  const ask = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await requestCode(email.trim(), website);
    setBusy(false);
    if (error) return setProblem(error);
    setCode("");
    setStep("code");
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await verify({ email: email.trim(), code });
    setBusy(false);
    if (error) setProblem(error);
  };

  return (
    <div className="profile-body">
      <Label>Profile</Label>
      <h2 className="profile-title">{step === "email" ? (hasBought ? "Keep your records." : "Sign in.") : "Check your email."}</h2>
      {step === "email" ? (
        <form onSubmit={ask} className="profile-form">
          {hasBought ? (
            <p className="profile-copy">
              A profile keeps your purchases and your arcade records together, and puts your handle in the store&apos;s ranking. Use an email you can
              open now: no password, we send you a code.
            </p>
          ) : (
            <p className="profile-copy">
              Already have a profile? Type its email and we send you a code: no password. New here? Profiles are created after a first purchase at the
              counter.
            </p>
          )}
          {pendingGames > 0 && (
            <p className="profile-note">
              {pendingGames} {pendingGames === 1 ? "game" : "games"} played in this browser will be added to your profile.
            </p>
          )}
          {!available && <p className="profile-note">Profiles are not set up in this environment.</p>}
          <label className="profile-field">
            <span>Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            aria-hidden
            style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }}
          />
          <Problem code={problem} />
          <button type="submit" className="profile-primary" disabled={busy} data-cursor="hover">
            {busy ? "Sending…" : "Email me a code"}
          </button>
          <p className="profile-small">
            Your email is stored to sign you in and to find your orders. It is never shown to anyone: other visitors only see your handle and scores. You
            can delete the profile at any time.
          </p>
        </form>
      ) : (
        <form onSubmit={confirm} className="profile-form">
          <p className="profile-copy">
            A six-digit code is on its way to <strong style={{ color: PAPER }}>{email.trim()}</strong>. It is valid for ten minutes.
          </p>
          <label className="profile-field">
            <span>Code</span>
            <input
              className="profile-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
            />
          </label>
          <Problem code={problem} />
          <button type="submit" className="profile-primary" disabled={busy || code.length !== 6} data-cursor="hover">
            {busy ? "Checking…" : "Sign in"}
          </button>
          <div className="profile-links">
            <button type="button" onClick={() => ask()} disabled={busy} data-cursor="hover">
              Send a new code
            </button>
            <button
              type="button"
              onClick={() => {
                setProblem(null);
                setStep("email");
              }}
              data-cursor="hover"
            >
              Use another email
            </button>
          </div>
          <p className="profile-small">Nothing after a minute? Check the spam folder, or ask for a new code. Codes are sent to visitors who have completed a purchase at the counter.</p>
        </form>
      )}
    </div>
  );
}

// ---- First time in: the handle -------------------------------------------------

function ChooseHandle() {
  const setHandle = useProfile((s) => s.setHandle);
  const [handle, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await setHandle(handle);
    setBusy(false);
    if (error) setProblem(error);
  };
  return (
    <div className="profile-body">
      <Label>Profile · last step</Label>
      <h2 className="profile-title">Pick your handle.</h2>
      <form onSubmit={save} className="profile-form">
        <p className="profile-copy">This is the name on your member card and in the ranking. It is the only thing other visitors see.</p>
        <label className="profile-field">
          <span>Handle</span>
          <input
            autoFocus
            required
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={14}
            value={handle}
            onChange={(e) => setValue(e.target.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 14))}
            placeholder="nightshift_01"
          />
        </label>
        <Problem code={problem} />
        <button type="submit" className="profile-primary" disabled={busy || handle.length < 3} data-cursor="hover">
          {busy ? "Saving…" : "Save handle"}
        </button>
        <p className="profile-small">3 to 14 letters, numbers or underscores.</p>
      </form>
    </div>
  );
}

// ---- Signed in -----------------------------------------------------------------

function Records({ stats }: { stats: Stats }) {
  const { rumble, drive } = stats;
  return (
    <div className="profile-cards">
      <section className="profile-card">
        <Label>Cabinet 01 · Rooftop Rumble</Label>
        <p className="profile-figure">
          {rumble.wins}
          <span>W</span>
          <i>—</i>
          {rumble.losses}
          <span>L</span>
        </p>
        <dl className="profile-facts">
          <div>
            <dt>Best streak</dt>
            <dd>{rumble.bestStreak}</dd>
          </div>
          <div>
            <dt>Current streak</dt>
            <dd>{rumble.streak}</dd>
          </div>
        </dl>
      </section>
      <section className="profile-card">
        <Label>Cabinet 02 · Night Drive</Label>
        <p className="profile-figure">{drive.best === null ? "–:––.––" : driveTime(drive.best)}</p>
        <dl className="profile-facts">
          <div>
            <dt>Races</dt>
            <dd>{drive.races}</dd>
          </div>
          <div>
            <dt>Wins</dt>
            <dd>{drive.wins}</dd>
          </div>
        </dl>
      </section>
      <p className="profile-small">Games against the CPU count. Two players sharing a cabinet play for fun.</p>
    </div>
  );
}

function Purchases({ orders }: { orders: ProfileOrder[] }) {
  if (orders.length === 0) return <p className="profile-empty">No purchases under this email yet. The iMac behind the counter is the shop.</p>;
  return (
    <ul className="profile-orders">
      {orders.map((o) => (
        <li key={o.number}>
          <div className="profile-order-head">
            <span>{o.number}</span>
            <span>{formatDay(o.placedAt)}</span>
            <span>${o.total}</span>
          </div>
          {o.lines.map((l, i) => (
            <p key={i} className="profile-order-line">
              {l.qty} × {l.title}
              {l.variant ? ` · ${l.variant}` : ""}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

function Ranking({ boards, me }: { boards: Boards; me: string | null }) {
  const board = (title: string, rows: { handle: string; guest: boolean; score: string }[]) => (
    <section className="profile-card">
      <Label>{title}</Label>
      {rows.length === 0 ? (
        <p className="profile-empty" style={{ padding: "10px 0 2px" }}>
          Nobody on the board yet. First place is open.
        </p>
      ) : (
        <ol className="profile-board">
          {rows.map((r, i) => (
            <li key={i} data-me={(!r.guest && r.handle === me) || undefined}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <span>{r.handle}</span>
              <span>{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
  return (
    <div className="profile-cards">
      {board(
        "Rooftop Rumble · most wins",
        boards.rumble.map((r) => ({ ...r, score: `${r.wins}W — ${r.losses}L` })),
      )}
      {board(
        "Night Drive · fastest race",
        boards.drive.map((r) => ({ ...r, score: driveTime(r.best ?? 0) })),
      )}
    </div>
  );
}

/** One row of Settings: what it is, its current value, and the form that changes it. */
function Setting({ title, value, children }: { title: string; value?: string; children: ReactNode }) {
  return (
    <section className="profile-setting">
      <Label>{title}</Label>
      {value ? <p className="profile-setting-value">{value}</p> : null}
      {children}
    </section>
  );
}

function HandleSetting({ current }: { current: string }) {
  const setHandle = useProfile((s) => s.setHandle);
  const [handle, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await setHandle(handle);
    setBusy(false);
    if (error) setProblem(error);
    else setSaved(true);
  };
  return (
    <Setting title="Handle">
      <form onSubmit={save} className="profile-inline">
        <label className="profile-field">
          <input
            aria-label="Handle"
            required
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={14}
            value={handle}
            onChange={(e) => {
              setSaved(false);
              setValue(e.target.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 14));
            }}
          />
        </label>
        <button type="submit" className="profile-secondary" disabled={busy || handle.length < 3 || handle === current} data-cursor="hover">
          {busy ? "Saving…" : saved && handle === current ? "Saved" : "Save"}
        </button>
      </form>
      {problem ? <Problem code={problem} /> : <p className="profile-small">The name on your card and in the ranking. 3 to 14 letters, numbers or underscores.</p>}
    </Setting>
  );
}

function EmailSetting({ current }: { current: string }) {
  const requestChange = useProfile((s) => s.requestEmailChange);
  const confirmChange = useProfile((s) => s.confirmEmailChange);
  const [step, setStep] = useState<"idle" | "email" | "code">("idle");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await requestChange(email.trim());
    setBusy(false);
    if (error) return setProblem(error);
    setCode("");
    setStep("code");
  };
  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const error = await confirmChange(email.trim().toLowerCase(), code);
    setBusy(false);
    if (error) return setProblem(error);
    setStep("idle");
    setEmail("");
  };

  return (
    <Setting title="Email" value={current}>
      {step === "idle" && (
        <>
          <button type="button" className="profile-secondary" onClick={() => setStep("email")} data-cursor="hover">
            Change email
          </button>
          <p className="profile-small">Used to sign you in and to find your orders. Never shown to anyone.</p>
        </>
      )}
      {step === "email" && (
        <>
          <form onSubmit={ask} className="profile-inline">
            <label className="profile-field">
              <input aria-label="New email" type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="new@example.com" />
            </label>
            <button type="submit" className="profile-secondary" disabled={busy} data-cursor="hover">
              {busy ? "Sending…" : "Send code"}
            </button>
          </form>
          {problem ? <Problem code={problem} /> : <p className="profile-small">We send a code to the new address. Your email changes only after you type it here.</p>}
        </>
      )}
      {step === "code" && (
        <>
          <form onSubmit={confirm} className="profile-inline">
            <label className="profile-field">
              <input
                aria-label="Code"
                className="profile-code-small"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
              />
            </label>
            <button type="submit" className="profile-secondary" disabled={busy || code.length !== 6} data-cursor="hover">
              {busy ? "Checking…" : "Confirm"}
            </button>
          </form>
          {problem ? <Problem code={problem} /> : <p className="profile-small">Code sent to {email.trim()}. Valid for ten minutes.</p>}
        </>
      )}
      {step !== "idle" && (
        <div className="profile-links" style={{ justifyContent: "flex-start" }}>
          <button
            type="button"
            onClick={() => {
              setStep("idle");
              setProblem(null);
            }}
            data-cursor="hover"
          >
            Cancel
          </button>
        </div>
      )}
    </Setting>
  );
}

function DeleteSetting() {
  const remove = useProfile((s) => s.remove);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Setting title="Delete profile">
      <p className="profile-small">Removes your handle, your records and your place in the ranking for good. Your name and email are erased from your orders; the studio keeps the email it got about each one.</p>
      {confirming ? (
        <div className="profile-inline" style={{ justifyContent: "flex-start" }}>
          <button
            type="button"
            className="profile-secondary profile-danger"
            onClick={async () => {
              const error = await remove();
              if (error) setProblem(error);
            }}
            data-cursor="hover"
          >
            Yes, delete it
          </button>
          <button type="button" className="profile-secondary" onClick={() => setConfirming(false)} data-cursor="hover">
            Keep my profile
          </button>
        </div>
      ) : (
        <button type="button" className="profile-secondary profile-danger" onClick={() => setConfirming(true)} data-cursor="hover">
          Delete profile
        </button>
      )}
      {problem && <Problem code={problem} />}
    </Setting>
  );
}

function Settings({ profile }: { profile: PublicProfile }) {
  return (
    <div className="profile-settings">
      <HandleSetting key={profile.handle} current={profile.handle ?? ""} />
      <EmailSetting key={profile.email} current={profile.email} />
      <DeleteSetting />
    </div>
  );
}

const TABS = ["Records", "Purchases", "Ranking", "Settings"] as const;
const GAMES = KEYFRAMES.findIndex((k) => k.id === "games");
const SHOP = KEYFRAMES.findIndex((k) => k.id === "shop");

function Member({ profile }: { profile: PublicProfile }) {
  const orders = useProfile((s) => s.orders);
  const boards = useProfile((s) => s.boards);
  const signOut = useProfile((s) => s.signOut);
  const close = useProfile((s) => s.closePanel);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Records");

  /** Close the card and walk to a stop: the card is a place to come back to, not the end of the visit. */
  const goTo = (stop: number) => {
    close();
    window.setTimeout(() => scrollToSection(stop), 200);
  };

  return (
    <>
      <header className="profile-head">
        <Label>Member card · since {formatDay(profile.since)}</Label>
        <h2 className="profile-handle">{profile.handle}</h2>
        <p className="profile-email">{profile.email}</p>
        <div className="profile-actions">
          <button type="button" className="profile-primary" onClick={() => goTo(GAMES)} data-cursor="hover">
            Play the arcades
          </button>
          <button type="button" className="profile-secondary" onClick={() => goTo(SHOP)} data-cursor="hover">
            Go to the shop
          </button>
        </div>
      </header>
      <div role="tablist" className="profile-tabs">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-cursor="hover">
            {t}
            {t === "Purchases" && orders.length > 0 ? ` ${orders.length}` : ""}
          </button>
        ))}
      </div>
      <div className="profile-body" role="tabpanel">
        {tab === "Records" && <Records stats={profile.stats} />}
        {tab === "Purchases" && <Purchases orders={orders} />}
        {tab === "Ranking" && <Ranking boards={boards} me={profile.handle} />}
        {tab === "Settings" && <Settings profile={profile} />}
      </div>
      <footer className="profile-foot">
        <button type="button" onClick={() => signOut()} data-cursor="hover">
          Sign out
        </button>
        <span className="profile-small">Signing in again takes your email and a new code.</span>
      </footer>
    </>
  );
}

// ---- Panel ---------------------------------------------------------------------

export function ProfilePanel() {
  const open = useProfile((s) => s.panelOpen);
  const ready = useProfile((s) => s.ready);
  const profile = useProfile((s) => s.profile);
  const pendingGames = useProfile((s) => s.pending.rumble.wins + s.pending.rumble.losses + s.pending.drive.races);
  const close = useProfile((s) => s.closePanel);
  const root = useRef<HTMLDivElement>(null);
  useDialogFocus(root, open, true);

  // Bring back this browser's records, find out who is signed in, and take the
  // sign-in link from the email (`?login=<token>`), which opens the panel.
  useEffect(() => {
    const state = useProfile.getState();
    void Promise.resolve(useProfile.persist.rehydrate()).then(async () => {
      const url = new URL(window.location.href);
      const token = url.searchParams.get("login");
      if (token) {
        url.searchParams.delete("login");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        await state.verify({ token });
        useProfile.setState({ panelOpen: true });
      }
      await state.load();
    });
  }, []);

  // Typing here must not reach the scene's keys (look-around, the walkthrough): keys stop at the panel.
  useEffect(() => {
    const el = root.current;
    if (!el || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      e.stopPropagation();
    };
    el.addEventListener("keydown", onKey);
    const onWindowKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onWindowKey);
    return () => {
      el.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onWindowKey);
    };
  }, [open, close]);

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-label="Profile" aria-hidden={!open} className="profile" data-open={open || undefined} data-lenis-prevent>
      <div className="profile-scrim" onClick={close} aria-hidden />
      <div className="profile-panel" data-lenis-prevent>
        <button type="button" onClick={close} tabIndex={open ? 0 : -1} aria-label="Close the profile" className="profile-close" data-cursor="hover">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        {open &&
          (!ready ? (
            <div className="profile-body">
              <Label>Profile</Label>
              <p className="profile-empty">Loading…</p>
            </div>
          ) : !profile ? (
            <SignIn pendingGames={pendingGames} />
          ) : !profile.handle ? (
            <ChooseHandle />
          ) : (
            <Member profile={profile} />
          ))}
      </div>

      <style>{`
.profile{outline:none;position:fixed;inset:0;z-index:46;display:flex;align-items:center;justify-content:center;padding:64px 16px 24px;pointer-events:none;visibility:hidden;transition:visibility 0s 300ms}
.profile[data-open]{visibility:visible;pointer-events:auto;transition:visibility 0s}
.profile-scrim{position:absolute;inset:0;background:rgba(6,7,8,.62);backdrop-filter:blur(3px);opacity:0;transition:opacity 260ms ease}
.profile[data-open] .profile-scrim{opacity:1}
.profile-panel{position:relative;width:min(460px,100%);max-height:100%;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;
  background:${INK};color:${PAPER};border:1px solid rgba(247,247,243,.16);border-top:3px solid ${COBALT};border-radius:4px;
  box-shadow:0 24px 60px rgba(0,0,0,.6);opacity:0;transform:translateY(18px);transition:opacity 220ms ease,transform 300ms cubic-bezier(.2,.7,.2,1);
  font-family:var(--font-sans),system-ui,sans-serif;font-size:15px;line-height:1.5}
.profile-panel::-webkit-scrollbar{display:none}
.profile[data-open] .profile-panel{opacity:1;transform:none}
.profile-close{position:absolute;top:14px;right:14px;z-index:1;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:16px;
  color:${PAPER};background:rgba(247,247,243,.08);transition:background 160ms ease}
.profile-close:hover,.profile-close:focus-visible{background:rgba(247,247,243,.2)}
.profile-body{padding:26px 28px 28px}
.profile-head{padding:26px 28px 18px}
.profile-label{margin:0;font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:${MUTED}}
.profile-title,.profile-handle{margin:8px 0 0;font-family:var(--font-display),Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;line-height:.95;letter-spacing:0}
.profile-title{font-size:44px}
.profile-handle{font-size:56px;overflow-wrap:anywhere;padding-right:36px}
.profile-email{margin:6px 0 0;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;color:${MUTED}}
.profile-form{display:flex;flex-direction:column;gap:14px;margin-top:14px}
.profile-copy{margin:0;color:#c8cacf}
.profile-note{margin:0;padding:10px 12px;border-left:2px solid ${COBALT};background:rgba(22,93,250,.12);font-size:14px}
.profile-small{margin:0;font-size:12.5px;line-height:1.5;color:${MUTED}}
.profile-problem{margin:-4px 0;font-size:13px;color:#ff8f93;min-height:19px}
.profile-field{display:flex;flex-direction:column;gap:6px}
.profile-field span{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:${MUTED}}
.profile-field input{height:48px;padding:0 14px;background:rgba(247,247,243,.06);border:1px solid rgba(247,247,243,.3);border-radius:2px;color:${PAPER};font-size:16px;font-family:inherit;outline:none;transition:border-color 160ms ease}
.profile-field input::placeholder{color:#8e9196}
.profile-field input:focus{border-color:${COBALT};box-shadow:0 0 0 1px ${COBALT}}
.profile-field input.profile-code{font-family:var(--font-mono),ui-monospace,monospace;font-size:26px;letter-spacing:.42em;text-align:center;height:60px;padding-left:.42em}
.profile-primary{height:48px;border-radius:2px;background:${COBALT};color:#fff;font-family:var(--font-mono),ui-monospace,monospace;font-size:13px;letter-spacing:.08em;text-transform:uppercase;transition:opacity 160ms ease}
.profile-primary:hover{opacity:.9}
.profile-primary:disabled{opacity:.45}
.profile-links{display:flex;justify-content:space-between;gap:12px}
.profile-links button,.profile-foot button{font-family:var(--font-mono),ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${MUTED};text-decoration:underline;text-underline-offset:4px;transition:color 160ms ease}
.profile-links button:hover,.profile-foot button:hover{color:${PAPER}}
.profile-tabs{display:flex;gap:22px;padding:0 28px;border-bottom:1px solid rgba(247,247,243,.14)}
.profile-tabs button{white-space:nowrap;padding:10px 0 11px;margin-bottom:-1px;border-bottom:2px solid transparent;font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${MUTED};transition:color 160ms ease}
.profile-tabs button:hover{color:${PAPER}}
.profile-tabs button[aria-selected="true"]{color:${PAPER};border-bottom-color:${COBALT}}
.profile-tabs + .profile-body{padding-top:20px;padding-bottom:20px;min-height:292px}
.profile-cards{display:flex;flex-direction:column;gap:12px}
.profile-card{padding:16px 18px;background:rgba(247,247,243,.05);border:1px solid rgba(247,247,243,.1);border-radius:2px}
.profile-figure{margin:6px 0 10px;font-family:var(--font-display),Anton,Impact,sans-serif;font-size:46px;line-height:1;display:flex;align-items:baseline;gap:4px}
.profile-figure span{font-size:22px;color:${COBALT};margin-right:6px}
.profile-figure i{font-style:normal;color:#8e9196;margin-right:8px;font-size:28px}
.profile-facts{display:flex;gap:28px;margin:0}
.profile-facts dt{font-family:var(--font-mono),ui-monospace,monospace;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:${MUTED}}
.profile-facts dd{margin:2px 0 0;font-family:var(--font-mono),ui-monospace,monospace;font-size:16px}
.profile-empty{margin:0;padding:24px 0;color:${MUTED};font-size:14px}
.profile-orders{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.profile-orders li{padding:12px 0;border-bottom:1px dashed rgba(247,247,243,.2)}
.profile-orders li:first-child{padding-top:0}
.profile-orders li:last-child{border-bottom:0}
.profile-order-head{display:grid;grid-template-columns:1fr auto 56px;gap:14px;font-family:var(--font-mono),ui-monospace,monospace;font-size:13px}
.profile-order-head span:nth-child(2){color:${MUTED}}
.profile-order-head span:last-child{text-align:right}
.profile-order-line{margin:3px 0 0;font-size:13.5px;color:#c8cacf}
.profile-board{list-style:none;margin:10px 0 0;padding:0;font-family:var(--font-mono),ui-monospace,monospace;font-size:13px}
.profile-board li{display:grid;grid-template-columns:26px 1fr auto;gap:8px;padding:5px 6px;margin:0 -6px}
.profile-board li span:first-child{color:#8e9196}
.profile-board li:first-child span:first-child{color:${COBALT}}
.profile-board li[data-me]{background:rgba(22,93,250,.2)}
.profile-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 28px 18px;border-top:1px solid rgba(247,247,243,.14)}
.profile-actions{display:flex;gap:10px;margin-top:16px}
.profile-actions button{flex:1;height:44px}
.profile-secondary{height:48px;padding:0 16px;border-radius:2px;border:1px solid rgba(247,247,243,.45);color:${PAPER};white-space:nowrap;
  font-family:var(--font-mono),ui-monospace,monospace;font-size:12px;letter-spacing:.08em;text-transform:uppercase;transition:border-color 160ms ease,opacity 160ms ease}
.profile-secondary:hover:not(:disabled){border-color:${PAPER}}
.profile-secondary:disabled{opacity:.4}
.profile-secondary.profile-danger{color:#ff8f93;border-color:rgba(255,143,147,.5)}
.profile-secondary.profile-danger:hover{border-color:#ff8f93}
.profile-settings{display:flex;flex-direction:column}
.profile-setting{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:18px 0;border-bottom:1px solid rgba(247,247,243,.14)}
.profile-setting:first-child{padding-top:0}
.profile-setting:last-child{border-bottom:0;padding-bottom:0}
.profile-setting-value{margin:-4px 0 0;font-family:var(--font-mono),ui-monospace,monospace;font-size:14px;overflow-wrap:anywhere}
.profile-setting .profile-problem{margin:0}
.profile-inline{display:flex;gap:10px;width:100%}
.profile-inline .profile-field{flex:1;min-width:0}
.profile-field input.profile-code-small{font-family:var(--font-mono),ui-monospace,monospace;letter-spacing:.3em}
.profile-foot .profile-small{text-align:right}
@media (max-width: 767px){
  .profile{padding:72px 12px 16px}
  .profile-body,.profile-head{padding-left:20px;padding-right:20px}
  .profile-tabs,.profile-foot{padding-left:20px;padding-right:20px}
  .profile-tabs{gap:0;justify-content:space-between}
  .profile-tabs button{white-space:nowrap;font-size:11px;letter-spacing:.06em}
  .profile-actions button{padding:0 8px;font-size:11px;letter-spacing:.06em;white-space:nowrap}
  .profile-title{font-size:38px}
  .profile-handle{font-size:min(46px,10.5vw)}
}
@media (prefers-reduced-motion: reduce){.profile-panel,.profile-scrim{transition:none}}
`}</style>
    </div>
  );
}
