function FeatureCard({ phase, title, description }) {
  return (
    <article className="flex flex-col rounded-xl border border-stadium-700/80 bg-stadium-900/70 p-5 transition hover:border-pitch-500/40">
      <span className="mb-3 w-fit rounded-md border border-stadium-700 bg-stadium-800 px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider text-pitch-400">
        {phase}
      </span>
      <h3 className="font-display text-base font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
    </article>
  );
}

export default FeatureCard;
