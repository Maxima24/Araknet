"use client";

import { useEffect, type RefObject } from "react";

/* Zero-dependency motion helpers. Everything is transform/opacity only,
   driven by IntersectionObserver or one rAF-throttled passive scroll
   listener, and every effect collapses to a static layout under
   prefers-reduced-motion. */

const reduced = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Reveal every .rev element inside root as it enters the viewport.
   Per-element stagger comes from an inline --rd transition delay. */
export function useReveals(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(".rev"));
    if (reduced() || !("IntersectionObserver" in window)) return; // everything stays visible
    root.classList.add("motion"); // arm the hidden state only now that JS will reveal it
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add("inview");
            io.unobserve(en.target);
          }
        }
      },
      { threshold: 0.16, rootMargin: "0px 0px -7% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ref]);
}

/* The spider-silk thread draws itself as the steps scroll into view. */
export function useSilk(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced() || !("IntersectionObserver" in window)) return; // thread fully drawn
    el.style.setProperty("--silk", "0");
    const io = new IntersectionObserver(
      ([en]) => {
        el.style.setProperty("--silk", String(Math.min(1, en.intersectionRatio * 1.2)));
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

/* Hero depth layers (≤24px drift) + glass nav once the hero is left behind. */
export function useHeroMotion(
  heroRef: RefObject<HTMLElement | null>,
  navRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const hero = heroRef.current;
    const still = reduced();
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        navRef.current?.classList.toggle("scrolled", window.scrollY > 90);
        if (hero && !still) {
          const y = Math.min(window.scrollY, window.innerHeight);
          hero.style.setProperty("--par1", (y * 0.026).toFixed(1) + "px");
          hero.style.setProperty("--par2", (y * -0.016).toFixed(1) + "px");
          hero.style.setProperty("--par3", (y * 0.012).toFixed(1) + "px");
        }
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [heroRef, navRef]);
}

/* Which numbered landing scene currently holds the center of the screen. */
export function useSectionCounter(ref: RefObject<HTMLElement | null>, onSection: (n: number) => void) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-sec]"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) onSection(Number((en.target as HTMLElement).dataset.sec) || 1);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ref, onSection]);
}
