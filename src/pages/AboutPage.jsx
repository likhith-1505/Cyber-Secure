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
import { useEffect, useState } from 'react'
import { fetchAbout } from '../services/api'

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
  const [about, setAbout] = useState({
    badgeText: 'Smart Home Security Platform',
    heroTitle: 'Cyber-Secure Smart Home Intrusion Detection System',
    heroDescription:
      'Cyber-Secure is a modern smart home security platform designed to unify intrusion detection, operational monitoring, and actionable analytics in one dependable control layer. It delivers security intelligence that is both technically strong and easy for operators to use in real time.',
    shortOverview:
      'This project is focused on proactive smart home defense. It connects devices, monitors threat signals, and presents clear security insights through a product-grade dashboard experience.',
    problemStatement:
      'Most home security systems are either too fragmented or too reactive. Device logs, alerts, and camera signals often live in separate tools, which delays investigation and weakens response quality during active incidents.',
    keyFeatures: [
      'Unified dashboard for security posture, device health, and alert workflows.',
      'Structured event logs for traceability and rapid incident review.',
      'Analytics layer for threat trends, anomaly visibility, and targeted zone analysis.',
      'Monitoring layer for platform reliability, uptime, and service health insights.',
      'Integration-ready architecture for telemetry pipelines and alert distribution.',
    ],
    architectureSummary:
      'The system follows a layered model: smart devices and gateway components emit telemetry, the platform normalizes and indexes security events, and the frontend provides operational and analytical surfaces for human decision-making.',
    technologyStack: [
      'Frontend: React + Vite + Tailwind CSS',
      'Navigation and UX flow: React Router',
      'Visualization: Recharts',
      'Icons and UI semantics: Lucide React',
      'Observability support: Elasticsearch + Kibana',
    ],
    elasticsearchKibanaRole:
      'Elasticsearch acts as the event indexing and retrieval backbone, enabling fast search across high-volume security telemetry. Kibana complements this with analytical visibility, supporting monitoring, anomaly interpretation, and incident investigation.',
    futureScope: [
      'AI-assisted incident prioritization and false-positive reduction.',
      'Advanced behavior profiling for device-specific anomaly scoring.',
      'SIEM/webhook integrations for enterprise-grade incident routing.',
      'Role-based controls, audit hardening, and multi-site support.',
    ],
    whyThisSystemMatters:
      'Homes are increasingly connected, and that connectivity expands the attack surface. Cyber-Secure matters because it transforms scattered security signals into clear, operational intelligence that helps teams respond faster, reduce risk, and protect people and property with confidence.',
    teamMembers: ['Likhith Kumar B', 'Sumita M', 'Sohan Roy', 'SuryaPrakash'],
  })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  function normalizeAbout(data) {
    return {
      badgeText: data.badge_text,
      heroTitle: data.hero_title,
      heroDescription: data.hero_description,
      shortOverview: data.short_overview,
      problemStatement: data.problem_statement,
      keyFeatures: data.features || [],
      architectureSummary: data.architecture_summary,
      technologyStack: data.technology_stack || [],
      elasticsearchKibanaRole: data.elasticsearch_kibana_role,
      futureScope: data.future_scope || [],
      whyThisSystemMatters: data.why_this_system_matters,
      teamMembers: data.team_members || [],
    }
  }

  const loadAbout = async () => {
    setIsLoading(true)
    setError('')

    try {
      const payload = await fetchAbout()
      setAbout((prev) => ({ ...prev, ...normalizeAbout(payload) }))
    } catch (_err) {
      setError('Unable to load about content. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadAbout()
  }, [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="space-y-4 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-violet-500" />
          <p className="text-slate-400">Loading about content...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="text-sm text-red-200">{error}</p>
        <button
          type="button"
          onClick={loadAbout}
          className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-8">
        <p className="mb-3 inline-flex rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-violet-200">
          {about.badgeText}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
          {about.heroTitle}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
          {about.heroDescription}
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Short Overview" icon={LayoutGrid}>
          <p>{about.shortOverview}</p>
        </SectionCard>

        <SectionCard title="Problem Statement" icon={Flag}>
          <p>{about.problemStatement}</p>
        </SectionCard>

        <SectionCard title="Key Features" icon={ShieldCheck}>
          <ul className="space-y-1">
            {about.keyFeatures.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Architecture Summary" icon={Blocks}>
          <p>{about.architectureSummary}</p>
        </SectionCard>

        <SectionCard title="Technology Stack" icon={Layers}>
          <ul className="space-y-1">
            {about.technologyStack.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Role of Elasticsearch + Kibana" icon={Database}>
          <p>{about.elasticsearchKibanaRole}</p>
        </SectionCard>

        <SectionCard title="Future Scope" icon={Rocket}>
          <ul className="space-y-1">
            {about.futureScope.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Why This System Matters" icon={Eye}>
          <p>{about.whyThisSystemMatters}</p>
        </SectionCard>
      </div>

      <SectionCard title="Team Members" icon={Users}>
        <ul className="space-y-1 text-slate-200">
          {about.teamMembers.map((member) => (
            <li key={member}>{member}</li>
          ))}
        </ul>
      </SectionCard>
    </div>
  )
}

export default AboutPage
