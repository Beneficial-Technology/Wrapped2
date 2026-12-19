import { COPY } from "@/lib/copy";

export function Premise() {
  return (
    <section aria-labelledby="premise-title" className="relative px-4 py-24 sm:px-8 sm:py-40">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid md:col-span-3">{"// 01 · Premise"}</p>
        <div className="md:col-span-9">
          <h2 id="premise-title" className="text-balance font-display text-2xl leading-[1.25] sm:text-4xl lg:text-5xl">
            One surveillance slideshow just wasn&apos;t enough.
          </h2>
          <p className="mt-8 max-w-3xl text-lg leading-relaxed text-bone/70 sm:text-xl">{COPY.premise}</p>
          <dl className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-bone/10 bg-bone/10 sm:grid-cols-4">
            {[
              ["06", "platforms combined"],
              ["07", "slides of telemetry"],
              ["03", "poster formats"],
              ["00", "emails requested"],
            ].map(([v, k]) => (
              <div key={k} className="bg-void p-5 sm:p-6">
                <dt className="sr-only">{k}</dt>
                <dd>
                  <span className="tnum block font-display text-3xl text-bone sm:text-4xl">{v}</span>
                  <span className="mt-2 block font-mono text-[10px] uppercase tracking-[0.2em] text-bone/50">{k}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
