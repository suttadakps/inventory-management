"use client";

import Image from "next/image";

import { CLIENTS } from "@/lib/marketing/clients";
import { useTranslation } from "@/lib/marketing/translations";
import { Reveal } from "@/components/marketing/Reveal";

/**
 * The logo wall. Entries with artwork render the real mark; entries without
 * render a typographic wordmark in the same cell, so the grid stays even
 * whether we have one logo file or all of them.
 */
export function ClientWall() {
  const t = useTranslation();

  return (
    <section id="clients" className="border-y border-border/60 bg-surface py-20">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal animation="fade-up" className="max-w-2xl">
          <p className="text-body-sm font-medium uppercase tracking-[0.2em] text-accent-600">
            {t.clients.eyebrow}
          </p>
          <h2 className="mt-3 text-h1 font-bold text-text-primary sm:text-[32px]">
            {t.clients.title}
          </h2>
          <p className="mt-5 text-body text-text-secondary">{t.clients.body}</p>
        </Reveal>

        <Reveal
          animation="stagger-up"
          stagger
          className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3 lg:grid-cols-4"
        >
          {CLIENTS.map((client) => (
            <div
              key={client.slug}
              title={`${client.name} — ${client.scope}`}
              className="group flex h-24 items-center justify-center bg-surface px-5 transition-colors duration-300 hover:bg-primary-100 sm:h-28"
            >
              {client.logo ? (
                <Image
                  src={client.logo}
                  alt={client.name}
                  width={200}
                  height={64}
                  className="max-h-10 w-auto opacity-60 grayscale transition duration-300 group-hover:opacity-100 group-hover:grayscale-0 sm:max-h-12"
                />
              ) : (
                <span className="text-center text-body-sm font-semibold uppercase leading-tight tracking-[0.12em] text-text-secondary transition-colors duration-300 group-hover:text-primary-600">
                  {client.name}
                </span>
              )}
            </div>
          ))}
        </Reveal>

        <p className="mt-6 text-caption text-text-disabled">{t.clients.note}</p>
      </div>
    </section>
  );
}
