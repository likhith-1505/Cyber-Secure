function PagePlaceholder({ title, description }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-8">
      <div className="mx-auto max-w-3xl text-center">
        <p className="mb-3 inline-flex rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.25em] text-violet-200">
          Coming Next
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-7 text-slate-300 md:text-base">
          {description}
        </p>
      </div>
    </section>
  )
}

export default PagePlaceholder
