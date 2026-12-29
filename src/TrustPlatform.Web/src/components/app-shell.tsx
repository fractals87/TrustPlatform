import { useState, type ReactNode } from 'react'
import {
  Activity,
  Archive,
  ArrowUpRight,
  ChevronDown,
  Cloud,
  Files,
  GitBranch,
  LayoutDashboard,
  Menu,
  PenLine,
  RadioTower,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  toSafeOperationPageId,
  toSignCloudOperationPageId,
  type PageId,
} from '@/app/types'
import type { SafeApiOperation } from '@/api/safeApiClient'
import type { SignCloudOperation } from '@/api/signCloudClient'

type NavigationItem = {
  id: PageId
  label: string
  icon: typeof LayoutDashboard
}

const eSignatureItems: NavigationItem[] = [
  { id: 'signing', label: 'Signing', icon: PenLine },
  { id: 'validation', label: 'Validation', icon: ShieldCheck },
  { id: 'certificates-list', label: 'Certificates list', icon: Files },
  { id: 'certificate-details', label: 'Certificate details', icon: ShieldCheck },
  { id: 'certificate-chain', label: 'Certificate chain', icon: GitBranch },
  { id: 'authenticators', label: 'Authenticators', icon: RadioTower },
  { id: 'system-info', label: 'System Info', icon: Activity },
]

function Navigation({
  page,
  onNavigate,
  onItemSelect,
  safeOperations,
  signCloudOperations,
}: {
  page: PageId
  onNavigate: (page: PageId) => void
  onItemSelect?: () => void
  safeOperations: SafeApiOperation[]
  signCloudOperations: SignCloudOperation[]
}) {
  const [openSection, setOpenSection] = useState<
    'esignature' | 'safe' | 'manager' | 'enduser' | 'auditor' | 'sign-cloud' | null
  >(null)
  const safeProfileOpen =
    openSection === 'manager' ||
    openSection === 'enduser' ||
    openSection === 'auditor'

  const safeProfiles = ['MANAGER', 'ENDUSER', 'AUDITOR'] as const

  const renderItem = ({ id, label, icon: Icon }: NavigationItem) => (
    <Button
      aria-current={page === id ? 'page' : undefined}
      className={cn(
        'h-10 w-full justify-start rounded-lg px-3 font-medium',
        page === id && 'bg-accent text-accent-foreground hover:bg-accent',
      )}
      key={id}
      onClick={() => {
        onNavigate(id)
        onItemSelect?.()
      }}
      variant="ghost"
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {page === id && <ArrowUpRight aria-hidden="true" className="size-3.5 opacity-60" />}
    </Button>
  )

  return (
    <nav aria-label="Main navigation" className="space-y-2">
      <Button
        aria-current={page === 'home' ? 'page' : undefined}
        className={cn(
          'h-10 w-full justify-start rounded-lg px-3 font-medium',
          page === 'home' && 'bg-accent text-accent-foreground hover:bg-accent',
        )}
        onClick={() => {
          onNavigate('home')
          onItemSelect?.()
        }}
        variant="ghost"
      >
        <LayoutDashboard aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">Overview</span>
      </Button>

      <NavigationSection
        ariaControls="esignature-navigation"
        expanded={openSection === 'esignature'}
        icon={ShieldCheck}
        label="eSignature"
        onToggle={() =>
          setOpenSection((section) => section === 'esignature' ? null : 'esignature')
        }
      >
        <div id="esignature-navigation" className="space-y-1 pl-3">
          {eSignatureItems.map(renderItem)}
        </div>
      </NavigationSection>

      <NavigationSection
        ariaControls="sign-cloud-navigation"
        expanded={openSection === 'sign-cloud'}
        icon={Cloud}
        label="InfoCert Sign"
        onToggle={() =>
          setOpenSection((section) =>
            section === 'sign-cloud' ? null : 'sign-cloud',
          )
        }
      >
        <div id="sign-cloud-navigation" className="space-y-1 pl-3">
          {signCloudOperations.map((operation) =>
            renderItem({
              id: toSignCloudOperationPageId(operation.id),
              label: operation.label,
              icon: Cloud,
            }),
          )}
        </div>
      </NavigationSection>

      <NavigationSection
        ariaControls="safe-navigation"
        expanded={openSection === 'safe' || safeProfileOpen}
        icon={Archive}
        label="SAFE"
        onToggle={() =>
          setOpenSection((section) =>
            section === 'safe' || safeProfileOpen ? null : 'safe',
          )
        }
      >
        <div id="safe-navigation" className="space-y-1 pl-3">
          {safeProfiles.map((profile) => {
            const profileOperations = safeOperations.filter(
              (operation) => operation.profile === profile,
            )
            const profileKey = profile.toLowerCase() as 'manager' | 'enduser' | 'auditor'
            return (
              <NavigationSection
                ariaControls={`safe-${profileKey}-navigation`}
                expanded={openSection === profileKey}
                icon={Archive}
                key={profile}
                label={profile}
                onToggle={() =>
                  setOpenSection((section) =>
                    section === profileKey ? null : profileKey,
                  )
                }
              >
                <div
                  className="space-y-1 pl-3"
                  id={`safe-${profileKey}-navigation`}
                >
                  {profileOperations.length > 0 ? (
                    profileOperations.map((operation) =>
                      renderItem({
                        id: toSafeOperationPageId(operation.id),
                        label: operation.label,
                        icon: Archive,
                      }),
                    )
                  ) : (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      No operations available.
                    </p>
                  )}
                </div>
              </NavigationSection>
            )
          })}
        </div>
      </NavigationSection>

      {renderItem({ id: 'diagnostics', label: 'Diagnostics', icon: Activity })}
    </nav>
  )
}

function NavigationSection({
  ariaControls,
  expanded,
  icon: Icon,
  label,
  onToggle,
  children,
}: {
  ariaControls: string
  expanded: boolean
  icon: typeof LayoutDashboard
  label: string
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section>
      <Button
        aria-controls={ariaControls}
        aria-expanded={expanded}
        className="h-10 w-full justify-start rounded-lg px-3 font-medium"
        onClick={onToggle}
        variant="ghost"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 shrink-0 transition-transform', expanded && 'rotate-180')}
        />
      </Button>
      {expanded && children}
    </section>
  )
}

export default function AppShell({
  page,
  onNavigate,
  children,
  safeOperations,
  signCloudOperations,
}: {
  page: PageId
  onNavigate: (page: PageId) => void
  children: ReactNode
  safeOperations: SafeApiOperation[]
  signCloudOperations: SignCloudOperation[]
}) {
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const currentPage =
    [
      { id: 'home', label: 'Overview' },
      ...eSignatureItems,
      { id: 'diagnostics', label: 'Diagnostics' },
      ...safeOperations.map((operation) => ({
        id: toSafeOperationPageId(operation.id),
        label: operation.label,
      })),
      ...signCloudOperations.map((operation) => ({
        id: toSignCloudOperationPageId(operation.id),
        label: operation.label,
      })),
    ].find(({ id }) => id === page)

  const goToHome = () => {
    onNavigate('home')
    setMobileNavigationOpen(false)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        className="sr-only z-50 rounded-md bg-card px-4 py-2 text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:ring-2 focus:ring-ring"
        href="#main-content"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur md:hidden">
        <div className="flex min-h-16 items-center justify-between gap-4 px-4">
          <Brand onClick={goToHome} />
          <Button
            aria-controls="mobile-navigation"
            aria-expanded={mobileNavigationOpen}
            aria-label={mobileNavigationOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setMobileNavigationOpen((open) => !open)}
            size="icon"
            variant="ghost"
          >
            {mobileNavigationOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>
        <div
          className="border-t border-border bg-card px-3 py-5"
          hidden={!mobileNavigationOpen}
          id="mobile-navigation"
        >
          <Navigation
            onItemSelect={() => setMobileNavigationOpen(false)}
            onNavigate={onNavigate}
            page={page}
            safeOperations={safeOperations}
            signCloudOperations={signCloudOperations}
          />
        </div>
      </header>

      <div className="min-h-screen md:flex">
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 flex-col border-r border-border bg-card md:flex">
          <div className="border-b border-border px-6 py-6">
            <Brand onClick={goToHome} />
            <p className="mt-3 pl-11 text-xs text-muted-foreground">Digital trust workspace</p>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-6">
            <Navigation
              onNavigate={onNavigate}
              page={page}
              safeOperations={safeOperations}
              signCloudOperations={signCloudOperations}
            />
          </div>
          <div className="border-t border-border px-6 py-4">
            <p className="text-xs font-medium text-muted-foreground">TrustPlatform</p>
            <p className="mt-1 text-[0.7rem] text-muted-foreground/80">Document trust services</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1 md:pl-72">
          <div className="sticky top-0 z-10 hidden h-16 items-center justify-between border-b border-border bg-background/90 px-8 backdrop-blur md:flex">
            <p className="text-sm text-muted-foreground">
              Workspace <span aria-hidden="true" className="px-2 text-border">/</span>
              <span className="font-medium text-foreground">{currentPage?.label}</span>
            </p>
            <span className="text-xs font-medium text-muted-foreground">TrustPlatform</span>
          </div>
          <main className="min-w-0" id="main-content">
            <div
              className={cn(
                'mx-auto w-full max-w-7xl',
                page === 'home' ? 'px-4 py-8 sm:px-7 lg:px-10 lg:py-10' : 'page-content',
              )}
            >
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}

function Brand({ onClick }: { onClick: () => void }) {
  return (
    <a
      className="group inline-flex items-center gap-3 rounded-md text-foreground no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      href="#main-content"
      onClick={onClick}
    >
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <ShieldCheck aria-hidden="true" className="size-[1.1rem]" />
      </span>
      <span className="text-[1.05rem] font-bold tracking-tight">TrustPlatform</span>
    </a>
  )
}
