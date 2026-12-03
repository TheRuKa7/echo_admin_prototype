import { Injectable, computed, effect, signal } from '@angular/core';
import {
  AdminPermission,
  AdminState,
  CreditLot,
  CustomerRole,
  LedgerEntry,
  OnExpiryAction,
  Org,
  OrgStatus,
  OrgType,
  Plan,
  RetentionPolicy,
  StaffMember,
  SupportSession,
} from './models';
import { ROLE_LABELS, ROLE_PERMISSIONS, addDaysIso, createSeedState } from './seed';

const STORAGE_KEY = 'echo_admin_v2';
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
  readonly activeStaffId = signal<string>('st_rushil');
  readonly darkMode = signal<boolean>(localStorage.getItem('echo_admin_dark') === '1');
  readonly toasts = signal<ToastMsg[]>([]);
  readonly tick = signal<number>(Date.now());
  readonly cmdkOpen = signal<boolean>(false);

  readonly activeStaff = computed<StaffMember>(() => {
    const list = this.state().staff;
    return list.find((s) => s.id === this.activeStaffId()) || list[0];
  });

  readonly activeSession = computed<SupportSession | null>(() => {
    this.tick();
    const s = this.state().sessions.find((x) => x.status === 'active');
    return s && s.expiresAt > Date.now() ? s : null;
  });

  readonly sessionRemainingSec = computed<number>(() => {
    const s = this.activeSession();
    this.tick();
    if (!s) return 0;
    return Math.max(0, Math.floor((s.expiresAt - this.tick()) / 1000));
  });

  readonly pendingApprovalsCount = computed<number>(
    () => this.state().approvals.filter((a) => a.status === 'pending').length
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
    return createSeedState();
  }

  resetDemo(): void {
    this.state.set(createSeedState());
    this.activeStaffId.set('st_rushil');
    this.notify('Demo data restored');
  }

  signIn(): void {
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

  isReadOnlyPiiMasked(): boolean {
    return this.activeStaff().role === 'read_only';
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

  planName(planId: string): string {
    return this.state().plans.find((p) => p.id === planId)?.name || planId;
  }

  staffName(staffId: string): string {
    return this.state().staff.find((s) => s.id === staffId)?.name || staffId;
  }

  daysUntil(dateStr: string | null | undefined): number | null {
    if (!dateStr) return null;
    const ts = Date.parse(dateStr + 'T23:59:59Z');
    if (Number.isNaN(ts)) return null;
    return Math.ceil((ts - Date.now()) / 86_400_000);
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

  minutesRemaining(o: Org): number {
    if (o.type === 'internal') return 999999;
    return Math.max(0, o.minutesIncluded - o.minutesUsed);
  }

  minutesPctLeft(o: Org): number {
    if (o.type === 'internal' || !o.minutesIncluded) return 100;
    return Math.max(0, Math.min(100, Math.round((this.minutesRemaining(o) / o.minutesIncluded) * 100)));
  }

  fmtInr(n: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  }

  fmtNum(n: number): string {
    return new Intl.NumberFormat('en-IN').format(n);
  }

  notify(text: string, tone: 'ok' | 'warn' | 'err' = 'ok'): void {
    const id = 't_' + Math.random().toString(36).slice(2, 8);
    this.toasts.update((list) => [...list, { id, text, tone }]);
    setTimeout(() => this.dismissToast(id), 3500);
  }

  dismissToast(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private pushAudit(action: string, orgId: string, target: string, reason: string, piiViewed = false): void {
    const me = this.activeStaff();
    const entry = {
      id: 'aud_' + Math.random().toString(36).slice(2, 9),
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

  // --- Orgs ---
  createOrg(input: { name: string; domain: string; type: OrgType; planId: string; ownerStaffId: string; accessValidUntil?: string | null }): Org {
    const plan = this.state().plans.find((p) => p.id === input.planId) || this.state().plans[0];
    const id = 'org_' + input.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 16) + '_' + Math.random().toString(36).slice(2, 5);
    const status: OrgStatus = input.type === 'trial' ? 'trial' : 'active';
    const validUntil = input.type === 'internal'
      ? null
      : (input.accessValidUntil || (plan.defaultTenureDays ? addDaysIso(plan.defaultTenureDays) : addDaysIso(30)));
    const org: Org = {
      id,
      name: input.name.trim(),
      domains: [input.domain.trim()],
      type: input.type,
      status,
      ssoMode: 'Google Workspace',
      planId: plan.id,
      accountOwnerStaffId: input.ownerStaffId,
      createdAt: new Date().toISOString().slice(0, 10),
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
    const defaultRet: RetentionPolicy = {
      orgId: id, recordingsDays: 90, transcriptsDays: 180, uploadsDays: 30, exportsDays: 30, callOutputsDays: 180,
      legalHold: false, updatedAt: org.createdAt, updatedBy: this.activeStaff().email,
    };
    const initLot: CreditLot = {
      id: 'lot_' + Math.random().toString(36).slice(2, 8),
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
      creditLots: [initLot, ...st.creditLots],
      retentionPolicies: [...st.retentionPolicies, defaultRet],
      ledger: [
        {
          id: 'led_' + Math.random().toString(36).slice(2, 8),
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
    this.pushAudit('org.created', id, org.name, `Plan ${plan.name}, valid until ${validUntil || 'Unlimited'}`);
    this.notify(`Created "${org.name}"`);
    return org;
  }

  private lotStatus(rem: number, expiresAt: string | null): CreditLot['status'] {
    if (rem <= 0) return 'consumed';
    const d = this.daysUntil(expiresAt);
    if (d !== null && d < 0) return 'expired';
    if (d !== null && d <= 7) return 'expiring_soon';
    return 'active';
  }

  extendOrgAccess(orgId: string, newDate: string, onExpiryAction: OnExpiryAction, reason: string): void {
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

  updateOrgSettings(orgId: string, patch: { domains?: string[]; ssoMode?: Org['ssoMode']; accountOwnerStaffId?: string; status?: OrgStatus }, reason: string): void {
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, ...patch } : o)),
    }));
    this.pushAudit('org.settings.updated', orgId, patch.status ? `status -> ${patch.status}` : 'Org config', reason);
    this.notify('Organization updated');
  }

  // --- Users ---
  updateUserRole(userId: string, role: CustomerRole, reason: string): void {
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, role } : x)),
    }));
    this.pushAudit('user.role.updated', u.orgId, `${u.email} -> ${role}`, reason);
    this.notify(`${u.name} -> ${role}`);
  }

  toggleUserActive(userId: string, reason: string): void {
    const u = this.state().users.find((x) => x.id === userId);
    if (!u) return;
    const next = !u.active;
    this.state.update((st) => ({
      ...st,
      users: st.users.map((x) => (x.id === userId ? { ...x, active: next } : x)),
    }));
    this.pushAudit(next ? 'user.reactivated' : 'user.deactivated', u.orgId, u.email, reason);
    this.notify(`${u.email} ${next ? 'reactivated' : 'deactivated'}`);
  }

  resetUserMfa(userId: string, reason: string): void {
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
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, lastAdminUnlocked: true } : o)),
      users: st.users.map((u) => (u.orgId === orgId && u.email === targetEmail ? { ...u, active: true, role: 'org_owner' } : u)),
    }));
    this.pushAudit('org.last_admin.unlocked', orgId, targetEmail, reason);
    this.notify(`Unlocked owner ${targetEmail}`, 'warn');
  }

  // --- Plans & Credits ---
  savePlan(plan: Plan): void {
    const exists = this.state().plans.some((p) => p.id === plan.id);
    this.state.update((st) => ({
      ...st,
      plans: exists ? st.plans.map((p) => (p.id === plan.id ? plan : p)) : [...st.plans, plan],
    }));
    this.pushAudit(exists ? 'plan.updated' : 'plan.created', 'global', plan.name, `${plan.includedMinutes}m / ${plan.defaultTenureDays ?? '∞'}d`);
    this.notify(`Saved "${plan.name}"`);
  }

  assignPlanToOrg(orgId: string, planId: string, effective: 'now' | 'next_period', accessValidUntil: string | null, reason: string): void {
    const plan = this.state().plans.find((p) => p.id === planId);
    if (!plan) return;
    const validDate = accessValidUntil ?? (plan.defaultTenureDays ? addDaysIso(plan.defaultTenureDays) : null);
    const newLot: CreditLot | null = effective === 'now'
      ? {
          id: 'lot_' + Math.random().toString(36).slice(2, 8),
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
              minutesIncluded: effective === 'now' ? o.minutesIncluded + plan.includedMinutes : o.minutesIncluded,
              autoTopUp: plan.overagePolicy === 'allow',
            }
          : o
      ),
      creditLots: newLot ? [newLot, ...st.creditLots] : st.creditLots,
      ledger:
        effective === 'now'
          ? [
              {
                id: 'led_' + Math.random().toString(36).slice(2, 8),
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

  requestCreditAdjustment(
    orgId: string,
    kind: 'manual_grant' | 'clawback',
    minutes: number,
    expiresAt: string | null,
    reason: string
  ): 'applied' | 'queued' {
    const me = this.activeStaff();
    const needsApproval = kind === 'clawback' || minutes > 1000;
    if (needsApproval) {
      const apr = {
        id: 'apr_' + Math.random().toString(36).slice(2, 8),
        orgId,
        kind,
        minutes,
        expiresAt,
        reason,
        requesterStaffId: me.id,
        requesterName: me.name,
        requestedAt: new Date().toISOString(),
        status: 'pending' as const,
      };
      this.state.update((st) => ({ ...st, approvals: [apr, ...st.approvals] }));
      this.pushAudit('credits.approval.requested', orgId, `${kind === 'manual_grant' ? '+' : '-'}${minutes} min`, reason);
      this.notify(`Queued for second-person approval`, 'warn');
      return 'queued';
    }
    const entry: LedgerEntry = {
      id: 'led_' + Math.random().toString(36).slice(2, 8),
      orgId,
      kind: 'manual_grant',
      minutesDelta: minutes,
      amountInr: 0,
      expiresAt,
      actor: me.email,
      reason,
      timestamp: new Date().toISOString(),
    };
    const lot: CreditLot = {
      id: 'lot_' + Math.random().toString(36).slice(2, 8),
      orgId,
      source: 'grant',
      label: reason.slice(0, 32) || 'Manual Credit Grant',
      minutesTotal: minutes,
      minutesRemaining: minutes,
      grantedAt: new Date().toISOString().slice(0, 10),
      expiresAt,
      status: this.lotStatus(minutes, expiresAt),
    };
    this.state.update((st) => ({
      ...st,
      orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, minutesIncluded: o.minutesIncluded + minutes } : o)),
      creditLots: [lot, ...st.creditLots],
      ledger: [entry, ...st.ledger],
    }));
    this.pushAudit('credits.granted', orgId, `+${minutes} min${expiresAt ? ' (exp ' + expiresAt + ')' : ''}`, reason);
    this.notify(`Granted +${this.fmtNum(minutes)} min`);
    return 'applied';
  }

  decideApproval(approvalId: string, decision: 'approved' | 'rejected', note: string): void {
    const apr = this.state().approvals.find((a) => a.id === approvalId);
    const me = this.activeStaff();
    if (!apr || apr.status !== 'pending' || apr.requesterStaffId === me.id) return;

    const delta = apr.kind === 'manual_grant' ? apr.minutes : -apr.minutes;
    const led: LedgerEntry | null =
      decision === 'approved'
        ? {
            id: 'led_' + Math.random().toString(36).slice(2, 8),
            orgId: apr.orgId,
            kind: apr.kind,
            minutesDelta: delta,
            amountInr: 0,
            expiresAt: apr.expiresAt ?? null,
            actor: `${me.email} (approved ${apr.requesterName})`,
            reason: apr.reason,
            timestamp: new Date().toISOString(),
          }
        : null;
    const newLot: CreditLot | null =
      decision === 'approved' && apr.kind === 'manual_grant'
        ? {
            id: 'lot_' + Math.random().toString(36).slice(2, 8),
            orgId: apr.orgId,
            source: 'grant',
            label: apr.reason.slice(0, 32) || 'Approved Grant',
            minutesTotal: apr.minutes,
            minutesRemaining: apr.minutes,
            grantedAt: new Date().toISOString().slice(0, 10),
            expiresAt: apr.expiresAt ?? null,
            status: this.lotStatus(apr.minutes, apr.expiresAt ?? null),
          }
        : null;

    this.state.update((st) => ({
      ...st,
      approvals: st.approvals.map((a) =>
        a.id === approvalId
          ? { ...a, status: decision, decidedByName: me.name, decidedAt: new Date().toISOString(), decisionNote: note }
          : a
      ),
      orgs:
        decision === 'approved'
          ? st.orgs.map((o) =>
              o.id === apr.orgId ? { ...o, minutesIncluded: Math.max(0, o.minutesIncluded + delta) } : o
            )
          : st.orgs,
      creditLots: newLot ? [newLot, ...st.creditLots] : st.creditLots,
      ledger: led ? [led, ...st.ledger] : st.ledger,
    }));
    this.pushAudit(`credits.approval.${decision}`, apr.orgId, `${delta > 0 ? '+' : ''}${delta} min`, note || apr.reason);
    this.notify(`Request ${decision}`, decision === 'approved' ? 'ok' : 'warn');
  }

  // --- Retention ---
  updateRetention(policy: RetentionPolicy, reason: string): void {
    const updated = { ...policy, updatedAt: new Date().toISOString().slice(0, 10), updatedBy: this.activeStaff().email };
    this.state.update((st) => ({
      ...st,
      retentionPolicies: st.retentionPolicies.map((r) => (r.orgId === policy.orgId ? updated : r)),
    }));
    this.pushAudit('retention.policy.updated', policy.orgId, `Legal hold: ${policy.legalHold}`, reason);
    this.notify('Retention policy saved');
  }

  schedulePurge(orgId: string, previewCount: number): void {
    const pol = this.state().retentionPolicies.find((r) => r.orgId === orgId);
    const blocked = !!pol?.legalHold;
    const job = {
      id: 'pj_' + Math.random().toString(36).slice(2, 8),
      orgId,
      orgName: this.orgName(orgId),
      status: blocked ? ('blocked_legal_hold' as const) : ('completed' as const),
      itemsDeleted: blocked ? 0 : previewCount,
      artifactsSummary: blocked
        ? 'Blocked by active Legal Hold'
        : `${Math.round(previewCount * 0.4)} uploads, ${Math.round(previewCount * 0.35)} exports, ${Math.round(previewCount * 0.25)} recordings`,
      scheduledBy: this.activeStaff().email,
      runAt: new Date().toISOString(),
    };
    this.state.update((st) => ({ ...st, purgeJobs: [job, ...st.purgeJobs] }));
    this.pushAudit(blocked ? 'retention.purge.blocked' : 'retention.purge.run', orgId, `${job.itemsDeleted} artifacts`, blocked ? 'Legal Hold active' : 'Manual purge triggered by staff');
    this.notify(blocked ? 'Purge blocked by Legal Hold' : `Purged ${previewCount} artifacts`, blocked ? 'warn' : 'ok');
  }

  // --- Support Sessions & Exempt Calling ---
  startSupportSession(orgId: string, reason: string, durationMin: 15 | 30 | 60, notifyAdmins: boolean): SupportSession {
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
        ...st.sessions.map((s) => (s.status === 'active' ? { ...s, status: 'ended' as const, endedAt: now } : s)),
      ],
    }));
    this.pushAudit('support_session.started', orgId, `${durationMin}m (notify=${notifyAdmins})`, reason, true);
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
    const me = this.activeStaff();
    const ag = {
      id: 'ag_' + Math.random().toString(36).slice(2, 8),
      orgId,
      name: name.trim(),
      template,
      engine: 'Cascade Balance (Sarvam v3)',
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
    const costInr = Math.round(durationMin * 3.5);
    const led: LedgerEntry = {
      id: 'led_' + Math.random().toString(36).slice(2, 8),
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

  updateFlag(key: string, patch: { enabled?: boolean; rolloutPct?: number; targetOrgIds?: string[] }): void {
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
