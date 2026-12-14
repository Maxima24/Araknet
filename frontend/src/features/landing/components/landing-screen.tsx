"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { SpiderMark } from "@/components/ui/spider-mark";
import { WebArt } from "@/components/ui/web-art";
import { Cobweb, SilkDivider, WebBg } from "@/components/ui/web-bg";
import { cn } from "@/utils/cn";
import { Toast } from "@/components/ui/toast";
import { useHeroMotion, useReveals, useSectionCounter, useSilk } from "@/components/ui/motion";
import { PackCards } from "@/features/account/components/pack-cards";
import { useBalance, useStarterAnswers } from "@/features/account/hooks";
import { useReferral } from "@/features/account/referral";
import { getUserId, stashDraft } from "@/features/chat/session";

/* The landing page — seven numbered scenes. A question typed here rides
   along to /chat as a draft; nothing is spent from this page. */
export function LandingScreen() {
  const rootRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [sec, setSec] = useState(1);

  useReveals(rootRef);
  useHeroMotion(heroRef, navRef);
  useSectionCounter(
    rootRef,
    useCallback((n: number) => setSec(n), []),
  );

  return (
    <main className="landing" ref={rootRef}>
      <nav className="nav" ref={navRef}>
        <Brand />
        {/* the links hang from a silk strand; the dew node marks where you are */}
        <div className="navlinks">
          <svg className="navthread" viewBox="0 0 600 24" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 5 C 140 15, 330 9, 600 3.5" vectorEffect="non-scaling-stroke" />
            <line x1="100" y1="9.6" x2="100" y2="18" vectorEffect="non-scaling-stroke" />
            <line x1="300" y1="10.6" x2="300" y2="20" vectorEffect="non-scaling-stroke" />
            <line x1="500" y1="6.4" x2="500" y2="17" vectorEffect="non-scaling-stroke" />
          </svg>
          <a href="#experience" className={cn(sec === 3 && "on")}>
            EXPERIENCE
          </a>
          <a href="#how" className={cn(sec === 4 && "on")}>
            HOW IT WORKS
          </a>
          <a href="#packs" className={cn(sec === 5 && "on")}>
            ANSWER PACKS
          </a>
        </div>
        <Link className="btn navcta" href="/chat">
          Start asking ↗
        </Link>
      </nav>
      <Hero heroRef={heroRef} />
      <WhySection />
      <ExperienceSection />
      <HowSection />
      <PacksSection />
      <BehindSection />
      <ClosingSection />
      <footer className="footer">
        <Brand />
        <span className="muted">Top AI, by the answer.</span>
        <span className="footlinks">
          <Link href="/status" className="muted">
            Live status ↗
          </Link>
          <Link href="/admin" className="muted">
            Operator console ↗
          </Link>
        </span>
      </footer>
      <div className="pagecount" aria-hidden="true">
        <b>{String(sec).padStart(2, "0")}</b> / 07
      </div>
      <Toast />
    </main>
  );
}

function Brand() {
  return (
    <Link className="brand" href="/">
      <SpiderMark />
      <span>Araknet</span>
    </Link>
  );
}

/* A landing composer: hands the question to /chat as a draft, never auto-sends. */
function LandingComposer() {
  const router = useRouter();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [hasText, setHasText] = useState(false);

  function submit() {
    const q = taRef.current?.value.trim();
    if (!q) return;
    stashDraft(q);
    router.push("/chat");
  }

  return (
    <form
      className="composer"
      data-hastext={hasText}
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <textarea
        ref={taRef}
        rows={2}
        placeholder="Ask Araknet anything…"
        aria-label="Your question"
        onInput={() => setHasText(Boolean(taRef.current?.value.trim()))}
      />
      <div className="composerfoot">
        <span className="muted text-[12px]">Your curiosity, your pace.</span>
        <button className="send" type="submit" aria-label="Send question">
          <Send />
        </button>
      </div>
    </form>
  );
}

function Hero({ heroRef }: { heroRef: React.RefObject<HTMLElement | null> }) {
  return (
    <section className="hero" data-sec="1" ref={heroRef}>
      <div className="heroart" aria-hidden="true" />
      <div className="hero-content">
        <div className="tiny">✳ &nbsp; No subscription · No card · No crypto</div>
        <h1>
          Top AI,
          <br />
          by the
          <br />
          <em>answer.</em>
        </h1>
        <p>
          Use free AI every day. When an answer matters, buy just that one from a top model —
          Claude, GPT or Gemini.
        </p>
        <Link href="/chat" className="btn">
          Start asking ↗
        </Link>{" "}
        &nbsp;{" "}
        <a href="#experience" className="herolink">
          Meet Araknet ↓
        </a>
      </div>
      <div className="hero-foot">
        <span>Ask anything &nbsp; · &nbsp; One answer at a time</span>
      </div>
    </section>
  );
}

/* 02 — the manifesto spread */
function WhySection() {
  return (
    <section className="section" id="why" data-sec="2">
      <SilkDivider seed={2} />
      <Cobweb corner="tl" variant={0} />
      <div className="manifesto">
        <div>
          <div className="tiny rev">02 / No subscription · no account gymnastics</div>
          <h2 className="rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
            You asked <em>eleven questions</em>
            <br />
            last month.
          </h2>
          <p className="rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
            Or three. Or forty — the honest answer is you don&rsquo;t know in advance, and a
            subscription makes you pay as if you did. Araknet keeps answers ready for the weeks you
            wonder, and costs nothing in the weeks you don&rsquo;t.
          </p>
        </div>
        <div className="mnotes">
          <div className="mnote rev" style={{ "--rd": "240ms" } as React.CSSProperties}>
            <span className="mn">No. 01</span>
            <p className="muted">The subscription is priced for someone who isn&rsquo;t you.</p>
            <span className="dash">—</span>
          </div>
          <div className="mnote rev" style={{ "--rd": "330ms" } as React.CSSProperties}>
            <span className="mn">No. 02</span>
            <p className="muted">Your curiosity is bursty. Your billing shouldn&rsquo;t be.</p>
            <span className="dash">—</span>
          </div>
          <div className="mnote rev" style={{ "--rd": "420ms" } as React.CSSProperties}>
            <span className="mn">No. 03</span>
            <p>
              <b>Walk away whenever. Your answers keep.</b>
            </p>
            <span className="okmark">✓</span>
          </div>
        </div>
      </div>
      <div className="microtag">Araknet · 2026</div>
      <div className="secnum">02 / 07</div>
    </section>
  );
}

function DemoBalance() {
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data } = useBalance(userId);
  useStarterAnswers(userId);
  useReferral(userId);
  return <span className="tiny">{data?.answersLeft ?? "…"} answers left</span>;
}

/* 03 — the live vignette: the real product, miniature, on a web backdrop */
function ExperienceSection() {
  return (
    <section className="section split" id="experience" data-sec="3">
      <SilkDivider seed={3} />
      <div>
        <div className="tiny rev">03 / The experience</div>
        <h2 className="rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
          Curiosity has
          <br />a <em>new home.</em>
        </h2>
        <p className="rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
          From quick questions to complex ideas, Araknet makes thinking feel effortless.
        </p>
        <Link href="/chat" className="btn mt-[25px] rev" style={{ "--rd": "260ms" } as React.CSSProperties}>
          Explore the workspace ↗
        </Link>
      </div>
      <div className="vignette rev" style={{ "--rd": "200ms" } as React.CSSProperties}>
        <WebBg />
        <div className="demo">
          <div className="flex items-center justify-between">
            <span className="brand">
              <SpiderMark /> Araknet
            </span>
            <DemoBalance />
          </div>
          <div className="userq">How do I make a great idea real?</div>
          <div className="demo-answer">
            <p>
              Start small. Define the problem, create a simple version of your idea, and learn from
              the people who use it.
            </p>
          </div>
          <LandingComposer />
        </div>
      </div>
      <div className="microtag">Top AI, by the answer</div>
      <div className="secnum">03 / 07</div>
    </section>
  );
}

const STEPS = [
  ["1", "Get answers", "Choose a prepaid pack that suits you."],
  ["2", "Ask anything", "Open a conversation and follow your curiosity."],
  ["3", "Keep exploring", "The rest wait for you — next week, next year, they keep."],
] as const;

/* 04 — three steps hanging on one thread of silk */
function HowSection() {
  const threadRef = useRef<HTMLDivElement>(null);
  useSilk(threadRef);
  return (
    <section className="section" id="how" data-sec="4">
      <SilkDivider seed={4} />
      <Cobweb corner="tr" variant={1} />
      <div className="tiny rev">04 / Made simple</div>
      <h2 className="rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
        Ask. Answer. <em>Repeat.</em>
      </h2>
      <div className="threadsteps" ref={threadRef}>
        <div className="silk" aria-hidden="true" />
        {STEPS.map(([n, h, p], i) => (
          <div className="tstep rev" key={n} style={{ "--rd": `${120 + i * 110}ms` } as React.CSSProperties}>
            <span className="node">{n}</span>
            <h3>{h}</h3>
            <p>{p}</p>
          </div>
        ))}
      </div>
      <div className="microtag">Nothing to cancel</div>
      <div className="secnum">04 / 07</div>
    </section>
  );
}

/* 05 — the monoliths */
function PacksSection() {
  return (
    <section className="section" id="packs" data-sec="5">
      <SilkDivider seed={5} />
      <div className="tiny rev">05 / Your pace</div>
      <h2 className="rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
        Your curiosity.
        <br />
        <em>Your budget.</em>
      </h2>
      <p className="rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
        A pantry, not a plan: stock a coffee&rsquo;s worth of answers and draw on them whenever. No
        renewal. No tier. They&rsquo;re your answers; they wait.
      </p>
      <PackCards />
      <div className="microtag">No subscription</div>
      <div className="secnum">05 / 07</div>
    </section>
  );
}

/* 06 — the machinery, framed as art */
function BehindSection() {
  return (
    <section className="section behindscene" id="behind" data-sec="6">
      <SilkDivider seed={6} />
      <div className="webwrap" aria-hidden="true">
        <WebArt />
      </div>
      <div className="tiny rev">06 / Behind the experience</div>
      <h2 className="rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
        Complex underneath.
        <br />
        <em>Simple by nature.</em>
      </h2>
      <p className="rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
        Every successful answer is backed by a receipt. If something fails, your answer balance stays
        intact.
      </p>
      <Link
        className="prooflink mt-6 inline-block rev"
        style={{ "--rd": "260ms" } as React.CSSProperties}
        href="/receipts"
      >
        Explore the technical demo ↗
      </Link>
      <span className="caption rev" style={{ top: "17%", left: "9%", "--rd": "350ms" } as React.CSSProperties}>
        <i>⟡</i> Fiber payment channels
      </span>
      <span className="caption rev" style={{ top: "30%", right: "7%", "--rd": "470ms" } as React.CSSProperties}>
        <i>⟡</i> sha256(preimage) = payment hash
      </span>
      <span className="caption rev" style={{ bottom: "14%", left: "13%", "--rd": "590ms" } as React.CSSProperties}>
        <i>⟡</i> Ledger ⇌ node reconciliation
      </span>
      <div className="microtag">Araknet · 2026</div>
      <div className="secnum">06 / 07</div>
    </section>
  );
}

/* 07 — the closing scene: one spider, one question */
function ClosingSection() {
  return (
    <section className="section closingscene" id="closing" data-sec="7">
      <SilkDivider seed={7} />
      <Cobweb corner="tl" variant={2} />
      <div className="spider rev" aria-hidden="true" />
      <div className="tiny rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
        07 / Your next thought
      </div>
      <h2 className="rev" style={{ "--rd": "170ms" } as React.CSSProperties}>
        What&rsquo;s on your <em>mind?</em>
      </h2>
      <p className="rev" style={{ "--rd": "250ms" } as React.CSSProperties}>
        Nothing to cancel. Ask when it matters.
      </p>
      <div className="rev w-full flex justify-center" style={{ "--rd": "330ms" } as React.CSSProperties}>
        <LandingComposer />
      </div>
      <div className="microtag">Ask anything</div>
      <div className="secnum">07 / 07</div>
    </section>
  );
}
