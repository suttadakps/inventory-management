"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";

type AnimationType =
  | "fade-up"
  | "slide-left"
  | "slide-right"
  | "scale-up"
  | "stagger-up";

const VARIANTS: Record<AnimationType, gsap.TweenVars> = {
  "fade-up": { y: 50, opacity: 0 },
  "slide-left": { x: -70, opacity: 0 },
  "slide-right": { x: 70, opacity: 0 },
  "scale-up": { scale: 0.9, opacity: 0 },
  "stagger-up": { y: 40, opacity: 0 },
};

export function Reveal({
  children,
  animation = "fade-up",
  stagger = false,
  className,
}: {
  children: ReactNode;
  animation?: AnimationType;
  stagger?: boolean;
  /** @deprecated reveals are always play-once now; kept so existing call sites don't need to change. */
  persist?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Plain IntersectionObserver instead of GSAP ScrollTrigger: it watches
  // viewport intersection directly and doesn't depend on any scroll
  // library reporting position correctly. Reveal is play-once and
  // permanent — an earlier version re-hid content when the observer's
  // (possibly delayed) "not intersecting" callback arrived after a
  // reveal had already happened, which could leave sections stuck
  // invisible forever with nothing left to trigger them again.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const targets: gsap.TweenTarget = stagger ? Array.from(el.children) : el;
    const hiddenVars = VARIANTS[animation];
    let played = false;

    gsap.set(targets, hiddenVars);

    function play(animate: boolean) {
      if (played) return;
      played = true;
      observer.disconnect();
      window.clearTimeout(failsafe);
      if (animate) {
        gsap.to(targets, {
          x: 0,
          y: 0,
          scale: 1,
          opacity: 1,
          duration: animation === "scale-up" ? 1.0 : 0.9,
          ease: "power3.out",
          stagger: stagger ? 0.12 : 0,
          overwrite: true,
        });
      } else {
        // Failsafe path: apply instantly (gsap.set, not an animated tween)
        // so it can't itself be blocked by a paused ticker/rAF.
        gsap.set(targets, { x: 0, y: 0, scale: 1, opacity: 1 });
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) play(true);
      },
      { threshold: 0.1, rootMargin: "0px 0px -5% 0px" }
    );
    observer.observe(el);

    // Content must never stay invisible indefinitely, no matter what
    // environmental quirk keeps the normal reveal from firing.
    const failsafe = window.setTimeout(() => play(false), 2500);

    return () => {
      observer.disconnect();
      window.clearTimeout(failsafe);
    };
  }, [animation, stagger]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
