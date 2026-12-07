import { Injectable, computed, effect, signal } from '@angular/core';
import {
  OrgAgent,
  MonthlyUsage,
  Addon,
  AdminPermission,
  ApprovalItem,
  BulkJob,
  ChangeKind,
  AdminState,
  CreditLot,
  CustomerRole,
  CustomerUser,
  AuditEntry,
  FeatureFlag,
  LedgerEntry,
  OnExpiryAction,
  Org,
  OrgAccessPolicy,
  OrgSegment,
  OrgStatus,
  OrgType,
  Plan,
  PlanFeature,
  RetentionPolicy,
  SavedView,
  StaffMember,
  SubOrg,
  PlanHistoryEntry,
  SupportSession,
} from './models';
import { ANALYSIS_INR_PER_CALL, CUSTOMER_ROLE_LABELS, ENGINE_RATE_INR_PER_MIN, TELCO_RATE_INR_PER_MIN, FEATURE_LABELS, INDEX_STATS, ROLE_LABELS, ROLE_PERMISSIONS, SEED_ADDONS, addDaysIso, calendarDaysUntil, createSeedState, withHistory } from './seed';
import { isPublicEmailDomain, isValidDomain, isValidEmail, newId, newOrgId, newSubOrgId, newUserId, normalizeDomain, normalizeEmail, slugify, ulid } from './ids';

const STORAGE_KEY = 'echo_admin_v12';
const SSO_KEY = 'echo_admin_sso_staff';
const RELEASE_KEY = 'echo_admin_release';

export type ReleaseMode = 'mvp' | 'full';

/** Routes shipped in the MVP release; everything else needs Full. */
const MVP_ROUTES = new Set(['/overview', '/orgs', '/users', '/plans', '/staff']);
/** Org-detail tabs shipped in the MVP release. */
const MVP_ORG_TABS = new Set(['overview', 'users', 'credits']);

/** Permission needed to see each top-level route (nav, Ctrl+K and URL). */
const ROUTE_PERMS: Record<string, AdminPermission> = {
  '/overview': 'orgs.read',
  '/orgs': 'orgs.read',
  '/users': 'users.read',
  '/sessions': 'sessions.start',
  '/plans': 'plans.read',
  '/billing': 'billing.read',
  '/approvals': 'approvals.read',
  '/retention': 'retention.read',
  '/audit': 'audit.read',
  '/staff': 'staff.read',
  '/flags': 'flags.read',
  '/analytics': 'analytics.read',
};

/** Permission needed to see each org-detail tab. */
const ORG_TAB_PERMS: Record<string, AdminPermission> = {
  overview: 'orgs.read',
  users: 'users.read',
  credits: 'plans.read',
  billing: 'billing.read',
  retention: 'retention.read',
  agents: 'orgs.read',
  sessions: 'audit.read',
};

/** Customer portal (Echo) the "Log in to customer portal" action opens. */
export const ECHO_PORTAL_URL = 'https://theruka7.github.io/echo_prototype';
const AUTH_KEY = 'echo_admin_auth_v1';

export interface ToastMsg {
  id: string;
  text: string;
  tone?: 'ok' | 'warn' | 'err';
}

@Injectable({ providedIn: 'root' })
export class MockStoreService {
  readonly state = signal<AdminState>(this.loadState());
  readonly signedIn = signal<boolean>(localStorage.getItem(AUTH_KEY) === '1');
  /** SSO identity from login; never changes with the "Act as" demo persona. */
  readonly activeStaffId = signal<string>(localStorage.getItem(SSO_KEY) || 'st_rushil');
  readonly darkMode = signal<boolean>(localStorage.getItem('echo_admin_dark') === '1');
  readonly toasts = signal<ToastMsg[]>([]);
  readonly tick = signal<number>(Date.now());
  readonly cmdkOpen = signal<boolean>(false);
  readonly releaseMode = signal<ReleaseMode>(localStorage.getItem(RELEASE_KEY) === 'full' ? 'full' : 'mvp');
  readonly indexStats = INDEX_STATS;

  readonly pinnedOrgs = computed<Org[]>(() => {
    const ids = this.state().pinnedOrgIds ?? [];
    const byId = new Map(this.state().orgs.map((o) => [o.id, o]));
    return ids.map((id) => byId.get(id)).filter((o): o is Org => !!o);
  });

  readonly recentOrgs = computed<Org[]>(() => {
    const pinned = new Set(this.state().pinnedOrgIds ?? []);
    const ids = (this.state().recentOrgIds ?? []).filter((id) => !pinned.has(id));
    const byId = new Map(this.state().orgs.map((o) => [o.id, o]));
    return ids.map((id) => byId.get(id)).filter((o): o is Org => !!o).slice(0, 4);
  });

  readonly activeStaff = computed<StaffMember>(() => {
    const list = this.state().staff;
    return list.find((s) => s.id === this.activeStaffId()) || list[0];
  });

  readonly activeSession = computed<SupportSession | null>(() => {
    this.tick();
    const s = this.state().sessions.find((x) => x.status === 'active' && x.staffId === this.activeStaffId());
    return s && s.expiresAt > Date.now() ? s : null;
  });

  readonly sessionRemainingSec = computed<number>(() => {
    const s = this.activeSession();
    this.tick();
    if (!s) return 0;
    return Math.max(0, Math.floor((s.expiresAt - this.tick()) / 1000));
  });

  /** Requests waiting on the signed-in staff member. */
  readonly pendingApprovalsCount = computed<number>(
    () => this.state().approvals.filter((a) => a.status === 'pending' && this.canDecide(a)).length
  );

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state()));
      } catch {
        // Ignore quota errors in demo
      }
    });
    effect(() => {
      const dark = this.darkMode();
      document.documentElement.classList.toggle('dark', dark);
      localStorage.setItem('echo_admin_dark', dark ? '1' : '0');
    });

    setInterval(() => {
      const now = Date.now();
      this.tick.set(now);
      const expired = this.state().sessions.filter((s) => s.status === 'active' && s.expiresAt <= now);
      if (expired.length) {
        this.state.update((st) => ({
          ...st,
          sessions: st.sessions.map((s) =>
            s.status === 'active' && s.expiresAt <= now ? { ...s, status: 'expired', endedAt: now } : s
          ),
          audit: [
            ...expired.map((s) => ({
              id: 'aud_' + Math.random().toString(36).slice(2, 9),
              actor: 'System Timer',
              actorRole: 'super_admin' as const,
              action: 'support_session.expired',
              orgId: s.orgId,
              orgName: this.orgName(s.orgId),
              target: s.id,
              reason: `Timed ${s.durationMin}m session auto-expired`,
              piiViewed: false,
              timestamp: new Date(now).toISOString(),
            })),
            ...st.audit,
          ],
        }));
      }
    }, 1000);
  }

  private loadState(): AdminState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdminState;
        if (parsed && Array.isArray(parsed.orgs) && Array.isArray(parsed.creditLots)) return parsed;
      }
    } catch {
      // ignore corrupted storage
    }
    return this.freshSeed();
  }

  private freshSeed(): AdminState {
    const st = withHistory(createSeedState());
    const desc = (a: string, b: string) => b.localeCompare(a);
    return {
      ...st,
      audit: [...st.audit].sort((a, b) => desc(a.timestamp, b.timestamp)),
      purgeJobs: [...st.purgeJobs].sort((a, b) => desc(a.runAt, b.runAt)),
    };
  }

  resetDemo(): void {
    this.state.set(this.freshSeed());
    this.notify('Demo data restored');
  }

  signIn(staffId?: string): void {
    if (staffId) {
      this.activeStaffId.set(staffId);
      localStorage.setItem(SSO_KEY, staffId);
    }
    this.signedIn.set(true);
    localStorage.setItem(AUTH_KEY, '1');
  }

  signOut(): void {
    this.signedIn.set(false);
    localStorage.removeItem(AUTH_KEY);
  }

  can(perm: AdminPermission): boolean {
    return ROLE_PERMISSIONS[this.activeStaff().role].includes(perm);
  }

  /** Store-level permission check so writes are blocked even if a button is enabled by mistake. */
  private guard(perm: AdminPermission): boolean {
    if (this.can(perm)) return true;
    this.notify(this.whyDenied(perm), 'err');
    return false;
  }

  setReleaseMode(mode: ReleaseMode): void {
    this.releaseMode.set(mode);
    localStorage.setItem(RELEASE_KEY, mode);
    this.notify(mode === 'mvp' ? 'MVP release: core onboarding & org/user ops only' : 'Full release: all advanced modules on');
  }

  isFull(): boolean {
    return this.releaseMode() === 'full';
  }

  /** A route is visible only if the release ships it and the staff role may see it. */
  routeEnabled(path: string): boolean {
    const root = '/' + path.replace(/^\//, '').split(/[/?#]/)[0];
    if (this.releaseMode() === 'mvp' && !MVP_ROUTES.has(root)) return false;
    const perm = ROUTE_PERMS[root];
    return !perm || this.can(perm);
  }

  orgTabEnabled(key: string): boolean {
    if (this.releaseMode() === 'mvp' && !MVP_ORG_TABS.has(key)) return false;
    const perm = ORG_TAB_PERMS[key];
    return !perm || this.can(perm);
  }

  isSuperAdmin(): boolean {
    return this.activeStaff().role === 'super_admin';
  }

  staffEmail(staffId: string): string {
    return this.state().staff.find((s) => s.id === staffId)?.email || staffId;
  }

  customerRoleLabel(role: CustomerRole): string {
    return CUSTOMER_ROLE_LABELS[role] || role;
  }

  /** Free / trial / paid for customer orgs, internal for Cognilix. */
  orgTier(o: Org): 'internal' | 'free' | 'trial' | 'paid' {
    if (o.type === 'internal') return 'internal';
    if (o.type === 'trial') return 'trial';
    const plan = this.state().plans.find((p) => p.id === o.planId);
    return plan && plan.priceInr > 0 ? 'paid' : 'free';
  }

  /** Developers never need customer PII; mask it for them. */
  isReadOnlyPiiMasked(): boolean {
    return this.activeStaff().role === 'developer';
  }

  whyDenied(perm: AdminPermission): string {
    return `Blocked: ${ROLE_LABELS[this.activeStaff().role]} lacks "${perm}"`;
  }

  maskEmail(email: string): string {
    if (!this.isReadOnlyPiiMasked()) return email;
    const [u, d] = email.split('@');
    return d ? `${u.slice(0, 2)}***@${d}` : '***';
  }

  orgName(orgId: string): string {
    return this.state().orgs.find((o) => o.id === orgId)?.name || orgId;
  }

  orgSubOrgs(orgId: string): SubOrg[] {
    return (this.state().subOrgs ?? []).filter((s) => s.orgId === orgId);
  }

  defaultSubOrg(orgId: string): SubOrg | undefined {
    const subs = this.orgSubOrgs(orgId);
    return subs.find((s) => s.isDefault) || subs[0];
  }

  subOrgName(subOrgId: string): string {
    return (this.state().subOrgs ?? []).find((s) => s.id === subOrgId)?.name || subOrgId;
  }

  planName(planId: string): string {
    return this.state().plans.find((p) => p.id === planId)?.name || planId;
  }

  staffName(staffId: string): string {
    return this.state().staff.find((s) => s.id === staffId)?.name || staffId;
  }

  daysUntil(dateStr: string | null | undefined): number | null {
    if (!dateStr) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    return calendarDaysUntil(dateStr);
  }

  isExpiringSoon(o: Org): boolean {
    if (o.type === 'internal' || !o.accessValidUntil) return false;
    const d = this.daysUntil(o.accessValidUntil);
    return d !== null && d >= 0 && d <= 7;
  }

  isAccessExpired(o: Org): boolean {
    if (o.type === 'internal' || !o.accessValidUntil) return false;
    const d = this.daysUntil(o.accessValidUntil);
    return d !== null && d < 0;
  }

  orgCreditLots(orgId: string): CreditLot[] {
    return this.state().creditLots
      .filter((l) => l.orgId === orgId)
      .sort((a, b) => {
        if (!a.expiresAt && !b.expiresAt) return 0;
        if (!a.expiresAt) return 1;
        if (!b.expiresAt) return -1;
        return a.expiresAt.localeCompare(b.expiresAt);
      });
  }

  /** Lots that can still be spent: not expired by date. */
  private liveLots(orgId: string): CreditLot[] {
    return this.orgCreditLots(orgId).filter((l) => {
      const d = this.daysUntil(l.expiresAt);
      return l.status !== 'expired' && (d === null || d >= 0);
    });
  }

  /** Balance is the sum of live credit lots, so lots and balance can't drift. */
  minutesRemaining(o: Org): number {
    if (o.type === 'internal') return 999999;
    return this.liveLots(o.id).reduce((sum, l) => sum + Math.max(0, l.minutesRemaining), 0);
  }

  minutesPctLeft(o: Org): number {
    if (o.type === 'internal') return 100;
    const total = this.liveLots(o.id).reduce((sum, l) => sum + l.minutesTotal, 0);
    if (!total) return 0;
    return Math.max(0, Math.min(100, Math.round((this.minutesRemaining(o) / total) * 100)));
  }

  fmtInr(n: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  }

  fmtNum(n: number): string {
    return new Intl.NumberFormat('en-IN').format(n);
  }

  notify(text: string, tone: 'ok' | 'warn' | 'err' = 'ok'): void {
    const id = 't_' + ulid().slice(-8).toLowerCase();
    this.toasts.update((list) => [...list, { id, text, tone }]);
    setTimeout(() => this.dismissToast(id), 3500);
  }

  dismissToast(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private pushAudit(action: string, orgId: string, target: string, reason: string, piiViewed = false): void {
    const me = this.activeStaff();
    const entry = {
      id: newId('aud'),
      actor: me.email,
      actorRole: me.role,
      action,
      orgId,
      orgName: orgId === 'global' ? 'Global' : this.orgName(orgId),
      target,
      reason,
      piiViewed,
      timestamp: new Date().toISOString(),
    };
    this.state.update((st) => ({ ...st, audit: [entry, ...st.audit] }));
  }

  orgSlug(o: Org): string {
    return o.slug || slugify(o.name);
  }

  // --- Sub-Orgs & Orgs ---
  createSubOrg(orgId: string, name: string): SubOrg | null {
    if (!this.guard('orgs.write')) return null;
    const o = this.state().orgs.find((x) => x.id === orgId);
    if (!o) return null;
    const cleanName = name.trim();
    if (!cleanName) {
      this.notify('Sub-organization name is required', 'err');
      return null;
    }
    const existing = this.state().subOrgs ?? [];
    if (existing.some((s) => s.orgId === orgId && s.name.toLowerCase() === cleanName.toLowerCase())) {
      this.notify(`Sub-organization "${cleanName}" already exists`, 'err');
      return null;
    }
    const id = newSubOrgId(orgId, existing.map((s) => s.id));
    const sub: SubOrg = {
      id,
      orgId,
      name: cleanName,
      isDefault: existing.filter((s) => s.orgId === orgId).length === 0,
      status: 'active',
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy: this.activeStaff().email,
    };
    this.state.update((st) => ({ ...st, subOrgs: [...(st.subOrgs ?? []), sub] }));
    this.pushAudit('suborg.created', orgId, `${sub.id} · ${sub.name}`, 'Added sub-organization');
    this.notify(`Created sub-org "${sub.name}" (${sub.id})`);
    return sub;
  }

  /** Plan history for an org, newest first. */
  orgPlanHistory(orgId: string): PlanHistoryEntry[] {
    return (this.state().planHistory ?? []).filter((h) => h.orgId === orgId).sort((a, b) => b.from.localeCompare(a.from));
  }

  /** First date the org was on a paid plan, or null. */
  customerSince(orgId: string): string | null {
    const paid = (this.state().planHistory ?? [])
      .filter((h) => h.orgId === orgId && (this.state().plans.find((p) => p.id === h.planId)?.priceInr || 0) > 0)
      .sort((a, b) => a.from.localeCompare(b.from));
    return paid[0]?.from ?? null;
  }

  /** Audit entries that mention a user (by email or user ID). */
  userHistory(u: CustomerUser): AuditEntry[] {
    return this.state().audit.filter((a) => a.actor === u.email || a.target.includes(u.email) || a.target.includes(u.id));
  }

  renameSubOrg(subOrgId: string, name: string): void {
    if (!this.guard('orgs.write')) return;
    const sub = (this.state().subOrgs ?? []).find((s) => s.id === subOrgId);
    const clean = name.trim();
    if (!sub || !clean || clean === sub.name) return;
    this.state.update((st) => ({ ...st, subOrgs: st.subOrgs.map((s) => (s.id === subOrgId ? { ...s, name: clean } : s)) }));
    this.pushAudit('suborg.renamed', sub.orgId, `${sub.id}: ${sub.name} -> ${clean}`, 'Renamed sub-organization');
    this.notify(`Renamed ${sub.id} to "${clean}"`);
  }

  toggleSubOrgStatus(subOrgId: string, reason: string): void {
    if (!this.guard('orgs.write')) return;
    const sub = (this.state().subOrgs ?? []).find((s) => s.id === subOrgId);
    if (!sub) return;
    if (sub.isDefault && sub.status === 'active') {
      this.notify('The default sub-org cannot be deactivated', 'err');
      return;
    }
    const next = sub.status === 'active' ? 'inactive' : 'active';
    this.state.update((st) => ({ ...st, subOrgs: st.subOrgs.map((s) => (s.id === subOrgId ? { ...s, status: next } : s)) }));
    this.pushAudit(next === 'active' ? 'suborg.reactivated' : 'suborg.deactivated', sub.orgId, `${sub.id} · ${sub.name}`, reason || '—');
    this.notify(`${sub.name} ${next === 'active' ? 'reactivated' : 'deactivated'}`);
  }

  /** Move a member to another sub-org in the same org (keeps role and user ID). */
  moveUserToSubOrg(userId: string, subOrgId: string, reason: string): void {
    if (!this.guard('users.write')) return;
    const u = this.state().users.find((x) => x.id === userId);
    const sub = (this.state().subOrgs ?? []).find((s) => s.id === subOrgId);
    if (!u || !sub || sub.orgId !== u.orgId || u.subOrgId === subOrgId) return;
    this.state.update((st) => ({ ...st, users: st.users.map((x) => (x.id === userId ? { ...x, subOrgId } : x)) }));
    this.pushAudit('user.suborg_moved', u.orgId, `${u.email} (${u.id}): ${u.subOrgId} -> ${subOrgId}`, reason || '—');
    this.notify(`Moved ${u.email} to ${sub.name}`);
  }

  createOrg(input: {
    name: string;
    domain?: string;
    accessPolicy?: OrgAccessPolicy;
    ssoMode?: Org['ssoMode'];
    slug?: string;
    externalId?: string;
    type: OrgType;
    planId: string;
    ownerStaffId: string;
    accessValidUntil?: string | null;
    defaultSubOrgName?: string;
    initialUserName: string;
    initialUserEmail: string;
    initialUserRole?: CustomerRole;
  }): Org | null {
    if (!this.guard('orgs.write')) return null;
    const name = input.name.trim();
    if (!name) {
      this.notify('Organization name is required', 'err');
      return null;
    }
    const accessPolicy: OrgAccessPolicy = input.accessPolicy ?? 'email_only';
    let domains: string[] = [];
    if (accessPolicy === 'domain_verified') {
      const cleanDomain = normalizeDomain(input.domain || '');
      if (!isValidDomain(cleanDomain)) {
        this.notify('Enter a valid domain (e.g. acmelogistics.in)', 'err');
        return null;
      }
      if (isPublicEmailDomain(cleanDomain)) {
        this.notify(`Public domain (${cleanDomain}) cannot be granted full-org access. Use Email-only access instead.`, 'err');
        return null;
      }
      domains = [cleanDomain];
    }
    const initialUserName = input.initialUserName.trim();
    const initialUserEmail = normalizeEmail(input.initialUserEmail);
    if (!initialUserName || !isValidEmail(initialUserEmail)) {
      this.notify('Valid initial admin name and email are required', 'err');
      return null;
    }
    const subOrgName = (input.defaultSubOrgName ?? '').trim() || 'Default';
    const extId = input.externalId?.trim() || undefined;
    if (extId) {
      const existingByExt = this.state().orgs.find((o) => o.externalId && o.externalId === extId);
      if (existingByExt) {
        this.notify(`Already exists (idempotent): ${existingByExt.id}`, 'warn');
        return existingByExt;
      }
    }
    const slug = slugify(input.slug?.trim() || name);
    if (!slug) {
      this.notify('Valid URL/API slug is required', 'err');
      return null;
    }
    if (this.state().orgs.some((o) => this.orgSlug(o) === slug)) {
      this.notify(`Slug "${slug}" already in use`, 'err');
      return null;
    }
    const plan = this.state().plans.find((p) => p.id === input.planId) || this.state().plans[0];
    const id = newOrgId(this.state().orgs.map((o) => o.id));
    const subOrgId = newSubOrgId(id, (this.state().subOrgs ?? []).map((s) => s.id));
    const userId = newUserId(subOrgId, this.state().users.map((u) => u.id));
    const status: OrgStatus = input.type === 'trial' ? 'trial' : 'active';
    const validUntil = input.type === 'internal'
      ? null
      : (input.accessValidUntil || (plan.defaultTenureDays ? addDaysIso(plan.defaultTenureDays) : addDaysIso(30)));
    const createdDate = new Date().toISOString().slice(0, 10);
    const ssoMode: Org['ssoMode'] = input.ssoMode ?? (accessPolicy === 'domain_verified' ? 'Google Workspace' : 'Email + OTP');
    const org: Org = {
      id,
      name,
      slug,
      externalId: extId,
      accessPolicy,
      domains,
      type: input.type,
      status,
      ssoMode,
      planId: plan.id,
      addonIds: [],
      seatLimitOverride: null,
      accountOwnerStaffId: input.ownerStaffId,
      createdAt: createdDate,
      createdBy: this.activeStaff().email,
      accessValidUntil: validUntil,
      onExpiryAction: input.type === 'trial' ? 'suspend_workspace' : plan.overagePolicy === 'allow' ? 'auto_renew' : 'block_dial',
      minutesIncluded: plan.includedMinutes,
      minutesUsed: 0,
      autoTopUp: plan.overagePolicy === 'allow',
      perCampaignCapMin: Math.round(plan.includedMinutes * 0.4),
      perTeamCapMin: plan.includedMinutes,
      overageBlocksUsed: 0,
      calls7d: 0,
      failureRate7d: 0,
      lastActivity: new Date().toISOString(),
      lastAdminUnlocked: false,
    };
    const defaultSubOrg: SubOrg = {
      id: subOrgId,
      orgId: id,
      name: subOrgName,
      isDefault: true,
      status: 'active',
      createdAt: createdDate,
      createdBy: 'system (org created)',
    };
    const initialRole: CustomerRole = input.initialUserRole || 'org_admin';
    const initialUser: CustomerUser = {
      id: userId,
      name: initialUserName,
      email: initialUserEmail,
      orgId: id,
      subOrgId,
      role: initialRole,
      scope: 'all',
      viewPii: true,
      active: true,
      mfaEnabled: false,
      invitePending: true,
      lastActive: 'Pending',
      createdAt: createdDate,
      createdBy: this.activeStaff().email,
    };
    const defaultRet: RetentionPolicy = {
      orgId: id, recordingsDays: 90, transcriptsDays: 180, uploadsDays: 30, exportsDays: 30, callOutputsDays: 180,
      legalHold: false, updatedAt: org.createdAt, updatedBy: this.activeStaff().email,
    };
    const initLot: CreditLot = {
      id: newId('lot'),
      orgId: id,
      source: 'plan',
      label: `${plan.name} Initial Pool`,
      minutesTotal: plan.includedMinutes,
      minutesRemaining: plan.includedMinutes,
      grantedAt: org.createdAt,
      expiresAt: validUntil,
      status: this.lotStatus(plan.includedMinutes, validUntil),
    };
    this.state.update((st) => ({
      ...st,
      orgs: [org, ...st.orgs],
      subOrgs: [defaultSubOrg, ...(st.subOrgs ?? [])],
      planHistory: [{ id: newId('ph'), orgId: id, planId: plan.id, planName: plan.name, from: createdDate, to: null, by: this.activeStaff().email, reason: 'Plan at creation' }, ...(st.planHistory ?? [])],
      users: [initialUser, ...st.users],
      creditLots: [initLot, ...st.creditLots],
      retentionPolicies: [...st.retentionPolicies, defaultRet],
      ledger: [
        {
          id: newId('led'),
          orgId: id,
          kind: input.type === 'internal' ? 'exempt_usage' : 'plan_grant',
          minutesDelta: input.type === 'internal' ? 0 : plan.includedMinutes,
          amountInr: plan.priceInr,
          expiresAt: validUntil,
          actor: this.activeStaff().email,
          reason: `Provisioned on ${plan.name}${validUntil ? ' (valid until ' + validUntil + ')' : ''}`,
          timestamp: new Date().toISOString(),
        },
        ...st.ledger,
      ],
    }));
    this.pushAudit(
      'org.created',
      id,
      `${org.name} (policy=${accessPolicy}, sub-org=${subOrgId}, user=${userId}, slug=${slug}${extId ? ', ext=' + extId : ''})`,
      `Plan ${plan.name}, valid until ${validUntil || 'Unlimited'}`
    );
    this.notify(`Created "${org.name}" (${id}) with sub-org ${subOrgId} & admin ${userId}`);
    return org;
  }

  // --- Seats, Features, Add-ons ---
  addonsCatalog(): Addon[] {
    return this.state().addons ?? SEED_ADDONS;
  }

  orgSeatLimit(o: Org): number | null {
    const plan = this.state().plans.find((p) => p.id === o.planId);
    const base = o.seatLimitOverride !== undefined && o.seatLimitOverride !== null ? o.seatLimitOverride : (plan?.seatLimit ?? null);
    if (base === null) return null;
    const extra = (o.addonIds ?? [])
      .map((aid) => this.addonsCatalog().find((a) => a.id === aid)?.extraSeats || 0)
      .reduce((s, n) => s + n, 0);
    return base + extra;
  }

  orgSeatsUsed(o: Org): number {
    return this.state().users.filter((u) => u.orgId === o.id && (u.active || u.invitePending)).length;
  }

  orgFeatures(o: Org): { feature: PlanFeature; label: string; source: 'plan' | 'addon' }[] {
    const plan = this.state().plans.find((p) => p.id === o.planId);
    const out = new Map<PlanFeature, 'plan' | 'addon'>();
    for (const f of plan?.features ?? []) out.set(f, 'plan');
    for (const aid of o.addonIds ?? []) {
      const ad = this.addonsCatalog().find((a) => a.id === aid);
      if (ad?.feature && !out.has(ad.feature)) out.set(ad.feature, 'addon');
    }
    return [...out.entries()].map(([feature, source]) => ({ feature, label: FEATURE_LABELS[feature], source }));
  }

  hasFeature(o: Org, f: PlanFeature): boolean {
    return this.orgFeatures(o).some((x) => x.feature === f);
  }

  addonMrr(o: Org): number {
    return (o.addonIds ?? [])
      .map((aid) => this.addonsCatalog().find((a) => a.id === aid)?.priceInrMonthly || 0)
      .reduce((s, n) => s + n, 0);
  }

  setOrgAddons(orgId: string, addonIds: string[], reason: string): void {
    if (!this.can('plans.write') && !this.can('orgs.write')) {
      this.guard('plans.write');
      return;
    }
    const o = this.state().orgs.find((x) => x.id === orgId);
    if (!o) return;
    const prev = o.addonIds ?? [];
    this.submitChange(
      'org_addons',
      orgId,
      `Update add-ons for ${orgId}`,
      [{ field: 'Add-ons', from: prev.join(', ') || 'None', to: addonIds.join(', ') || 'None' }],
      { addonIds, seatLimitOverride: o.seatLimitOverride ?? null },
      reason
    );
  }

  setSeatOverride(orgId: string, seatLimitOverride: number | null, reason: string): void {
    if (!this.can('plans.write') && !this.can('orgs.write')) {
      this.guard('plans.write');
      return;
    }
    const o = this.state().orgs.find((x) => x.id === orgId);
    if (!o) return;
    this.submitChange(
      'org_addons',
      orgId,
      `Set seat override on ${orgId}`,
      [{ field: 'Seat limit override', from: o.seatLimitOverride == null ? 'Plan default' : String(o.seatLimitOverride), to: seatLimitOverride == null ? 'Plan default' : String(seatLimitOverride) }],
      { addonIds: o.addonIds ?? [], seatLimitOverride },
      reason
    );
  }

  private applyOrgAddons(orgId: string, addonIds: string[], seatLimitOverride: number | null | undefined, reason: string): void {
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, addonIds, seatLimitOverride: seatLimitOverride ?? null } : o)),
    }));
    this.pushAudit('org.addons.updated', orgId, `addons=[${addonIds.join(', ')}], seatOverride=${seatLimitOverride ?? 'default'}`, reason);
    this.notify('Updated org add-ons & seat limit');
  }

  // --- ROI Analytics ---
  orgRoi(orgId: string, monthsLimit?: number): {
    revenue: number; vendorCost: number; exemptCost: number; cost: number; margin: number; marginPct: number | null; roiPct: number | null;
    telecom: number; stt: number; llm: number; tts: number; sts: number; analysis: number;
  } {
    let rows = this.state().monthlyUsage.filter((m) => m.orgId === orgId).sort((a, b) => b.month.localeCompare(a.month));
    if (monthsLimit && monthsLimit > 0) {
      const keepMonths = new Set([...new Set(this.state().monthlyUsage.map((m) => m.month))].sort((a, b) => b.localeCompare(a)).slice(0, monthsLimit));
      rows = rows.filter((r) => keepMonths.has(r.month));
    }
    const agg = rows.reduce(
      (a, m) => ({
        rev: a.rev + m.revenueInr,
        tel: a.tel + m.costTelecomInr,
        stt: a.stt + m.costSttInr,
        llm: a.llm + m.costLlmInr,
        tts: a.tts + m.costTtsInr,
        sts: a.sts + (m.costStsInr || 0),
        ana: a.ana + (m.costAnalysisInr || 0),
        exCost: a.exCost + m.exemptCostInr,
      }),
      { rev: 0, tel: 0, stt: 0, llm: 0, tts: 0, sts: 0, ana: 0, exCost: 0 }
    );
    const vendorCost = agg.tel + agg.stt + agg.llm + agg.tts + agg.sts + agg.ana;
    const cost = vendorCost + agg.exCost;
    const margin = agg.rev - cost;
    return {
      revenue: agg.rev,
      vendorCost,
      exemptCost: agg.exCost,
      cost,
      margin,
      marginPct: agg.rev ? Math.round((margin / agg.rev) * 1000) / 10 : null,
      roiPct: cost ? Math.round((margin / cost) * 1000) / 10 : null,
      telecom: agg.tel,
      stt: agg.stt,
      llm: agg.llm,
      tts: agg.tts,
      sts: agg.sts,
      analysis: agg.ana,
    };
  }

  portfolioRoi(monthsLimit?: number): {
    revenue: number; customerCost: number; internalCost: number; totalCost: number; margin: number; marginPct: number | null; roiPct: number | null;
  } {
    const internalIds = new Set(this.state().orgs.filter((o) => o.type === 'internal').map((o) => o.id));
    let rows = this.state().monthlyUsage;
    if (monthsLimit && monthsLimit > 0) {
      const keepMonths = new Set([...new Set(rows.map((m) => m.month))].sort((a, b) => b.localeCompare(a)).slice(0, monthsLimit));
      rows = rows.filter((r) => keepMonths.has(r.month));
    }
    let revenue = 0;
    let customerCost = 0;
    let internalCost = 0;
    for (const m of rows) {
      const v = this.vendorCost(m) + m.exemptCostInr;
      if (internalIds.has(m.orgId)) {
        internalCost += v;
      } else {
        revenue += m.revenueInr;
        customerCost += v;
      }
    }
    const totalCost = customerCost + internalCost;
    const margin = revenue - totalCost;
    return {
      revenue,
      customerCost,
      internalCost,
      totalCost,
      margin,
      marginPct: revenue ? Math.round((margin / revenue) * 1000) / 10 : null,
      roiPct: totalCost ? Math.round((margin / totalCost) * 1000) / 10 : null,
    };
  }

  private lotStatus(rem: number, expiresAt: string | null): CreditLot['status'] {
    if (rem <= 0) return 'consumed';
    const d = this.daysUntil(expiresAt);
    if (d !== null && d < 0) return 'expired';
    if (d !== null && d <= 7) return 'expiring_soon';
    return 'active';
  }

  private applyExtendAccess(orgId: string, newDate: string, onExpiryAction: OnExpiryAction, reason: string): void {
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) =>
        o.id === orgId ? { ...o, accessValidUntil: newDate, onExpiryAction, status: o.status === 'suspended' ? 'active' : o.status } : o
      ),
      creditLots: st.creditLots.map((l) =>
        l.orgId === orgId && l.minutesRemaining > 0 && l.expiresAt
          ? { ...l, expiresAt: newDate, status: this.lotStatus(l.minutesRemaining, newDate) }
          : l
      ),
    }));
    this.pushAudit('org.access.extended', orgId, `${newDate} (${onExpiryAction})`, reason);
    this.notify(`Access extended to ${newDate}`);
  }

  private applyOrgSettings(orgId: string, patch: { accessPolicy?: OrgAccessPolicy; domains?: string[]; ssoMode?: Org['ssoMode']; accountOwnerStaffId?: string; status?: OrgStatus }, reason: string): void {
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, ...patch } : o)),
    }));
    this.pushAudit('org.settings.updated', orgId, patch.status ? `status -> ${patch.status}` : 'Org config', reason);
    this.notify('Organization updated');
  }

  // --- Users ---
  private applyUserRole(userId: string, role: CustomerRole, reason: string): void {
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, role } : x)),
    }));
    this.pushAudit('user.role.updated', u.orgId, `${u.email} -> ${role}`, reason);
    this.notify(`${u.email} -> ${this.customerRoleLabel(role)}`);
  }

  private applyUserActive(userId: string, next: boolean, reason: string): void {
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, active: next } : x)),
    }));
    this.pushAudit(next ? 'user.reactivated' : 'user.deactivated', u.orgId, u.email, reason);
    this.notify(`${u.email} ${next ? 'reactivated' : 'deactivated'}`);
  }

  resetUserMfa(userId: string, reason: string): void {
    if (!this.guard('users.write')) return;
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, mfaEnabled: false } : x)),
    }));
    this.pushAudit('user.mfa.reset', u.orgId, u.email, reason);
    this.notify(`MFA reset for ${u.email}`);
  }

  forceReinvite(userId: string): void {
    if (!this.guard('users.write')) return;
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, invitePending: true } : x)),
    }));
    this.pushAudit('user.reinvite.forced', u.orgId, u.email, 'Support sent invite link');
    this.notify(`Re-invite sent to ${u.email}`);
  }

  unlockLastAdmin(orgId: string, targetEmail: string, reason: string): void {
    if (!this.guard('users.write')) return;
    const members = this.state().users.filter((u) => u.orgId === orgId);
    if (members.some((u) => u.active && u.role === 'org_admin')) {
      this.notify('Org still has an active owner; unlock is only for locked-out orgs', 'err');
      return;
    }
    if (!members.some((u) => u.email === targetEmail)) {
      this.notify(`${targetEmail} is not a member of this org`, 'err');
      return;
    }
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, lastAdminUnlocked: true } : o)),
      users: st.users.map((u) => (u.orgId === orgId && u.email === targetEmail ? { ...u, active: true, role: 'org_admin' as CustomerRole } : u)),
    }));
    this.pushAudit('org.last_admin.unlocked', orgId, targetEmail, reason);
    this.notify(`Unlocked owner ${targetEmail}`, 'warn');
  }

  // --- Plans & Credits ---
  private applySavePlan(plan: Plan): void {
    const exists = this.state().plans.some((p) => p.id === plan.id);
    this.state.update((st) => ({
      ...st,
      plans: exists ? st.plans.map((p) => (p.id === plan.id ? plan : p)) : [...st.plans, plan],
    }));
    this.pushAudit(exists ? 'plan.updated' : 'plan.created', 'global', plan.name, `${plan.includedMinutes}m / ${plan.defaultTenureDays ?? '∞'}d`);
    this.notify(`Saved "${plan.name}"`);
  }

  private applyAssignPlan(orgId: string, planId: string, effective: 'now' | 'next_period', accessValidUntil: string | null, reason: string): void {
    const plan = this.state().plans.find((p) => p.id === planId);
    if (!plan) return;
    const validDate = accessValidUntil ?? (plan.defaultTenureDays ? addDaysIso(plan.defaultTenureDays) : null);
    const newLot: CreditLot | null = effective === 'now'
      ? {
          id: newId('lot'),
          orgId,
          source: 'plan',
          label: `${plan.name} Pool`,
          minutesTotal: plan.includedMinutes,
          minutesRemaining: plan.includedMinutes,
          grantedAt: new Date().toISOString().slice(0, 10),
          expiresAt: validDate,
          status: this.lotStatus(plan.includedMinutes, validDate),
        }
      : null;

    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) =>
        o.id === orgId
          ? {
              ...o,
              planId: plan.id,
              accessValidUntil: validDate ?? o.accessValidUntil,
              minutesIncluded: effective === 'now' ? plan.includedMinutes : o.minutesIncluded,
              minutesUsed: effective === 'now' ? 0 : o.minutesUsed,
              autoTopUp: plan.overagePolicy === 'allow',
            }
          : o
      ),
      creditLots: newLot ? [newLot, ...st.creditLots] : st.creditLots,
      planHistory: (() => {
        const start = effective === 'now' ? new Date().toISOString().slice(0, 10) : (this.state().orgs.find((x) => x.id === orgId)?.accessValidUntil || new Date().toISOString().slice(0, 10));
        const closed = (st.planHistory ?? []).map((h) => (h.orgId === orgId && h.to === null ? { ...h, to: start } : h));
        return [{ id: newId('ph'), orgId, planId: plan.id, planName: plan.name, from: start, to: null, by: this.activeStaff().email, reason }, ...closed];
      })(),
      ledger:
        effective === 'now'
          ? [
              {
                id: newId('led'),
                orgId,
                kind: 'plan_grant',
                minutesDelta: plan.includedMinutes,
                amountInr: plan.priceInr,
                expiresAt: validDate,
                actor: this.activeStaff().email,
                reason: `Assigned ${plan.name} (valid ${validDate || 'unlimited'}): ${reason}`,
                timestamp: new Date().toISOString(),
              },
              ...st.ledger,
            ]
          : st.ledger,
    }));
    this.pushAudit('org.plan.assigned', orgId, `${plan.name} (until ${validDate || '∞'})`, reason);
    this.notify(`Assigned ${plan.name}`);
  }

  // --- Change requests (super admin = final confirmation) ---
  /** Applies now for a super admin (or in MVP where Approvals is hidden); otherwise queues for sign-off. */
  private submitChange(kind: ChangeKind, orgId: string, summary: string, diff: ApprovalItem['diff'], payload: Record<string, unknown>, reason: string): 'applied' | 'queued' {
    if (this.isSuperAdmin() || !this.isFull()) {
      this.applyChange(kind, orgId, payload, reason);
      return 'applied';
    }
    const me = this.activeStaff();
    const apr: ApprovalItem = {
      id: newId('apr'),
      orgId,
      kind,
      summary,
      diff,
      payload,
      reason,
      requesterStaffId: me.id,
      requesterEmail: me.email,
      requestedAt: new Date().toISOString(),
      priorApprovals: [],
      status: 'pending',
    };
    this.state.update((st) => ({ ...st, approvals: [apr, ...st.approvals] }));
    this.pushAudit('change.requested', orgId, summary, reason);
    this.notify('Sent to Approvals for super admin confirmation', 'warn');
    return 'queued';
  }

  private applyChange(kind: ChangeKind, orgId: string, p: Record<string, any>, reason: string): void {
    switch (kind) {
      case 'org_status':
      case 'org_settings':
        return this.applyOrgSettings(orgId, p, reason);
      case 'org_access':
        return this.applyExtendAccess(orgId, p['accessValidUntil'], p['onExpiryAction'], reason);
      case 'org_addons':
        return this.applyOrgAddons(orgId, p['addonIds'] as string[], p['seatLimitOverride'], reason);
      case 'bulk_org_access':
        return this.applyBulkExtendAccess(p['orgIds'] as string[], p['accessValidUntil'], p['onExpiryAction'], reason);
      case 'plan_assign':
        return this.applyAssignPlan(orgId, p['planId'], p['effective'], p['accessValidUntil'], reason);
      case 'plan_save':
        return this.applySavePlan(p['plan'] as Plan);
      case 'user_role':
        return this.applyUserRole(p['userId'], p['role'], reason);
      case 'user_status':
        return this.applyUserActive(p['userId'], p['active'], reason);
      case 'user_add':
        return this.applyUserAdd(orgId, p as { email: string; name: string; role: CustomerRole; subOrgId?: string; externalId?: string }, reason);
      case 'user_remove':
        return this.applyUserRemove(p['userId'], reason);
    }
  }

  isOwnRequest(apr: Pick<ApprovalItem, 'requesterStaffId'>): boolean {
    return apr.requesterStaffId === this.activeStaffId();
  }

  /** Super admin gives the final call; an admin can add a first review once. */
  canDecide(apr: ApprovalItem): boolean {
    if (apr.status !== 'pending' || !this.can('approvals.decide') || this.isOwnRequest(apr)) return false;
    if (this.isSuperAdmin()) return true;
    return this.activeStaff().role === 'admin' && !apr.priorApprovals.some((x) => x.byStaffId === this.activeStaffId());
  }

  decideApproval(approvalId: string, decision: 'approved' | 'rejected', note: string): void {
    const apr = this.state().approvals.find((a) => a.id === approvalId);
    if (!apr || !this.guard('approvals.decide')) return;
    if (!this.canDecide(apr)) {
      this.notify('You cannot decide this request', 'err');
      return;
    }
    const me = this.activeStaff();
    const now = new Date().toISOString();
    if (!this.isSuperAdmin() && decision === 'approved') {
      this.state.update((st) => ({
        ...st,
        approvals: st.approvals.map((a) =>
          a.id === approvalId ? { ...a, priorApprovals: [...a.priorApprovals, { byStaffId: me.id, byEmail: me.email, at: now, note }] } : a
        ),
      }));
      this.pushAudit('change.reviewed', apr.orgId, apr.summary, note);
      this.notify('Reviewed · waiting for super admin confirmation');
      return;
    }
    if (decision === 'approved') this.applyChange(apr.kind, apr.orgId, apr.payload, `${apr.reason} (approved by ${me.email})`);
    this.state.update((st) => ({
      ...st,
      approvals: st.approvals.map((a) =>
        a.id === approvalId ? { ...a, status: decision, decidedByEmail: me.email, decidedAt: now, decisionNote: note } : a
      ),
    }));
    this.pushAudit(`change.${decision}`, apr.orgId, apr.summary, note || apr.reason);
    this.notify(`Request ${decision}`, decision === 'approved' ? 'ok' : 'warn');
  }

  // --- Public change entry points ---
  extendOrgAccess(orgId: string, newDate: string, onExpiryAction: OnExpiryAction, reason: string): void {
    if (!this.guard('orgs.write')) return;
    const o = this.state().orgs.find((x) => x.id === orgId);
    this.submitChange('org_access', orgId, `Set ${orgId} access until ${newDate}`,
      [{ field: 'Access valid until', from: o?.accessValidUntil || 'Perpetual', to: newDate }, { field: 'On expiry', from: o?.onExpiryAction || '', to: onExpiryAction }],
      { accessValidUntil: newDate, onExpiryAction }, reason);
  }

  updateOrgSettings(orgId: string, patch: { accessPolicy?: OrgAccessPolicy; domains?: string[]; ssoMode?: Org['ssoMode']; accountOwnerStaffId?: string; status?: OrgStatus }, reason: string): void {
    if (!this.guard('orgs.write')) return;
    const o = this.state().orgs.find((x) => x.id === orgId);
    if (!o) return;
    const nextPolicy: OrgAccessPolicy = patch.accessPolicy ?? o.accessPolicy;
    const normalizedPatch: typeof patch = { ...patch };
    if (patch.accessPolicy !== undefined || patch.domains !== undefined) {
      if (nextPolicy === 'email_only') {
        normalizedPatch.domains = [];
      } else {
        const cleaned = (patch.domains ?? o.domains).map(normalizeDomain).filter(Boolean);
        if (!cleaned.length) {
          this.notify('At least one verified corporate domain is required', 'err');
          return;
        }
        for (const d of cleaned) {
          if (!isValidDomain(d)) {
            this.notify(`Invalid domain: ${d}`, 'err');
            return;
          }
          if (isPublicEmailDomain(d)) {
            this.notify(`Public domain (${d}) cannot be granted full-org access. Use Email-only access instead.`, 'err');
            return;
          }
        }
        normalizedPatch.domains = cleaned;
      }
      normalizedPatch.accessPolicy = nextPolicy;
    }
    const diff: ApprovalItem['diff'] = [];
    if (normalizedPatch.status && normalizedPatch.status !== o.status) diff.push({ field: 'Status', from: o.status, to: normalizedPatch.status });
    if (normalizedPatch.accessPolicy && normalizedPatch.accessPolicy !== o.accessPolicy)
      diff.push({
        field: 'Access policy',
        from: o.accessPolicy === 'domain_verified' ? 'Verified domains' : 'Invited emails only',
        to: normalizedPatch.accessPolicy === 'domain_verified' ? 'Verified domains' : 'Invited emails only',
      });
    if (normalizedPatch.ssoMode && normalizedPatch.ssoMode !== o.ssoMode) diff.push({ field: 'Login mode', from: o.ssoMode, to: normalizedPatch.ssoMode });
    if (normalizedPatch.accountOwnerStaffId && normalizedPatch.accountOwnerStaffId !== o.accountOwnerStaffId)
      diff.push({ field: 'Account owner', from: this.staffEmail(o.accountOwnerStaffId), to: this.staffEmail(normalizedPatch.accountOwnerStaffId) });
    if (normalizedPatch.domains && normalizedPatch.domains.join(',') !== o.domains.join(','))
      diff.push({ field: 'Domains', from: o.domains.join(', ') || 'None', to: normalizedPatch.domains.join(', ') || 'None' });
    if (!diff.length) {
      this.notify('Nothing changed');
      return;
    }
    const kind: ChangeKind = normalizedPatch.status ? 'org_status' : 'org_settings';
    const summary = normalizedPatch.status
      ? `${normalizedPatch.status === 'active' ? 'Reactivate' : normalizedPatch.status === 'suspended' ? 'Suspend' : 'Close'} ${orgId}`
      : `Update settings of ${orgId}`;
    this.submitChange(kind, orgId, summary, diff, normalizedPatch, reason);
  }

  updateUserRole(userId: string, role: CustomerRole, reason: string): void {
    if (!this.guard('users.write')) return;
    const u = this.state().users.find((x) => x.id === userId);
    if (!u || u.role === role) return;
    this.submitChange('user_role', u.orgId, `Change ${u.email} role to ${this.customerRoleLabel(role)}`,
      [{ field: 'Role', from: this.customerRoleLabel(u.role), to: this.customerRoleLabel(role) }], { userId, role }, reason);
  }

  toggleUserActive(userId: string, reason: string): void {
    if (!this.guard('users.write')) return;
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.submitChange('user_status', u.orgId, `${u.active ? 'Deactivate' : 'Reactivate'} ${u.email}`,
      [{ field: 'Status', from: u.active ? 'Active' : 'Inactive', to: u.active ? 'Inactive' : 'Active' }], { userId, active: !u.active }, reason);
  }

  addUserToOrg(input: { orgId: string; subOrgId?: string; email: string; name: string; role: CustomerRole; externalId?: string }, reason: string): CustomerUser | null {
    if (!this.guard('users.write')) return null;
    const org = this.state().orgs.find((o) => o.id === input.orgId);
    if (!org) return null;
    const email = normalizeEmail(input.email);
    const name = input.name.trim();
    if (!name || !isValidEmail(email)) {
      this.notify('Valid full name and email are required', 'err');
      return null;
    }
    const subs = this.orgSubOrgs(org.id);
    const resolvedSubOrgId = (input.subOrgId && subs.some((s) => s.id === input.subOrgId) ? input.subOrgId : this.defaultSubOrg(org.id)?.id) ?? `${org.id}01`;
    const extId = input.externalId?.trim() || undefined;
    if (extId) {
      const existingExt = this.state().users.find((u) => u.orgId === org.id && u.externalId === extId);
      if (existingExt) {
        this.notify(`Already exists (idempotent): ${existingExt.id}`, 'warn');
        return existingExt;
      }
    }
    if (this.state().users.some((u) => u.orgId === org.id && normalizeEmail(u.email) === email)) {
      this.notify(`${email} is already a member of ${org.name}`, 'err');
      return null;
    }
    const limit = this.orgSeatLimit(org);
    const used = this.orgSeatsUsed(org);
    if (limit !== null && used >= limit) {
      this.notify(`Seat limit reached (${used}/${limit}). Add the Extra seats add-on or raise the plan limit.`, 'err');
      return null;
    }
    const domain = email.split('@')[1] || '';
    const domainMatch = org.domains.some((d) => domain === d.toLowerCase());
    if (org.accessPolicy === 'domain_verified' && !domainMatch && org.domains.length) {
      this.notify(`Note: ${domain} is outside verified domain(s) ${org.domains.join(', ')}`, 'warn');
    }
    this.submitChange(
      'user_add',
      org.id,
      `Add ${email} as ${this.customerRoleLabel(input.role)} to ${resolvedSubOrgId}`,
      [{ field: 'Member', from: `${used}/${limit ?? '∞'} seats`, to: `${email} (${this.customerRoleLabel(input.role)} · ${resolvedSubOrgId})` }],
      { email, name, role: input.role, subOrgId: resolvedSubOrgId, externalId: extId },
      reason
    );
    return this.state().users.find((u) => u.orgId === org.id && normalizeEmail(u.email) === email) ?? null;
  }

  private applyUserAdd(orgId: string, p: { email: string; name: string; role: CustomerRole; subOrgId?: string; externalId?: string }, reason: string): void {
    const subs = this.orgSubOrgs(orgId);
    const subOrgId = (p.subOrgId && subs.some((s) => s.id === p.subOrgId) ? p.subOrgId : this.defaultSubOrg(orgId)?.id) ?? `${orgId}01`;
    const newUser: CustomerUser = {
      id: newUserId(subOrgId, this.state().users.map((u) => u.id)),
      externalId: p.externalId,
      name: p.name,
      email: p.email,
      orgId,
      subOrgId,
      role: p.role,
      scope: 'all',
      viewPii: p.role === 'org_admin',
      active: true,
      mfaEnabled: false,
      invitePending: true,
      lastActive: 'Pending',
      createdAt: new Date().toISOString().slice(0, 10),
      createdBy: this.activeStaff().email,
    };
    this.state.update((st) => ({ ...st, users: [newUser, ...st.users] }));
    this.pushAudit('user.added', orgId, `${newUser.email} (${newUser.role}, sub=${subOrgId}, id=${newUser.id})`, reason);
    this.notify(`Added ${newUser.email} (${newUser.id}) to ${this.orgName(orgId)}`);
  }

  removeUserFromOrg(userId: string, reason: string): boolean {
    if (!this.guard('users.write')) return false;
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return false;
    if (u.role === 'org_admin' && u.active) {
      const otherAdmins = this.state().users.filter((x) => x.orgId === u.orgId && x.id !== u.id && x.active && x.role === 'org_admin');
      if (otherAdmins.length === 0) {
        this.notify('Assign another Org Admin first', 'err');
        return false;
      }
    }
    this.submitChange(
      'user_remove',
      u.orgId,
      `Remove ${u.email} from ${u.orgId}`,
      [{ field: 'Membership', from: `${u.email} (${this.customerRoleLabel(u.role)})`, to: 'Removed' }],
      { userId },
      reason
    );
    return true;
  }

  private applyUserRemove(userId: string, reason: string): void {
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.filter((x) => x.id !== userId),
    }));
    this.pushAudit('user.removed', u.orgId, `${u.email} (${u.id})`, reason);
    this.notify(`Removed ${u.email} from ${this.orgName(u.orgId)}`);
  }

  savePlan(plan: Plan, reason = 'Plan catalog update'): void {
    if (!this.guard('plans.write')) return;
    const old = this.state().plans.find((p) => p.id === plan.id);
    const fmt = (p?: Plan) => (p ? `${p.billing === 'subscription' ? `Subscription ${p.termMonths ?? 12}mo` : 'Monthly renewal'} · ${p.includedMinutes}m · ₹${p.priceInr}` : '—');
    this.submitChange('plan_save', 'global', `${old ? 'Edit' : 'Create'} plan ${plan.id}`, [{ field: plan.name, from: fmt(old), to: fmt(plan) }], { plan }, reason);
  }

  assignPlanToOrg(orgId: string, planId: string, effective: 'now' | 'next_period', accessValidUntil: string | null, reason: string): void {
    if (!this.guard('plans.write') && !this.can('orgs.write')) return;
    const o = this.state().orgs.find((x) => x.id === orgId);
    this.submitChange('plan_assign', orgId, `Assign ${planId} to ${orgId}`,
      [{ field: 'Plan', from: o?.planId || '', to: planId }, { field: 'Effective', from: '', to: effective === 'now' ? 'Immediately' : 'Next cycle' }, { field: 'Access valid until', from: o?.accessValidUntil || 'Perpetual', to: accessValidUntil || 'Plan default' }],
      { planId, effective, accessValidUntil }, reason);
  }

  /** Vendor cost of a usage row: telco + engine (STS or STT/LLM/TTS) + post-call analysis. */
  vendorCost(m: MonthlyUsage): number {
    return m.costTelecomInr + m.costSttInr + m.costLlmInr + m.costTtsInr + (m.costStsInr || 0) + (m.costAnalysisInr || 0);
  }

  /** Estimated month-to-date cost of an agent: telco + engine per minute + analysis per call. */
  agentCost(a: OrgAgent): { telco: number; engine: number; analysis: number; total: number; perMin: number } {
    const telco = a.minutesMtd * TELCO_RATE_INR_PER_MIN;
    const engine = a.minutesMtd * ENGINE_RATE_INR_PER_MIN[a.preset];
    const analysis = a.callsMtd * ANALYSIS_INR_PER_CALL;
    const total = telco + engine + analysis;
    return { telco, engine, analysis, total, perMin: a.minutesMtd ? total / a.minutesMtd : 0 };
  }

  /** Starts a timed support session and opens the customer's Echo portal (agents by default). */
  openCustomerPortal(orgId: string, reason: string, durationMin: 15 | 30 | 60, path = '/agents'): void {
    const existing = this.activeSession();
    const sess = existing && existing.orgId === orgId ? existing : this.startSupportSession(orgId, reason, durationMin, true);
    if (!sess) return;
    this.pushAudit('customer_portal.opened', orgId, path, reason, true);
    window.open(`${ECHO_PORTAL_URL}${path}`, '_blank', 'noopener');
  }

  /** Deduct minutes from live lots, earliest expiry first. */
  private consumeLots(lots: CreditLot[], orgId: string, minutes: number): CreditLot[] {
    let left = minutes;
    const order = this.liveLots(orgId).map((l) => l.id);
    const byId = new Map(lots.map((l) => [l.id, l]));
    for (const id of order) {
      if (left <= 0) break;
      const l = byId.get(id)!;
      const take = Math.min(left, l.minutesRemaining);
      left -= take;
      const rem = l.minutesRemaining - take;
      byId.set(id, { ...l, minutesRemaining: rem, status: this.lotStatus(rem, l.expiresAt) });
    }
    return lots.map((l) => byId.get(l.id)!);
  }

  // --- Retention ---
  updateRetention(policy: RetentionPolicy, reason: string): void {
    if (!this.guard('retention.write')) return;
    const updated = { ...policy, updatedAt: new Date().toISOString().slice(0, 10), updatedBy: this.activeStaff().email };
    this.state.update((st) => ({
      ...st,
      retentionPolicies: st.retentionPolicies.map((r) => (r.orgId === policy.orgId ? updated : r)),
    }));
    this.pushAudit('retention.policy.updated', policy.orgId, `Legal hold: ${policy.legalHold}`, reason);
    this.notify('Retention policy saved');
  }

  /** Dry-run: artifacts older than each TTL. Demo volume model; prod would count rows past `createdAt + ttl`. */
  previewPurge(orgId: string): { uploads: number; exports: number; recordings: number; transcripts: number; outputs: number; total: number } {
    const pol = this.state().retentionPolicies.find((r) => r.orgId === orgId);
    const org = this.state().orgs.find((o) => o.id === orgId);
    if (!pol || !org) return { uploads: 0, exports: 0, recordings: 0, transcripts: 0, outputs: 0, total: 0 };
    const ageDays = Math.max(0, -(this.daysUntil(org.createdAt) ?? 0));
    const perDay = Math.max(1, Math.round(org.calls7d / 7));
    const past = (ttl: number, ratio: number) => Math.round(Math.max(0, ageDays - ttl) * perDay * ratio);
    const r = {
      uploads: past(pol.uploadsDays, 0.05),
      exports: past(pol.exportsDays, 0.03),
      recordings: past(pol.recordingsDays, 1),
      transcripts: past(pol.transcriptsDays, 1),
      outputs: past(pol.callOutputsDays, 1),
    };
    return { ...r, total: r.uploads + r.exports + r.recordings + r.transcripts + r.outputs };
  }

  /** Queues a purge for the nightly run; nothing is deleted at click time. */
  schedulePurge(orgId: string): void {
    if (!this.guard('retention.write')) return;
    const pol = this.state().retentionPolicies.find((r) => r.orgId === orgId);
    const blocked = !!pol?.legalHold;
    const p = this.previewPurge(orgId);
    const runAt = new Date();
    runAt.setDate(runAt.getDate() + 1);
    runAt.setHours(2, 0, 0, 0);
    const job = {
      id: 'pj_' + Math.random().toString(36).slice(2, 8),
      orgId,
      orgName: this.orgName(orgId),
      status: blocked ? ('blocked_legal_hold' as const) : ('scheduled' as const),
      itemsDeleted: 0,
      artifactsSummary: blocked
        ? 'Blocked by active Legal Hold'
        : `${p.total} eligible: ${p.recordings} recordings, ${p.transcripts} transcripts, ${p.outputs} outputs, ${p.uploads} uploads, ${p.exports} exports`,
      scheduledBy: this.activeStaff().email,
      runAt: blocked ? new Date().toISOString() : runAt.toISOString(),
    };
    this.state.update((st) => ({ ...st, purgeJobs: [job, ...st.purgeJobs] }));
    this.pushAudit(blocked ? 'retention.purge.blocked' : 'retention.purge.scheduled', orgId, `${p.total} artifacts`, blocked ? 'Legal Hold active' : 'Scheduled for nightly run');
    this.notify(blocked ? 'Purge blocked by Legal Hold' : `Purge of ${p.total} artifacts scheduled for 02:00`, blocked ? 'warn' : 'ok');
  }

  // --- Support Sessions & Exempt Calling ---
  startSupportSession(orgId: string, reason: string, durationMin: 15 | 30 | 60, notifyAdmins: boolean): SupportSession | null {
    if (!this.guard('sessions.start')) return null;
    const now = Date.now();
    const me = this.activeStaff();
    const sess: SupportSession = {
      id: 'sess_' + Math.random().toString(36).slice(2, 8),
      orgId,
      staffId: me.id,
      staffName: me.name,
      reason: reason.trim(),
      durationMin,
      notifyAdmins,
      startedAt: now,
      expiresAt: now + durationMin * 60_000,
      status: 'active',
      testCallsRun: 0,
    };
    this.state.update((st) => ({
      ...st,
      sessions: [
        sess,
        ...st.sessions.map((s) => (s.status === 'active' && s.staffId === me.id ? { ...s, status: 'ended' as const, endedAt: now } : s)),
      ],
    }));
    this.pushAudit('support_session.started', orgId, `${durationMin}m (notify=${notifyAdmins})`, reason);
    this.notify(`Support session started for ${this.orgName(orgId)}`);
    return sess;
  }

  endSupportSession(): void {
    const active = this.activeSession();
    if (!active) return;
    const now = Date.now();
    this.state.update((st) => ({
      ...st,
      sessions: st.sessions.map((s) => (s.id === active.id ? { ...s, status: 'ended', endedAt: now } : s)),
    }));
    this.pushAudit('support_session.ended', active.orgId, active.id, 'Ended by staff');
    this.notify('Support session ended');
  }

  createAgentInSession(orgId: string, name: string, template: string): void {
    if (!this.guard('agents.build')) return;
    const me = this.activeStaff();
    const ag = {
      id: 'ag_' + Math.random().toString(36).slice(2, 8),
      orgId,
      name: name.trim(),
      template,
      engine: 'Balanced: Gemini Live (STS)',
      preset: 'balanced' as const,
      callsMtd: 0,
      minutesMtd: 0,
      status: 'draft' as const,
      createdByStaff: me.email,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    this.state.update((st) => ({ ...st, agents: [ag, ...st.agents] }));
    this.pushAudit('support_session.agent_created', orgId, `${ag.name} (${template})`, 'Created in support session');
    this.notify(`Draft agent "${ag.name}" created`);
  }

  runExemptTestCall(orgId: string, agentName: string, durationMin = 3): void {
    const active = this.activeSession();
    const me = this.activeStaff();
    const org = this.state().orgs.find((o) => o.id === orgId);
    if (org?.type !== 'internal' && (!active || active.orgId !== orgId)) {
      this.notify('Exempt calls need your active support session on this org', 'err');
      return;
    }
    const costInr = Math.round(durationMin * 3.5);
    const led: LedgerEntry = {
      id: newId('led'),
      orgId,
      kind: 'exempt_usage',
      minutesDelta: 0,
      exemptMinutes: durationMin,
      amountInr: 0,
      internalCostInr: costInr,
      actor: me.email,
      reason: `Exempt test call: ${agentName} (0 customer min · ${this.fmtInr(costInr)} internal)`,
      timestamp: new Date().toISOString(),
    };
    this.state.update((st) => ({
      ...st,
      ledger: [led, ...st.ledger],
      sessions: active
        ? st.sessions.map((s) => (s.id === active.id ? { ...s, testCallsRun: s.testCallsRun + 1 } : s))
        : st.sessions,
    }));
    this.pushAudit('support_session.test_call_exempt', orgId, `${agentName} (${durationMin}m)`, 'billing_exempt -> 0 customer min', true);
    this.notify(`Exempt call logged: 0 min billed · ${this.fmtInr(costInr)} cost`);
  }

  updateFlag(
    key: string,
    patch: {
      enabled?: boolean;
      rolloutPct?: number;
      targetOrgIds?: string[];
      targetMode?: 'all' | 'segments' | 'orgs';
      targetSegments?: OrgSegment[];
      excludeOrgIds?: string[];
    }
  ): void {
    if (!this.guard('flags.write')) return;
    const me = this.activeStaff();
    this.state.update((st) => ({
      ...st,
      flags: st.flags.map((f) =>
        f.key === key ? { ...f, ...patch, updatedBy: me.email, updatedAt: new Date().toISOString() } : f
      ),
    }));
    this.pushAudit('feature_flag.updated', 'global', key, JSON.stringify(patch));
    this.notify(`Updated "${key}"`);
  }

  // --- Hyperscale Navigation, Saved Views, Structured Query & Bulk Operations ---
  isPinnedOrg(orgId: string): boolean {
    return (this.state().pinnedOrgIds ?? []).includes(orgId);
  }

  togglePinOrg(orgId: string): void {
    const pinned = this.isPinnedOrg(orgId);
    this.state.update((st) => {
      const cur = st.pinnedOrgIds ?? [];
      return {
        ...st,
        pinnedOrgIds: pinned ? cur.filter((id) => id !== orgId) : [orgId, ...cur.filter((id) => id !== orgId)],
      };
    });
    this.notify(pinned ? `Unpinned ${orgId}` : `Pinned ${orgId}`);
  }

  recordRecentOrg(orgId: string): void {
    if (!orgId) return;
    const cur = this.state().recentOrgIds ?? [];
    if (cur[0] === orgId) return;
    this.state.update((st) => ({
      ...st,
      recentOrgIds: [orgId, ...(st.recentOrgIds ?? []).filter((id) => id !== orgId)].slice(0, 8),
    }));
  }

  recordRecentUser(userId: string): void {
    if (!userId) return;
    const cur = this.state().recentUserIds ?? [];
    if (cur[0] === userId) return;
    this.state.update((st) => ({
      ...st,
      recentUserIds: [userId, ...(st.recentUserIds ?? []).filter((id) => id !== userId)].slice(0, 8),
    }));
  }

  saveView(scope: 'orgs' | 'users', name: string, query: string, chip?: string): void {
    const clean = name.trim();
    if (!clean) return;
    const view: SavedView = {
      id: newId('sv'),
      scope,
      name: clean,
      query: query.trim(),
      chip,
      createdBy: this.activeStaff().email,
    };
    this.state.update((st) => ({ ...st, savedViews: [view, ...(st.savedViews ?? [])] }));
    this.notify(`Saved view "${clean}"`);
  }

  deleteView(id: string): void {
    this.state.update((st) => ({ ...st, savedViews: (st.savedViews ?? []).filter((v) => v.id !== id) }));
  }

  parseQuery(raw: string): { tokens: Record<string, string>; text: string } {
    const tokens: Record<string, string> = {};
    const rest: string[] = [];
    for (const part of raw.trim().split(/\s+/).filter(Boolean)) {
      const idx = part.indexOf(':');
      if (idx > 0 && idx < part.length - 1) {
        const k = part.slice(0, idx).toLowerCase();
        if (['tier', 'status', 'role', 'mfa', 'domain', 'org', 'type', 'plan'].includes(k)) {
          tokens[k] = part.slice(idx + 1).toLowerCase();
          continue;
        }
      }
      rest.push(part.toLowerCase());
    }
    return { tokens, text: rest.join(' ') };
  }

  private recordBulkJob(kind: BulkJob['kind'], targetCount: number, summary: string, status: BulkJob['status']): void {
    const job: BulkJob = {
      id: newId('job'),
      kind,
      targetCount,
      processedCount: status === 'completed' ? targetCount : 0,
      summary,
      actor: this.activeStaff().email,
      status,
      createdAt: new Date().toISOString(),
    };
    this.state.update((st) => ({ ...st, bulkJobs: [job, ...(st.bulkJobs ?? [])].slice(0, 20) }));
  }

  private applyBulkExtendAccess(orgIds: string[], newDate: string, onExpiryAction: OnExpiryAction, reason: string): void {
    const set = new Set(orgIds);
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) =>
        set.has(o.id) ? { ...o, accessValidUntil: newDate, onExpiryAction, status: o.status === 'suspended' ? 'active' : o.status } : o
      ),
      creditLots: st.creditLots.map((l) =>
        set.has(l.orgId) && l.minutesRemaining > 0 && l.expiresAt
          ? { ...l, expiresAt: newDate, status: this.lotStatus(l.minutesRemaining, newDate) }
          : l
      ),
    }));
    const msg = `Bulk extended ${orgIds.length} orgs until ${newDate} (${onExpiryAction})`;
    this.recordBulkJob('extend_access', orgIds.length, msg, 'completed');
    this.pushAudit('org.bulk_access.extended', 'global', `${orgIds.length} orgs -> ${newDate}`, reason);
    this.notify(msg);
  }

  bulkExtendOrgs(orgIds: string[], newDate: string, onExpiryAction: OnExpiryAction, reason: string): void {
    if (!orgIds.length || !this.guard('orgs.write')) return;
    if (!this.isSuperAdmin()) {
      this.recordBulkJob('extend_access', orgIds.length, `Queued +extend ${orgIds.length} orgs until ${newDate}`, 'queued');
    }
    this.submitChange(
      'bulk_org_access',
      orgIds.length === 1 ? orgIds[0] : 'global',
      `Bulk extend ${orgIds.length} org${orgIds.length === 1 ? '' : 's'} until ${newDate}`,
      [{ field: 'Selected workspaces', from: `${orgIds.length} orgs`, to: `${newDate} (${onExpiryAction})` }],
      { orgIds, accessValidUntil: newDate, onExpiryAction },
      reason
    );
  }

  bulkUserAction(userIds: string[], action: 'mfa_reset' | 'reinvite' | 'deactivate', reason: string): void {
    if (!userIds.length || !this.guard('users.write')) return;
    const set = new Set(userIds);
    if (action === 'deactivate' && !this.isSuperAdmin()) {
      userIds.forEach((uid) => {
        const u = this.state().users.find((x) => x.id === uid);
        if (u && u.active) {
          this.submitChange(
            'user_status',
            u.orgId,
            `Deactivate ${u.email}`,
            [{ field: 'Status', from: 'Active', to: 'Inactive' }],
            { userId: uid, active: false },
            reason
          );
        }
      });
      this.recordBulkJob('deactivate', userIds.length, `Queued deactivation for ${userIds.length} user(s)`, 'queued');
      return;
    }

    this.state.update((st) => ({
      ...st,
      users: st.users.map((u) => {
        if (!set.has(u.id)) return u;
        if (action === 'mfa_reset') return { ...u, mfaEnabled: false };
        if (action === 'reinvite') return { ...u, invitePending: true };
        return { ...u, active: false };
      }),
    }));
    const label = action === 'mfa_reset' ? 'MFA reset' : action === 'reinvite' ? 'Re-invite queued' : 'Deactivated';
    this.recordBulkJob(action, userIds.length, `${label} across ${userIds.length} users`, 'completed');
    this.pushAudit(`user.bulk.${action}`, 'global', `${userIds.length} users`, reason);
    this.notify(`${label} for ${userIds.length} user${userIds.length === 1 ? '' : 's'}`);
  }

  estimateFlagReach(f: FeatureFlag): { pct: number; orgs: number } {
    if (!f.enabled) return { pct: 0, orgs: 0 };
    const mode = f.targetMode ?? 'orgs';
    const ex = new Set(f.excludeOrgIds ?? []);
    const all = this.state().orgs;
    let matched = 0;
    if (mode === 'all') {
      matched = all.filter((o) => !ex.has(o.id)).length;
    } else if (mode === 'segments') {
      const segs = new Set(f.targetSegments ?? []);
      matched = all.filter((o) => {
        if (ex.has(o.id)) return false;
        const t = this.orgTier(o);
        if (segs.has(t)) return true;
        if (segs.has('expiring_7d') && (this.isExpiringSoon(o) || this.isAccessExpired(o))) return true;
        if (segs.has('low_balance') && o.type !== 'internal' && this.minutesPctLeft(o) < 20) return true;
        return false;
      }).length;
    } else {
      matched = f.targetOrgIds.filter((id) => !ex.has(id)).length;
    }
    const baseRatio = all.length ? matched / all.length : 0;
    const effectiveRatio = Math.min(1, Math.max(0, baseRatio * (f.rolloutPct / 100)));
    return {
      pct: Math.round(effectiveRatio * 1000) / 10,
      orgs: mode === 'orgs' ? Math.round(matched * (f.rolloutPct / 100)) : Math.round(this.indexStats.totalOrgs * effectiveRatio),
    };
  }

  downloadCsv(filename: string, headers: string[], rows: (string | number | boolean)[][]): void {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    this.notify(`Exported ${filename}`);
  }
}
