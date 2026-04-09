import {
  Blocks,
  BrainCircuit,
  Database,
  Eye,
  Flag,
  Layers,
  LayoutGrid,
  Rocket,
  ShieldCheck,
  Users,
} from 'lucide-react'

function SectionCard({ title, icon: Icon, children }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-2.5 text-violet-300">
          <Icon size={16} />
        </span>
        <h2 className="text-base font-semibold text-slate-100">{title}</h2>
      </div>
      <div className="space-y-3 text-sm leading-7 text-slate-300">{children}</div>
    </section>
  )
}

function AboutPage() {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-8">
        <p className="mb-3 inline-flex rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-violet-200">
          Smart Home Security Platform
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
          Cyber-Secure Smart Home Intrusion Detection System
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
          Cyber-Secure is a modern smart home security platform designed to unify intrusion
          detection, operational monitoring, and actionable analytics in one dependable control
          layer. It delivers security intelligence that is both technically strong and easy for
          operators to use in real time.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Short Overview" icon={LayoutGrid}>
          <p>
            This project is focused on proactive smart home defense. It connects devices,
            monitors threat signals, and presents clear security insights through a product-grade
            dashboard experience.
          </p>
        </SectionCard>

        <SectionCard title="Problem Statement" icon={Flag}>
          <p>
            Most home security systems are either too fragmented or too reactive. Device logs,
            alerts, and camera signals often live in separate tools, which delays investigation and
            weakens response quality during active incidents.
          </p>
        </SectionCard>

        <SectionCard title="Key Features" icon={ShieldCheck}>
          <ul className="space-y-1">
            <li>Unified dashboard for security posture, device health, and alert workflows.</li>
            <li>Structured event logs for traceability and rapid incident review.</li>
            <li>Analytics layer for threat trends, anomaly visibility, and targeted zone analysis.</li>
            <li>Monitoring layer for platform reliability, uptime, and service health insights.</li>
            <li>Integration-ready architecture for telemetry pipelines and alert distribution.</li>
          </ul>
        </SectionCard>

        <SectionCard title="Architecture Summary" icon={Blocks}>
          <p>
            The system follows a layered model: smart devices and gateway components emit
            telemetry, the platform normalizes and indexes security events, and the frontend
            provides operational and analytical surfaces for human decision-making.
          </p>
        </SectionCard>

        <SectionCard title="Technology Stack" icon={Layers}>
          <ul className="space-y-1">
            <li>Frontend: React + Vite + Tailwind CSS</li>
            <li>Navigation and UX flow: React Router</li>
            <li>Visualization: Recharts</li>
            <li>Icons and UI semantics: Lucide React</li>
            <li>Observability support: Elasticsearch + Kibana</li>
          </ul>
        </SectionCard>

        <SectionCard title="Role of Elasticsearch + Kibana" icon={Database}>
          <p>
            Elasticsearch acts as the event indexing and retrieval backbone, enabling fast search
            across high-volume security telemetry. Kibana complements this with analytical
            visibility, supporting monitoring, anomaly interpretation, and incident investigation.
          </p>
        </SectionCard>

        <SectionCard title="Future Scope" icon={Rocket}>
          <ul className="space-y-1">
            <li>AI-assisted incident prioritization and false-positive reduction.</li>
            <li>Advanced behavior profiling for device-specific anomaly scoring.</li>
            <li>SIEM/webhook integrations for enterprise-grade incident routing.</li>
            <li>Role-based controls, audit hardening, and multi-site support.</li>
          </ul>
        </SectionCard>

        <SectionCard title="Why This System Matters" icon={Eye}>
          <p>
            Homes are increasingly connected, and that connectivity expands the attack surface.
            Cyber-Secure matters because it transforms scattered security signals into clear,
            operational intelligence that helps teams respond faster, reduce risk, and protect
            people and property with confidence.
          </p>
        </SectionCard>
      </div>

      <SectionCard title="Team Members" icon={Users}>
        <ul className="space-y-1 text-slate-200">
          <li>Likhith Kumar B</li>
          <li>Sumita M</li>
          <li>Sohan Roy</li>
          <li>SuryaPrakash</li>
        </ul>
      </SectionCard>
    </div>
  )
}

export default AboutPage
