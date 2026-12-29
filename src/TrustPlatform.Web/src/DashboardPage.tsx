import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Files,
  LoaderCircle,
  PenLine,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { HealthState, PageId } from '@/app/types'

const workflows: {
  title: string
  description: string
  action: string
  page: PageId
  icon: typeof PenLine
  iconClass: string
}[] = [
  {
    title: 'Sign a document',
    description: 'Create an Automatic CAdES or PAdES signature and download the signed result.',
    action: 'Open signing',
    page: 'signing',
    icon: PenLine,
    iconClass: 'bg-blue-50 text-blue-700',
  },
  {
    title: 'Validate a signature',
    description: 'Review a signature validation report for one supported document.',
    action: 'Open validation',
    page: 'validation',
    icon: FileCheck2,
    iconClass: 'bg-teal-50 text-teal-700',
  },
  {
    title: 'Explore certificates',
    description: 'Submit certificate list, detail, and chain queries using your identifiers.',
    action: 'Open certificates',
    page: 'certificates-list',
    icon: Files,
    iconClass: 'bg-violet-50 text-violet-700',
  },
]

export default function DashboardPage({
  health,
  onRetry,
  onNavigate,
}: {
  health: HealthState
  onRetry: () => void
  onNavigate: (page: PageId) => void
}) {
  const healthBadge = {
    loading: { label: 'Checking', variant: 'secondary' as const },
    success: { label: 'Available', variant: 'success' as const },
    error: { label: 'Unavailable', variant: 'destructive' as const },
  }[health.status]

  return (
    <div className="space-y-9">
      <section
        aria-labelledby="overview-heading"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#123c5d] via-[#174e78] to-[#1b6876] px-6 py-8 text-white shadow-lg shadow-slate-900/10 sm:px-9 sm:py-10"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 size-72 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-12 size-56 rounded-full border border-white/10" />
        <div className="relative max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-cyan-100/80">
            TrustPlatform workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl" id="overview-heading">
            Trust, made practical.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-blue-50/85 sm:text-base">
            Sign documents, validate signatures, and inspect certificates from one focused workspace.
          </p>
          <Button
            className="mt-6 bg-white text-[#174e78] hover:bg-blue-50"
            onClick={() => onNavigate('signing')}
            size="default"
            variant="secondary"
          >
            Start signing
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <ShieldCheck
          aria-hidden="true"
          className="absolute bottom-7 right-8 hidden size-28 text-white/10 sm:block lg:right-16"
          strokeWidth={1}
        />
      </section>

      <section aria-labelledby="workflows-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
              What would you like to do?
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight" id="workflows-heading">
              Your workflows
            </h2>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {workflows.map(({ title, description, action, page, icon: Icon, iconClass }) => (
            <Card className="group flex min-h-56 flex-col transition-shadow hover:shadow-md" key={page}>
              <CardHeader className="pb-3">
                <span className={`mb-3 grid size-11 place-items-center rounded-xl ${iconClass}`}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <CardTitle className="text-base">{title}</CardTitle>
                <CardDescription className="leading-5">{description}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto">
                <Button
                  className="w-full justify-between"
                  onClick={() => onNavigate(page)}
                  variant="secondary"
                >
                  {action}
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Card>
        <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
              <Activity aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">Platform connection</h2>
                <Badge variant={healthBadge.variant}>
                  {health.status === 'loading' && <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />}
                  {health.status === 'success' && <CheckCircle2 aria-hidden="true" className="size-3" />}
                  {health.status === 'error' && <XCircle aria-hidden="true" className="size-3" />}
                  {healthBadge.label}
                </Badge>
              </div>
              <p
                className="mt-1 text-sm leading-5 text-muted-foreground"
                role={health.status === 'error' ? 'alert' : 'status'}
              >
                {health.status === 'loading' && 'Checking the TrustPlatform API…'}
                {health.status === 'success' && 'The TrustPlatform API health check succeeded.'}
                {health.status === 'error' && health.message}
              </p>
            </div>
          </div>
          {health.status !== 'success' && (
            <Button
              className="shrink-0"
              disabled={health.status === 'loading'}
              onClick={onRetry}
              variant="outline"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry health check
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
