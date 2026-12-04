import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MockStoreService, ReleaseMode } from '../data/mock-store.service';
import { ROLE_LABELS } from '../data/seed';
import { CommandPaletteComponent } from '../shared/command-palette.component';

interface NavGroup {
  label: string;
  preview?: boolean;
  items: { label: string; path: string; badge?: () => number | null }[];
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, CommandPaletteComponent],
  template: `
    <div class="app-wrap">
      @if (mobileNavOpen()) {
        <div class="sb-backdrop" (click)="mobileNavOpen.set(false)"></div>
      }
      <aside class="sidebar" [class.open]="mobileNavOpen()">
        <div class="sb-brand">
          <img class="logo-img" src="favicon.svg" alt="Echo" />
          <div>
            <div class="sb-name">Echo Admin</div>
            <div class="sb-sub">Cognilix Staff</div>
          </div>
        </div>

        <nav class="sb-nav">
          @for (g of visibleGroups(); track g.label) {
            <div class="sb-group">
              <div class="sb-group-head">
                <span>{{ g.label }}</span>
                @if (g.preview) { <span class="pill pill-indigo" style="font-size:10px; padding:1px 6px">Preview</span> }
              </div>
              @for (it of g.items; track it.path) {
                <a class="sb-link" [routerLink]="it.path" routerLinkActive="active" (click)="mobileNavOpen.set(false)">
                  <span>{{ it.label }}</span>
                  @if (it.badge && it.badge(); as cnt) {
                    <span class="sb-badge">{{ cnt }}</span>
                  }
                </a>
              }
            </div>
          }

          @if (store.isFull() && store.pinnedOrgs().length) {
            <div class="sb-group">
              <div class="sb-group-head"><span>★ Pinned Orgs</span></div>
              @for (o of store.pinnedOrgs(); track o.id) {
                <a class="sb-link" [routerLink]="['/orgs', o.id]" routerLinkActive="active" [title]="o.name" (click)="mobileNavOpen.set(false)">
                  <span class="trunc">{{ o.name }}</span>
                </a>
              }
            </div>
          }

          @if (store.isFull() && store.recentOrgs().length) {
            <div class="sb-group">
              <div class="sb-group-head"><span>Recent</span></div>
              @for (o of store.recentOrgs(); track o.id) {
                <a class="sb-link" [routerLink]="['/orgs', o.id]" routerLinkActive="active" [title]="o.name" (click)="mobileNavOpen.set(false)">
                  <span class="trunc">{{ o.name }}</span>
                </a>
              }
            </div>
          }
        </nav>

        <div class="sb-foot">
          <a href="https://theruka7.github.io/echo_prototype/" target="_blank" rel="noopener" style="font-size:12px; font-weight:550">Echo Console ↗</a>
        </div>
      </aside>

      <div class="main-col">
        <header class="topbar">
          <div class="tb-left">
            <button type="button" class="btn btn-sm nav-toggle" aria-label="Menu" (click)="mobileNavOpen.set(!mobileNavOpen())">☰</button>
            <span class="pill pill-indigo" style="font-weight:700; letter-spacing:0.04em">STAFF</span>
            <button type="button" class="cmd-trigger" (click)="store.cmdkOpen.set(true)">
              <span class="muted cmd-long">{{ store.isFull() ? 'Jump to org, user (u:), or action (>)…' : 'Jump to org or user…' }}</span>
              <span class="muted cmd-short">Search…</span>
              <span class="pill mono" style="font-size:10.5px; padding:1px 6px">⌘K</span>
            </button>
          </div>

          <div class="tb-right">
            @if (store.isSuperAdmin()) {
            <label class="acting-box" title="MVP shows core onboarding & org/user ops only; Full adds ROI, add-ons, bulk ops, approvals, audit, sessions, billing, retention, flags & analytics">
              <span class="muted">Release</span>
              <select class="sel tb-sel" [ngModel]="store.releaseMode()" (ngModelChange)="onRelease($event)">
                <option value="mvp">MVP</option>
                <option value="full">Full</option>
              </select>
            </label>
            }
            <span class="acting-box" title="Signed-in staff account">
              <span class="mono staff-email">{{ store.activeStaff().email }}</span>
              <span class="pill pill-indigo">{{ roleLabels[store.activeStaff().role] }}</span>
            </span>

            <button class="btn btn-sm" (click)="store.darkMode.set(!store.darkMode())">
              {{ store.darkMode() ? 'Light' : 'Dark' }}
            </button>

            <div class="menu-wrap" (click)="$event.stopPropagation()">
              <button class="btn btn-sm" (click)="acctOpen.set(!acctOpen())">Account ▾</button>
              @if (acctOpen()) {
                <div class="menu-pop" style="right:16px; top:48px">
                  <div class="muted" style="padding:6px 10px; font-size:11.5px; border-bottom:1px solid var(--ds-border)">
                    {{ store.activeStaff().email }}
                  </div>
                  <button class="menu-item" (click)="acctOpen.set(false); store.resetDemo()">Reset demo data</button>
                  <button class="menu-item danger" (click)="acctOpen.set(false); logout()">Sign out</button>
                </div>
              }
            </div>
          </div>
        </header>

        @if (store.activeSession(); as sess) {
          <div class="session-banner" role="status">
            <div>
              <strong>Support Session · {{ store.orgName(sess.orgId) }}</strong>
              <span class="mono" style="margin-left:8px">{{ formatCountdown(store.sessionRemainingSec()) }} left</span>
              <span style="margin-left:8px; opacity:0.85">· "{{ sess.reason }}" · Exempt billing</span>
            </div>
            <div style="display:flex; gap:8px; align-items:center">
              <a class="btn btn-sm" href="https://theruka7.github.io/echo_prototype/" target="_blank" rel="noopener">Open Echo ↗</a>
              <button class="btn btn-sm btn-danger" (click)="store.endSupportSession()">End session</button>
            </div>
          </div>
        }

        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>

    <app-command-palette />

    <div class="toast-stack" aria-live="polite">
      @for (t of store.toasts(); track t.id) {
        <div class="toast" [class.toast-warn]="t.tone === 'warn'" [class.toast-err]="t.tone === 'err'">
          <span>{{ t.text }}</span>
          <button class="toast-x" (click)="store.dismissToast(t.id)">×</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .app-wrap { display: flex; min-height: 100vh; background: var(--ds-bg); }
    .sidebar { width: 220px; flex-shrink: 0; background: var(--ds-sidebar); border-right: 1px solid var(--ds-border); display: flex; flex-direction: column; padding: 14px 10px; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
    .sb-brand { display: flex; align-items: center; gap: 9px; padding: 4px 8px 12px; border-bottom: 1px solid var(--ds-border); margin-bottom: 10px; }
    .logo-dot { width: 28px; height: 28px; flex-shrink: 0; border-radius: 7px; background: var(--admin-accent); color: var(--admin-accent-ink); font-weight: 800; display: grid; place-items: center; font-size: 14px; }
    .sb-name { font-weight: 700; font-size: 13.5px; }
    .sb-sub { font-size: 11px; color: var(--ds-text-muted); }
    .sb-nav { display: grid; gap: 13px; flex: 1; align-content: start; }
    .sb-group-head { display: flex; align-items: center; justify-content: space-between; padding: 0 8px 4px; font-size: 10.5px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ds-text-muted); }
    .sb-link { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; border-radius: 7px; color: var(--ds-text-2); font-size: 13px; font-weight: 500; text-decoration: none; }
    .sb-link:hover { background: var(--ds-hover); color: var(--ds-text); text-decoration: none; }
    .sb-link.active { background: var(--admin-accent-soft); color: var(--admin-accent); font-weight: 600; }
    .sb-badge { background: var(--warn-soft); color: var(--warn); border: 1px solid rgba(180,83,9,0.28); border-radius: 999px; font-size: 11px; font-weight: 700; padding: 0 6px; }
    .sb-foot { padding: 10px 8px 2px; border-top: 1px solid var(--ds-border); }

    .main-col { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .topbar { min-height: 50px; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface); display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 7px 22px; flex-wrap: wrap; }
    .tb-left, .tb-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cmd-trigger { display: flex; align-items: center; justify-content: space-between; gap: 22px; padding: 5px 10px; border-radius: 7px; border: 1px solid var(--ds-border-strong); background: var(--ds-surface-sunken); cursor: pointer; font-size: 12.5px; min-width: 280px; }
    .cmd-trigger:hover { border-color: var(--admin-accent); }
    .cmd-short { display: none; }
    .nav-toggle { display: none; }
    .sb-backdrop { display: none; }
    .acting-box { display: flex; align-items: center; gap: 6px; font-size: 12px; }
    .tb-sel { padding: 4px 8px; font-size: 12px; width: auto; min-width: 95px; }

    .session-banner { background: var(--amber-bg); border-bottom: 1px solid var(--amber-border); color: var(--amber-ink); padding: 8px 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 12.5px; }
    .content { padding: 20px 24px 36px; max-width: 1380px; width: 100%; }

    .toast-stack { position: fixed; right: 18px; bottom: 18px; display: grid; gap: 8px; z-index: 1000; }
    .toast { background: var(--ds-text); color: var(--ds-text-inverse); padding: 8px 14px; border-radius: 8px; font-size: 12.5px; display: flex; align-items: center; gap: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.22); }
    .toast-warn { background: #92400e; color: #fffbeb; }
    .toast-err { background: #991b1b; color: #fef2f2; }
    .toast-x { border: none; background: transparent; color: inherit; cursor: pointer; font-size: 16px; line-height: 1; }

    @media (max-width: 1024px) {
      .nav-toggle { display: inline-flex; }
      .sb-backdrop { display: block; position: fixed; inset: 0; background: var(--ds-overlay); z-index: 885; }
      .sidebar { position: fixed; left: -240px; top: 0; bottom: 0; width: 228px; z-index: 890; transition: left 0.18s ease; box-shadow: 8px 0 28px rgba(0,0,0,0.24); }
      .sidebar.open { left: 0; }
      .topbar { padding: 7px 14px; }
      .staff-email { display: none; }
      .cmd-trigger { min-width: 0; gap: 10px; }
      .cmd-long { display: none; }
      .cmd-short { display: inline; }
    }
    @media (max-width: 768px) {
      .content { padding: 14px 14px 28px; }
      .session-banner { padding: 8px 14px; }
    }
  `],
})
export class ShellComponent {
  readonly store = inject(MockStoreService);
  private readonly router = inject(Router);
  readonly roleLabels = ROLE_LABELS;
  acctOpen = signal(false);
  mobileNavOpen = signal(false);

  readonly groups: NavGroup[] = [
    {
      label: 'Operate',
      items: [
        { label: 'Overview', path: '/overview' },
        { label: 'Organizations', path: '/orgs' },
        { label: 'Users', path: '/users' },
        { label: 'Support sessions', path: '/sessions', badge: () => (this.store.activeSession() ? 1 : null) },
      ],
    },
    {
      label: 'Commercial',
      items: [
        { label: 'Plans', path: '/plans' },
        { label: 'Billing & usage', path: '/billing' },
        { label: 'Approvals', path: '/approvals', badge: () => this.store.pendingApprovalsCount() || null },
      ],
    },
    {
      label: 'Governance',
      items: [
        { label: 'Data retention', path: '/retention' },
        { label: 'Audit log', path: '/audit' },
        { label: 'Staff & roles', path: '/staff' },
      ],
    },
    {
      label: 'Phase 2',
      preview: true,
      items: [
        { label: 'Feature flags', path: '/flags' },
        { label: 'Product analytics', path: '/analytics' },
      ],
    },
  ];

  @HostListener('document:click')
  closeMenus(): void { this.acctOpen.set(false); }

  readonly visibleGroups = computed(() =>
    this.groups
      .map((g) => ({ ...g, items: g.items.filter((it) => this.store.routeEnabled(it.path)) }))
      .filter((g) => g.items.length)
  );

  onRelease(mode: ReleaseMode): void {
    this.store.setReleaseMode(mode);
    if (!this.store.routeEnabled(this.router.url)) this.router.navigateByUrl('/overview');
  }

  formatCountdown(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  logout(): void {
    this.store.signOut();
    this.router.navigateByUrl('/login');
  }
}
