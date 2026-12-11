"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { SpiderMark } from "@/components/ui/spider-mark";
import { WebArt } from "@/components/ui/web-art";
import { Toast } from "@/components/ui/toast";
import { PackCards } from "@/features/account/components/pack-cards";
import { useBalance } from "@/features/account/hooks";
import { getUserId, stashDraft } from "@/features/chat/session";

/* The landing page — all seven sections of screen 01. A question typed here
   rides along to /chat as a draft; nothing is spent from this page. */
export function LandingScreen() {
  return (
    <main className="landing">
      <Hero />
      <WhySection />
      <ExperienceSection />
      <HowSection />
      <PacksSection />
      <BehindSection />
      <ClosingSection />
      <footer className="footer">
        <Brand />
        <span className="muted">Pay-per-thought AI</span>
        <Link href="/admin" className="muted">
          Operator console ↗
        </Link>
      </footer>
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

  function submit() {
    const q = taRef.current?.value.trim();
    if (!q) return;
    stashDraft(q);
    router.push("/chat");
  }

  return (
    <form
      className="composer"
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <textarea ref={taRef} rows={2} placeholder="Ask Araknet anything…" aria-label="Your question" />
      <div className="composerfoot">
        <span className="muted text-[12px]">Your curiosity, your pace.</span>
        <button className="send" type="submit" aria-label="Send question">
          <Send />
        </button>
      </div>
    </form>
  );
}

function Hero() {
  return (
    <section className="hero">
      <div className="heroart" aria-hidden="true" />
      <nav className="nav">
        <Brand />
        <div className="navlinks">
          <a href="#experience">EXPERIENCE</a>
          <a href="#how">HOW IT WORKS</a>
          <a href="#packs">ANSWER PACKS</a>
        </div>
        <Link className="btn navcta" href="/chat">
          Start asking ↗
        </Link>
      </nav>
      <div className="hero-content">
        <div className="tiny">✳ &nbsp; A new way to think</div>
        <h1>
          Intelligence
          <br />
          without
          <br />
          <em>commitment.</em>
        </h1>
        <p>Ask anything. Get an answer. Use AI on your own terms — no monthly subscription.</p>
        <Link href="/chat" className="btn">
          Start asking ↗
        </Link>{" "}
        &nbsp;{" "}
        <a href="#experience" className="herolink">
          Meet Araknet ↓
        </a>
      </div>
      <div className="hero-foot">
        <span>Ask anything &nbsp; · &nbsp; Pay per thought</span>
        <span>01 / 07</span>
      </div>
    </section>
  );
}

function WhySection() {
  return (
    <section className="section split">
      <div>
        <div className="tiny">02 / A different way</div>
        <h2>
          Why pay for what
          <br />
          you <em>don&rsquo;t use?</em>
        </h2>
        <p>
          Curiosity doesn&rsquo;t follow a billing cycle. Araknet gives you prepaid answers to use
          whenever inspiration strikes.
        </p>
      </div>
      <div className="contrast">
        <div className="muted">
          Monthly commitments <span className="float-right">—</span>
        </div>
        <div className="muted">
          Account tiers <span className="float-right">—</span>
        </div>
        <div>
          <b>Answers, on your terms.</b> <span className="float-right okmark">✓</span>
        </div>
      </div>
    </section>
  );
}

function DemoBalance() {
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data } = useBalance(userId);
  return <span className="tiny">{data?.answersLeft ?? "…"} answers left</span>;
}

function ExperienceSection() {
  return (
    <section className="section split" id="experience">
      <div>
        <div className="tiny">03 / The experience</div>
        <h2>
          Curiosity has
          <br />a <em>new home.</em>
        </h2>
        <p>From quick questions to complex ideas, Araknet makes thinking feel effortless.</p>
        <Link href="/chat" className="btn mt-[25px]">
          Explore the workspace ↗
        </Link>
      </div>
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
            Start small. Define the problem, create a simple version of your idea, and learn from the
            people who use it.
          </p>
        </div>
        <LandingComposer />
      </div>
    </section>
  );
}

const STEPS = [
  ["01", "Get answers", "Choose a prepaid pack that suits you."],
  ["02", "Ask anything", "Open a conversation and follow your curiosity."],
  ["03", "Keep exploring", "Use your remaining answers whenever you need them."],
] as const;

function HowSection() {
  return (
    <section className="section" id="how">
      <div className="tiny">04 / Made simple</div>
      <h2>
        Ask. Answer. <em>Repeat.</em>
      </h2>
      <div className="steps">
        {STEPS.map(([n, h, p]) => (
          <div className="step" key={n}>
            <span className="n">{n}</span>
            <h3>{h}</h3>
            <p>{p}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function PacksSection() {
  return (
    <section className="section" id="packs">
      <div className="tiny">05 / Your pace</div>
      <h2>
        Your curiosity.
        <br />
        <em>Your budget.</em>
      </h2>
      <p>One experience. Different pack sizes. No recurring payment.</p>
      <PackCards />
      <p className="mt-[18px] text-[12px]">demo: fiat payment simulated</p>
    </section>
  );
}

function BehindSection() {
  return (
    <section className="section split">
      <div className="webart">
        <WebArt />
      </div>
      <div>
        <div className="tiny">06 / Behind the experience</div>
        <h2>
          Complex underneath.
          <br />
          <em>Simple by nature.</em>
        </h2>
        <p>
          Every successful answer is backed by a receipt. If something fails, your answer balance stays
          intact.
        </p>
        <Link className="prooflink mt-6 inline-block" href="/receipts">
          Explore the technical demo ↗
        </Link>
      </div>
    </section>
  );
}

function ClosingSection() {
  return (
    <section className="section closing">
      <div className="tiny">07 / Your next thought</div>
      <h2>
        What&rsquo;s on your <em>mind?</em>
      </h2>
      <p>There&rsquo;s no better place to begin than with a question.</p>
      <LandingComposer />
    </section>
  );
}
