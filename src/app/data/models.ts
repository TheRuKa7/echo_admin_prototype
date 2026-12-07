export type StaffRole = 'super_admin' | 'admin' | 'account_manager' | 'developer';

/** Echo workspace roles. org_admin manages the workspace but has no agent access. */
export type CustomerRole = 'org_admin' | 'org_agent_admin' | 'campaign_manager' | 'viewer';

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
  | 'approvals.read'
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
export type OrgAccessPolicy = 'email_only' | 'domain_verified';
export type OnExpiryAction = 'block_dial' | 'suspend_workspace' | 'auto_renew';
export type CreditExpiryRule = 'end_of_period' | 'rollover_30d' | 'never';

export type PlanFeature =
  | 'pii_redaction'
  | 'sso_enforced'
  | 'audit_export'
  | 'custom_retention'
  | 'api_access'
  | 'data_residency_in'
  | 'priority_support'
  | 'sandbox_env';

export interface Addon {
  id: string;
  name: string;
  description: string;
  feature?: PlanFeature;
  extraSeats?: number;
  priceInrMonthly: number;
}

export interface Org {
  id: string;
  name: string;
  slug?: string;
  externalId?: string;
  accessPolicy: OrgAccessPolicy;
  domains: string[];
  type: OrgType;
  status: OrgStatus;
  ssoMode: 'Google Workspace' | 'Microsoft Entra' | 'Email + OTP';
  planId: string;
  addonIds?: string[];
  seatLimitOverride?: number | null;
  accountOwnerStaffId: string;
  createdAt: string;
  /** Staff email that created the org. */
  createdBy?: string;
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

export interface SubOrg {
  id: string; // 6-digit numeric: <4-digit orgId><2-digit seq>
  orgId: string; // 4-digit parent orgId
  name: string;
  isDefault: boolean;
  status: 'active' | 'inactive';
  createdAt: string;
  createdBy?: string;
}

export interface Plan {
  id: string;
  name: string;
  currency: 'INR' | 'USD';
  period: 'monthly' | '4_weeks' | '1_week' | 'unlimited';
  /** subscription = fixed term billed up front; monthly = renews and bills every month. */
  billing: 'subscription' | 'monthly';
  /** Term length in months for subscription plans. */
  termMonths?: number;
  defaultTenureDays: number | null; // e.g. 7, 28, 30, 365
  creditExpiryRule: CreditExpiryRule;
  includedMinutes: number;
  priceInr: number;
  seatLimit: number | null;
  features: PlanFeature[];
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
  externalId?: string;
  name: string;
  email: string;
  orgId: string;
  subOrgId: string;
  role: CustomerRole;
  scope: 'all' | string;
  viewPii: boolean;
  active: boolean;
  mfaEnabled: boolean;
  invitePending: boolean;
  lastActive: string;
  /** When the membership was created and by whom (staff email or 'self-signup'/'org admin'). */
  createdAt?: string;
  createdBy?: string;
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
  /** Native speech-to-speech engine (Gemini Live / Grok realtime) — replaces STT+LLM+TTS for Balanced agents. */
  costStsInr?: number;
  /** Post-call analysis + signal extraction LLM calls. */
  costAnalysisInr?: number;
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

export type ChangeKind =
  | 'org_status'
  | 'org_settings'
  | 'org_access'
  | 'org_addons'
  | 'bulk_org_access'
  | 'plan_assign'
  | 'plan_save'
  | 'user_role'
  | 'user_status'
  | 'user_add'
  | 'user_remove';

export type OrgSegment = 'paid' | 'trial' | 'free' | 'internal' | 'expiring_7d' | 'low_balance';

export interface SavedView {
  id: string;
  scope: 'orgs' | 'users';
  name: string;
  query: string;
  chip?: string;
  createdBy: string;
}

export interface BulkJob {
  id: string;
  kind: 'extend_access' | 'mfa_reset' | 'reinvite' | 'deactivate' | 'export_csv';
  targetCount: number;
  processedCount: number;
  summary: string;
  actor: string;
  status: 'completed' | 'queued';
  createdAt: string;
}

export interface PriorApproval {
  byStaffId: string;
  byEmail: string;
  at: string;
  note: string;
}

/** A change raised by a non-super-admin; a super admin gives the final confirmation. */
export interface ApprovalItem {
  id: string;
  orgId: string;
  kind: ChangeKind;
  /** One-line description of exactly what will change. */
  summary: string;
  /** Field-level before/after shown in the review preview. */
  diff: { field: string; from: string; to: string }[];
  /** Data used to apply the change on final approval. */
  payload: Record<string, unknown>;
  reason: string;
  requesterStaffId: string;
  requesterEmail: string;
  requestedAt: string;
  priorApprovals: PriorApproval[];
  status: 'pending' | 'approved' | 'rejected';
  decidedByEmail?: string;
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

export type EnginePreset = 'balanced' | 'high_intelligence' | 'cost_saver' | 'custom';

export interface OrgAgent {
  id: string;
  orgId: string;
  name: string;
  template: string;
  engine: string;
  /** Echo engine preset on agent_definitions (absent = balanced = Gemini Live STS). */
  preset: EnginePreset;
  /** Month-to-date calls / connected minutes for this agent (from calls.duration_seconds). */
  callsMtd: number;
  minutesMtd: number;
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
  targetMode?: 'all' | 'segments' | 'orgs';
  targetSegments?: OrgSegment[];
  targetOrgIds: string[];
  excludeOrgIds?: string[];
  targetRoles: CustomerRole[];
  rolloutPct: number;
  updatedBy: string;
  updatedAt: string;
}

/** One row per plan an org has been on; `to` null = current plan. */
export interface PlanHistoryEntry {
  id: string;
  orgId: string;
  planId: string;
  planName: string;
  from: string; // YYYY-MM-DD
  to: string | null;
  by: string;
  reason: string;
}

export interface AdminState {
  orgs: Org[];
  subOrgs: SubOrg[];
  plans: Plan[];
  addons?: Addon[];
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
  pinnedOrgIds?: string[];
  recentOrgIds?: string[];
  recentUserIds?: string[];
  savedViews?: SavedView[];
  bulkJobs?: BulkJob[];
  planHistory?: PlanHistoryEntry[];
}
