export type StaffRole = 'super_admin' | 'support' | 'billing_ops' | 'solutions_engineer' | 'read_only';

export type CustomerRole =
  | 'org_owner'
  | 'ops_admin'
  | 'agent_designer'
  | 'campaign_manager'
  | 'followup_specialist'
  | 'billing_admin'
  | 'viewer';

export type AdminPermission =
  | 'orgs.read'
  | 'orgs.write'
  | 'users.read'
  | 'users.write'
  | 'sessions.start'
  | 'agents.build'
  | 'plans.read'
  | 'plans.write'
  | 'credits.write'
  | 'approvals.decide'
  | 'billing.read'
  | 'billing.export'
  | 'retention.read'
  | 'retention.write'
  | 'audit.read'
  | 'audit.export'
  | 'staff.read'
  | 'staff.write'
  | 'flags.read'
  | 'flags.write'
  | 'analytics.read';

export type OrgType = 'customer' | 'internal' | 'trial';
export type OrgStatus = 'active' | 'trial' | 'suspended' | 'closed';
export type OnExpiryAction = 'block_dial' | 'suspend_workspace' | 'auto_renew';
export type CreditExpiryRule = 'end_of_period' | 'rollover_30d' | 'never';

export interface Org {
  id: string;
  name: string;
  domains: string[];
  type: OrgType;
  status: OrgStatus;
  ssoMode: 'Google Workspace' | 'Microsoft Entra' | 'Email + OTP';
  planId: string;
  accountOwnerStaffId: string;
  createdAt: string;
  accessValidUntil: string | null; // YYYY-MM-DD, null = perpetual/exempt
  onExpiryAction: OnExpiryAction;
  minutesIncluded: number;
  minutesUsed: number;
  autoTopUp: boolean;
  perCampaignCapMin: number;
  perTeamCapMin: number;
  overageBlocksUsed: number;
  calls7d: number;
  failureRate7d: number;
  lastActivity: string;
  lastAdminUnlocked: boolean;
}

export interface Plan {
  id: string;
  name: string;
  currency: 'INR' | 'USD';
  period: 'monthly' | '4_weeks' | '1_week' | 'unlimited';
  defaultTenureDays: number | null; // e.g. 7, 28, 30, 365
  creditExpiryRule: CreditExpiryRule;
  includedMinutes: number;
  priceInr: number;
  overagePolicy: 'block' | 'allow' | 'exempt';
  blockSizeMinutes: number;
  blockPriceInr: number;
  blockCapPerPeriod: number;
  warnThresholdPct1: number;
  warnThresholdPct2: number;
}

export interface CreditLot {
  id: string;
  orgId: string;
  source: 'plan' | 'grant' | 'overage';
  label: string;
  minutesTotal: number;
  minutesRemaining: number;
  grantedAt: string; // YYYY-MM-DD
  expiresAt: string | null; // YYYY-MM-DD
  status: 'active' | 'expiring_soon' | 'expired' | 'consumed';
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  orgId: string;
  role: CustomerRole;
  scope: 'all' | string;
  viewPii: boolean;
  active: boolean;
  mfaEnabled: boolean;
  invitePending: boolean;
  lastActive: string;
}

export type LedgerKind =
  | 'plan_grant'
  | 'usage'
  | 'overage_block'
  | 'manual_grant'
  | 'clawback'
  | 'exempt_usage';

export interface LedgerEntry {
  id: string;
  orgId: string;
  kind: LedgerKind;
  minutesDelta: number;
  exemptMinutes?: number;
  amountInr: number;
  internalCostInr?: number;
  expiresAt?: string | null;
  actor: string;
  reason: string;
  timestamp: string;
}

export interface MonthlyUsage {
  orgId: string;
  month: string;
  paidMinutes: number;
  revenueInr: number;
  costTelecomInr: number;
  costSttInr: number;
  costLlmInr: number;
  costTtsInr: number;
  exemptMinutes: number;
  exemptCostInr: number;
  overageBlocks: number;
}

export interface RetentionPolicy {
  orgId: string;
  recordingsDays: number;
  transcriptsDays: number;
  uploadsDays: number;
  exportsDays: number;
  callOutputsDays: number;
  legalHold: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface PurgeJob {
  id: string;
  orgId: string;
  orgName: string;
  status: 'scheduled' | 'completed' | 'blocked_legal_hold';
  itemsDeleted: number;
  artifactsSummary: string;
  scheduledBy: string;
  runAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  lastLogin: string;
}

export interface ApprovalItem {
  id: string;
  orgId: string;
  kind: 'manual_grant' | 'clawback';
  minutes: number;
  expiresAt?: string | null;
  reason: string;
  requesterStaffId: string;
  requesterName: string;
  /** Signed-in (SSO) identity behind the request, even when acting as another persona. */
  requesterRealStaffId?: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface SupportSession {
  id: string;
  orgId: string;
  staffId: string;
  staffName: string;
  reason: string;
  durationMin: 15 | 30 | 60;
  notifyAdmins: boolean;
  startedAt: number;
  expiresAt: number;
  endedAt?: number;
  status: 'active' | 'ended' | 'expired';
  testCallsRun: number;
}

export interface OrgAgent {
  id: string;
  orgId: string;
  name: string;
  template: string;
  engine: string;
  status: 'published' | 'draft';
  createdByStaff?: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  actorRole: StaffRole;
  action: string;
  orgId: string;
  orgName: string;
  target: string;
  reason: string;
  piiViewed: boolean;
  timestamp: string;
}

export interface FeatureFlag {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  targetOrgIds: string[];
  targetRoles: CustomerRole[];
  rolloutPct: number;
  updatedBy: string;
  updatedAt: string;
}

export interface AdminState {
  orgs: Org[];
  plans: Plan[];
  creditLots: CreditLot[];
  users: CustomerUser[];
  ledger: LedgerEntry[];
  monthlyUsage: MonthlyUsage[];
  retentionPolicies: RetentionPolicy[];
  purgeJobs: PurgeJob[];
  staff: StaffMember[];
  approvals: ApprovalItem[];
  sessions: SupportSession[];
  agents: OrgAgent[];
  audit: AuditEntry[];
  flags: FeatureFlag[];
}
