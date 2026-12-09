"use client";

import { useTranslation } from "@/lib/marketing/translations";
import { Reveal } from "@/components/marketing/Reveal";

export function ReferHero() {
  const t = useTranslation();

  return (
    <Reveal animation="fade-up">
      <p className="text-body-sm font-medium uppercase tracking-[0.2em] text-accent-600">
        {t.refer.eyebrow}
      </p>
      <h1 className="mt-3 text-h1 font-bold text-text-primary sm:text-[32px]">
        {t.refer.title}
      </h1>
      <p className="mt-5 max-w-xl text-body text-text-secondary">
        {t.refer.body}
      </p>
      <div className="mt-8 rounded-2xl border border-accent-600/40 bg-accent-600/10 p-6">
        <p className="text-h2 font-bold text-accent-600">{t.refer.rewardTitle}</p>
        <p className="mt-2 text-body text-text-secondary">{t.refer.rewardBody}</p>
        <ol className="mt-5 space-y-3">
          {t.refer.steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-body text-text-primary">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-600 text-body-sm font-bold text-white">
                {index + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </Reveal>
  );
}
