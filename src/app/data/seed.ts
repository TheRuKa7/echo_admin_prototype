import { Addon, AdminPermission, AdminState, CreditLot, CustomerRole, CustomerUser, MonthlyUsage, Org, PlanFeature, RetentionPolicy, StaffRole } from './models';

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  pii_redaction: 'PII Redaction',
  sso_enforced: 'SSO Enforced',
  audit_export: 'Audit Log Export',
  custom_retention: 'Custom Data Retention',
  api_access: 'REST / Webhook API',
  data_residency_in: 'India Data Residency',
  priority_support: 'Priority SLA Support',
  sandbox_env: 'Sandbox Environment',
};

export const SEED_ADDONS: Addon[] = [
  { id: 'addon_pii_redaction', name: 'PII Redaction Pack', description: 'Mask phone numbers, Aadhaar/PAN, and transcripts at rest', feature: 'pii_redaction', priceInrMonthly: 15000 },
  { id: 'addon_sso', name: 'Enforced Enterprise SSO', description: 'Require Google Workspace / Microsoft Entra SAML/OIDC', feature: 'sso_enforced', priceInrMonthly: 10000 },
  { id: 'addon_seats_10', name: '+10 User Seats', description: 'Adds 10 active or invited seats above base plan limit', extraSeats: 10, priceInrMonthly: 8000 },
  { id: 'addon_data_residency', name: 'India Data Residency', description: 'Pin call media & PostgreSQL replicas in Mumbai (ap-south-1)', feature: 'data_residency_in', priceInrMonthly: 20000 },
  { id: 'addon_priority_support', name: 'Priority SLA Support', description: '15-min urgent response SLA & dedicated solutions channel', feature: 'priority_support', priceInrMonthly: 12000 },
  { id: 'addon_sandbox', name: 'Isolated Sandbox', description: 'Separate staging org & non-production webhook targets', feature: 'sandbox_env', priceInrMonthly: 5000 },
];

export const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  account_manager: 'Account Manager',
  developer: 'Developer',
};

export const CUSTOMER_ROLE_LABELS: Record<CustomerRole, string> = {
  org_admin: 'Org Admin',
  org_agent_admin: 'Org Agent Admin',
  campaign_manager: 'Campaign Manager',
  viewer: 'Viewer',
};

/** What each Echo workspace role can do (shown in user detail). */
export const CUSTOMER_ROLE_ACCESS: Record<CustomerRole, string> = {
  org_admin: 'Workspace, team, campaigns and settings. No agent access.',
  org_agent_admin: 'Build, edit and publish agents; run test calls.',
  campaign_manager: 'Create and run campaigns; work Action Needed.',
  viewer: 'Read-only dashboards and call logs.',
};

/** Super admin changes apply directly; everyone else's go to Approvals for super admin sign-off. */
export const ROLE_PERMISSIONS: Record<StaffRole, AdminPermission[]> = {
  super_admin: [
    'orgs.read', 'orgs.write', 'users.read', 'users.write', 'sessions.start', 'agents.build',
    'plans.read', 'plans.write', 'credits.write', 'approvals.read', 'approvals.decide', 'billing.read', 'billing.export',
    'retention.read', 'retention.write', 'audit.read', 'audit.export', 'staff.read', 'staff.write',
    'flags.read', 'flags.write', 'analytics.read',
  ],
  admin: [
    'orgs.read', 'orgs.write', 'users.read', 'users.write', 'sessions.start', 'agents.build',
    'plans.read', 'plans.write', 'approvals.read', 'approvals.decide', 'billing.read', 'audit.read', 'staff.read',
  ],
  account_manager: [
    'orgs.read', 'orgs.write', 'users.read', 'users.write', 'plans.read', 'approvals.read', 'audit.read',
  ],
  developer: [
    'orgs.read', 'users.read', 'sessions.start', 'agents.build', 'audit.read',
  ],
};

export const ALL_PERMISSION_META: { key: AdminPermission; label: string; group: string }[] = [
  { key: 'orgs.read', label: 'View organizations & tenure health', group: 'Orgs & Users' },
  { key: 'orgs.write', label: 'Create, suspend, close or extend org access', group: 'Orgs & Users' },
  { key: 'users.read', label: 'Search & view customer users', group: 'Orgs & Users' },
  { key: 'users.write', label: 'Edit roles, reset MFA, re-invite & unlock last admin', group: 'Orgs & Users' },
  { key: 'sessions.start', label: 'Start support sessions & exempt test calls', group: 'Support & Agents' },
  { key: 'agents.build', label: 'Create/edit customer agents in support sessions', group: 'Support & Agents' },
  { key: 'plans.read', label: 'View plans, credit lots & wallets', group: 'Commercial' },
  { key: 'plans.write', label: 'Create, edit & assign customer plans', group: 'Commercial' },
  { key: 'approvals.read', label: 'View change requests', group: 'Commercial' },
  { key: 'approvals.decide', label: 'Approve change requests (admin: first review · super admin: final)', group: 'Commercial' },
  { key: 'billing.read', label: 'View billing & margin reports', group: 'Commercial' },
  { key: 'billing.export', label: 'Export billing CSVs', group: 'Commercial' },
  { key: 'retention.read', label: 'View retention policies & purge history', group: 'Governance' },
  { key: 'retention.write', label: 'Edit retention TTLs, legal holds & schedule purges', group: 'Governance' },
  { key: 'audit.read', label: 'View audit log', group: 'Governance' },
  { key: 'audit.export', label: 'Export audit CSV', group: 'Governance' },
  { key: 'staff.read', label: 'View staff roster & role matrix', group: 'Governance' },
  { key: 'staff.write', label: 'Manage staff members & roles', group: 'Governance' },
  { key: 'flags.read', label: 'View Phase 2 feature flags', group: 'Phase 2' },
  { key: 'flags.write', label: 'Toggle & target feature flags', group: 'Phase 2' },
  { key: 'analytics.read', label: 'View Phase 2 PostHog analytics', group: 'Phase 2' },
];

/** Local calendar date `days` from today (YYYY-MM-DD), so IST dates don't shift by a day. */
export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whole calendar days from today to a YYYY-MM-DD date (0 = today, negative = past). */
export function calendarDaysUntil(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((new Date(y, m - 1, d).getTime() - t0) / 86_400_000);
}

const SCALE_COMPANIES = [
  'Tata Steel Downstream', 'Bharat Forge', 'Ashok Leyland', 'Thermax India', 'Godrej Process',
  'Apollo Tyres', 'JK Paper', 'Dalmia Bharat', 'Larsen Toubro Valves', 'Havells Industrial',
  'Kirloskar Pneumatic', 'Supreme Industries', 'Finolex Cables', 'SKF India', 'Schaeffler Industrial',
  'Pidilite B2B', 'Asian Paints PPG', 'Jindal Stainless', 'Vedanta Aluminium', 'Hindalco Extrusions',
  'Marico Supply', 'Dabur Packaging', 'Britannia Foods SCM', 'ITC Paperboards', 'Eicher Motors',
  'TVS Supply Chain', 'Delhivery Freight', 'BlueDart Enterprise', 'Safexpress B2B', 'Rivigo Fleet',
  'Polycab Wires', 'KEI Industries', 'CG Power', 'Siemens Switchgear', 'ABB Motion India',
  'Cummins Generator', 'Greaves Cotton', 'Voltas Commercial', 'BlueStar HVAC', 'Daikin India SCM',
  'Saint-Gobain Glass', 'Berger Paints B2B', 'Kansai Nerolac', 'UltraTech Logistics', 'Shree Cement',
  'AMNS India', 'Welspun Pipes', 'Ratnamani Metals', 'Balkrishna Industries', 'MRF Commercial',
  'UPL Crop Care', 'SRF Chemicals', 'Deepak Nitrite', 'Navin Fluorine', 'Alkyl Amines',
  'Sun Pharma API', 'Dr Reddys SCM', 'Cipla Packaging', 'Lupin Procurement', 'Biocon Biologics',
  'Bajaj Electricals', 'Crompton Greaves', 'V-Guard Supply', 'Havells Cables B2B', 'KEC International',
  'Kalpataru Power', 'Thermax Cooling', 'Praj Industries', 'Triveni Turbine', 'ISGEC Heavy',
  'BHEL Boiler Ops', 'BEML Defence', 'HAL Supply Chain', 'BEL Components', 'Mazagon Dock SCM',
  'Container Corp CONCOR', 'Gateway Distriparks', 'Allcargo Logistics', 'TCI Freight', 'VRL Logistics',
  'Mahindra Logistics', 'Gati Express B2B', 'Snowman ColdChain', 'Patel Integrated', 'Sical Maritime',
  'Aarti Industries', 'Atul Chemical', 'Vinati Organics', 'Clean Science SCM', 'Galaxy Surfactants',
  'Balaji Amines', 'Sudarshan Chemical', 'Tatva Chintan', 'Anupam Rasayan', 'Rossari Biotech',
];

/** Production index scale metrics backing keyset cursors and search telemetry. */
export const INDEX_STATS = {
  totalOrgs: 128_450,
  totalUsers: 2_840_920,
  auditEvents30d: 18_420_000,
  queryLatencyMs: 4,
} as const;

const FIRST_NAMES = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Ishaan', 'Shaurya', 'Ananya', 'Diya', 'Pari', 'Myra', 'Riya', 'Kavya', 'Saanvi', 'Meera'];
const LAST_NAMES = ['Sharma', 'Patel', 'Reddy', 'Nair', 'Iyer', 'Kulkarni', 'Mehta', 'Gupta', 'Verma', 'Rao', 'Joshi', 'Banerjee', 'Deshmukh', 'Khanna', 'Bhatia', 'Agarwal'];
const STAFF_IDS = ['st_rushil', 'st_ananya', 'st_meera', 'st_vikram', 'st_kabir'];
const CUST_ROLES: CustomerRole[] = ['org_agent_admin', 'campaign_manager', 'viewer'];
const PLAN_IDS = ['plan_moglix_ent', 'plan_pi_monthly', 'plan_pi_phase1', 'plan_pi_uat', 'plan_trial'];

export function createSeedState(): AdminState {
  const now = Date.now();
  const iso = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();

  const coreOrgs: Org[] = [
    {
      id: 'org_moglix',
      name: 'Moglix',
      domains: ['moglix.com', 'moglixlabs.com'],
      type: 'customer',
      status: 'active',
      ssoMode: 'Microsoft Entra',
      planId: 'plan_moglix_ent',
      accountOwnerStaffId: 'st_rushil',
      createdAt: '2026-06-14',
      accessValidUntil: addDaysIso(28),
      onExpiryAction: 'auto_renew',
      minutesIncluded: 10000,
      minutesUsed: 6840,
      autoTopUp: true,
      perCampaignCapMin: 2500,
      perTeamCapMin: 4000,
      overageBlocksUsed: 0,
      calls7d: 1842,
      failureRate7d: 3.1,
      lastActivity: iso(12),
      lastAdminUnlocked: false,
    },
    {
      id: 'org_pi',
      name: 'PI Industries',
      domains: ['piind.com'],
      type: 'customer',
      status: 'active',
      ssoMode: 'Email + OTP',
      planId: 'plan_pi_phase1',
      addonIds: ['addon_pii_redaction'],
      accountOwnerStaffId: 'st_rushil',
      createdAt: '2026-11-18',
      accessValidUntil: addDaysIso(57),
      onExpiryAction: 'block_dial',
      minutesIncluded: 2000,
      minutesUsed: 1120,
      autoTopUp: false,
      perCampaignCapMin: 800,
      perTeamCapMin: 2000,
      overageBlocksUsed: 0,
      calls7d: 418,
      failureRate7d: 2.4,
      lastActivity: iso(28),
      lastAdminUnlocked: false,
    },
    {
      id: 'org_cognilix',
      name: 'Cognilix Internal',
      domains: ['cognilix.ai'],
      type: 'internal',
      status: 'active',
      ssoMode: 'Google Workspace',
      planId: 'plan_internal_exempt',
      accountOwnerStaffId: 'st_ananya',
      createdAt: '2026-05-01',
      accessValidUntil: null,
      onExpiryAction: 'auto_renew',
      minutesIncluded: 999999,
      minutesUsed: 0,
      autoTopUp: false,
      perCampaignCapMin: 0,
      perTeamCapMin: 0,
      overageBlocksUsed: 0,
      calls7d: 312,
      failureRate7d: 4.8,
      lastActivity: iso(5),
      lastAdminUnlocked: false,
    },
    {
      id: 'org_acme',
      name: 'Acme Logistics',
      domains: ['acmelogistics.in'],
      type: 'trial',
      status: 'trial',
      ssoMode: 'Google Workspace',
      planId: 'plan_trial',
      accountOwnerStaffId: 'st_kabir',
      createdAt: addDaysIso(-4),
      accessValidUntil: addDaysIso(3),
      onExpiryAction: 'suspend_workspace',
      minutesIncluded: 100,
      minutesUsed: 86,
      autoTopUp: false,
      perCampaignCapMin: 60,
      perTeamCapMin: 100,
      overageBlocksUsed: 0,
      calls7d: 64,
      failureRate7d: 14.1,
      lastActivity: iso(110),
      lastAdminUnlocked: false,
    },
    {
      id: 'org_zenith',
      name: 'Zenith Pharma',
      domains: ['zenithpharma.co.in'],
      type: 'customer',
      status: 'suspended',
      ssoMode: 'Email + OTP',
      planId: 'plan_pi_monthly',
      accountOwnerStaffId: 'st_meera',
      createdAt: '2026-08-09',
      accessValidUntil: addDaysIso(-3),
      onExpiryAction: 'suspend_workspace',
      minutesIncluded: 2000,
      minutesUsed: 2000,
      autoTopUp: false,
      perCampaignCapMin: 500,
      perTeamCapMin: 1000,
      overageBlocksUsed: 2,
      calls7d: 0,
      failureRate7d: 0,
      lastActivity: iso(4320),
      lastAdminUnlocked: false,
    },
  ];

  // Generate 100 additional customer/trial orgs for realistic enterprise pagination & filtering
  const scaleOrgs: Org[] = SCALE_COMPANIES.map((name, idx) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14);
    const id = `org_${slug}_${idx + 6}`;
    const planId = PLAN_IDS[idx % PLAN_IDS.length];
    const isTrial = planId === 'plan_trial' || planId === 'plan_pi_uat';
    const expSoon = idx % 9 === 0;
    const lowBal = idx % 7 === 0;
    const susp = idx % 19 === 0;
    const inc = planId === 'plan_moglix_ent' ? 10000 : planId.startsWith('plan_pi_p') || planId === 'plan_pi_monthly' ? 2000 : planId === 'plan_pi_uat' ? 200 : 100;
    const used = lowBal ? Math.round(inc * 0.88) : Math.round(inc * ((idx % 5) * 0.14 + 0.15));
    const expDays = susp ? -((idx % 5) + 2) : expSoon ? (idx % 5) + 1 : isTrial ? 12 + (idx % 14) : 25 + (idx % 60);
    return {
      id,
      name,
      domains: [`${slug}.in`],
      type: isTrial ? 'trial' : 'customer',
      status: susp ? 'suspended' : isTrial ? 'trial' : 'active',
      ssoMode: idx % 3 === 0 ? 'Microsoft Entra' : idx % 3 === 1 ? 'Google Workspace' : 'Email + OTP',
      planId,
      accountOwnerStaffId: STAFF_IDS[idx % STAFF_IDS.length],
      createdAt: addDaysIso(-(20 + (idx % 140))),
      accessValidUntil: addDaysIso(expDays),
      onExpiryAction: isTrial ? 'suspend_workspace' : planId === 'plan_moglix_ent' ? 'auto_renew' : 'block_dial',
      minutesIncluded: inc,
      minutesUsed: used,
      autoTopUp: planId === 'plan_moglix_ent' || planId === 'plan_pi_monthly',
      perCampaignCapMin: Math.round(inc * 0.35),
      perTeamCapMin: inc,
      overageBlocksUsed: idx % 11 === 0 ? 1 : 0,
      calls7d: susp ? 0 : 90 + ((idx * 37) % 1400),
      failureRate7d: susp ? 0 : Number((1.4 + ((idx * 17) % 120) / 10).toFixed(1)),
      lastActivity: iso(30 + (idx * 25)),
      lastAdminUnlocked: false,
    };
  });

  const allOrgs = [...coreOrgs, ...scaleOrgs];

  const coreUsers: CustomerUser[] = [
    { id: 'usr_0001', name: 'Neha Verma', email: 'neha.verma@moglix.com', orgId: 'org_moglix', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(15) },
    { id: 'usr_0002', name: 'Siddharth Rao', email: 'siddharth.rao@moglix.com', orgId: 'org_moglix', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(42) },
    { id: 'usr_0003', name: 'Pooja Nair', email: 'pooja.nair@moglix.com', orgId: 'org_moglix', role: 'campaign_manager', scope: 'Saaniya OMT Acceptance', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(64) },
    { id: 'usr_0004', name: 'Karan Mehta', email: 'karan.mehta@moglix.com', orgId: 'org_moglix', role: 'campaign_manager', scope: 'Action Needed Queue', viewPii: false, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(180) },
    { id: 'usr_0005', name: 'Riya Gupta', email: 'riya.gupta@moglix.com', orgId: 'org_moglix', role: 'org_agent_admin', scope: 'Saaniya OMT Acceptance', viewPii: true, active: true, mfaEnabled: false, invitePending: false, lastActive: iso(290) },
    { id: 'usr_0006', name: 'Manish Joshi', email: 'manish.joshi@moglix.com', orgId: 'org_moglix', role: 'viewer', scope: 'all', viewPii: false, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(540) },
    { id: 'usr_0007', name: 'Aditi Kapoor', email: 'aditi.kapoor@moglix.com', orgId: 'org_moglix', role: 'viewer', scope: 'PaaS East Region', viewPii: false, active: true, mfaEnabled: false, invitePending: true, lastActive: 'Pending' },
    { id: 'usr_0008', name: 'Rajesh Kulkarni', email: 'rajesh.kulkarni@piind.com', orgId: 'org_pi', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(30) },
    { id: 'usr_0009', name: 'Snehal Dave', email: 'snehal.dave@piind.com', orgId: 'org_pi', role: 'campaign_manager', scope: 'PI Packaging Follow-up', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(55) },
    { id: 'usr_0010', name: 'Pranav Shah', email: 'pranav.shah@piind.com', orgId: 'org_pi', role: 'campaign_manager', scope: 'PI Packaging Follow-up', viewPii: true, active: true, mfaEnabled: false, invitePending: false, lastActive: iso(190) },
    { id: 'usr_0011', name: 'Devika Patel', email: 'devika.patel@piind.com', orgId: 'org_pi', role: 'viewer', scope: 'PI Packaging Follow-up', viewPii: false, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(420) },
    { id: 'usr_0012', name: 'Harsh Solanki', email: 'harsh.solanki@piind.com', orgId: 'org_pi', role: 'viewer', scope: 'all', viewPii: false, active: false, mfaEnabled: false, invitePending: false, lastActive: '2026-11-28' },
    { id: 'usr_0013', name: 'Aarav Bose', email: 'aarav.bose@partnerops.in', orgId: 'org_moglix', role: 'org_agent_admin', scope: 'Saaniya OMT Acceptance', viewPii: false, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(95) },
    { id: 'usr_0014', name: 'Aarav Bose', email: 'aarav.bose@partnerops.in', orgId: 'org_pi', role: 'viewer', scope: 'all', viewPii: false, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(210) },
    { id: 'usr_0015', name: 'Rushil Kaul', email: 'rushil@cognilix.ai', orgId: 'org_cognilix', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(5) },
    { id: 'usr_0016', name: 'Ananya Sen', email: 'ananya@cognilix.ai', orgId: 'org_cognilix', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(18) },
    { id: 'usr_0017', name: 'Vikram Iyer', email: 'vikram@cognilix.ai', orgId: 'org_cognilix', role: 'org_agent_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(60) },
    { id: 'usr_0018', name: 'Tarun Khanna', email: 'tarun@acmelogistics.in', orgId: 'org_acme', role: 'org_admin', scope: 'all', viewPii: true, active: true, mfaEnabled: true, invitePending: false, lastActive: iso(115) },
    { id: 'usr_0019', name: 'Nidhi Menon', email: 'nidhi@acmelogistics.in', orgId: 'org_acme', role: 'campaign_manager', scope: 'all', viewPii: false, active: true, mfaEnabled: false, invitePending: true, lastActive: 'Pending' },
    { id: 'usr_0020', name: 'Suresh Deshmukh', email: 'suresh@zenithpharma.co.in', orgId: 'org_zenith', role: 'org_admin', scope: 'all', viewPii: true, active: false, mfaEnabled: true, invitePending: false, lastActive: '2026-11-30' },
  ];

  const scaleUsers: CustomerUser[] = [];
  for (let i = 0; i < scaleOrgs.length; i++) {
    const o = scaleOrgs[i];
    for (let j = 0; j < 3; j++) {
      const fn = FIRST_NAMES[(i * 3 + j * 5) % FIRST_NAMES.length];
      const ln = LAST_NAMES[(i * 7 + j * 3) % LAST_NAMES.length];
      const email = `${fn.toLowerCase()}.${ln.toLowerCase()}@${o.domains[0]}`;
      scaleUsers.push({
        id: `usr_${String(100 + i * 3 + j).padStart(4, '0')}`,
        name: `${fn} ${ln}`,
        email,
        orgId: o.id,
        role: j === 0 ? 'org_admin' : CUST_ROLES[(i + j) % CUST_ROLES.length],
        scope: j === 0 ? 'all' : 'Default Campaigns',
        viewPii: j === 0 || i % 3 === 0,
        active: o.status !== 'suspended',
        mfaEnabled: (i + j) % 4 !== 0,
        invitePending: j >= 1 && i % 6 === 0,
        lastActive: j >= 1 && i % 6 === 0 ? 'Pending' : iso(40 + i * 19 + j * 15),
      });
    }
  }

  const coreLots: CreditLot[] = [
    { id: 'lot_pi_1', orgId: 'org_pi', source: 'plan', label: 'PI Phase 1 Allotment', minutesTotal: 2000, minutesRemaining: 880, grantedAt: '2026-11-18', expiresAt: addDaysIso(57), status: 'active' },
    { id: 'lot_pi_uat', orgId: 'org_pi', source: 'plan', label: 'PI UAT Trial Pool', minutesTotal: 200, minutesRemaining: 0, grantedAt: '2026-11-10', expiresAt: '2026-11-17', status: 'expired' },
    { id: 'lot_mog_1', orgId: 'org_moglix', source: 'plan', label: 'Moglix Enterprise Dec Cycle', minutesTotal: 10000, minutesRemaining: 3160, grantedAt: '2026-12-01', expiresAt: addDaysIso(28), status: 'active' },
    { id: 'lot_mog_bonus', orgId: 'org_moglix', source: 'grant', label: 'Q4 Festival Surge Bonus', minutesTotal: 500, minutesRemaining: 500, grantedAt: '2026-11-28', expiresAt: addDaysIso(5), status: 'expiring_soon' },
    { id: 'lot_acme_1', orgId: 'org_acme', source: 'plan', label: '7-Day Trial Pool', minutesTotal: 100, minutesRemaining: 14, grantedAt: addDaysIso(-4), expiresAt: addDaysIso(3), status: 'expiring_soon' },
    { id: 'lot_zen_1', orgId: 'org_zenith', source: 'overage', label: 'Overage Blocks (Suspended)', minutesTotal: 2000, minutesRemaining: 0, grantedAt: '2026-11-22', expiresAt: addDaysIso(-3), status: 'expired' },
  ];

  const scaleLots: CreditLot[] = scaleOrgs.map((o, idx) => {
    const rem = Math.max(0, o.minutesIncluded - o.minutesUsed);
    const d = o.accessValidUntil ? calendarDaysUntil(o.accessValidUntil) : 30;
    return {
      id: `lot_sc_${idx}`,
      orgId: o.id,
      source: 'plan',
      label: `${o.planId.replace('plan_', '').toUpperCase()} Cycle Pool`,
      minutesTotal: o.minutesIncluded,
      minutesRemaining: rem,
      grantedAt: o.createdAt,
      expiresAt: o.accessValidUntil,
      status: rem <= 0 ? 'consumed' : d < 0 ? 'expired' : d <= 7 ? 'expiring_soon' : 'active',
    };
  });

  const retPolicies: RetentionPolicy[] = allOrgs.map((o, i) => ({
    orgId: o.id,
    recordingsDays: o.id === 'org_moglix' ? 180 : o.type === 'trial' ? 30 : 90,
    transcriptsDays: o.id === 'org_moglix' ? 365 : o.type === 'trial' ? 30 : 180,
    uploadsDays: o.id === 'org_moglix' ? 90 : 30,
    exportsDays: o.id === 'org_moglix' ? 90 : 30,
    callOutputsDays: o.type === 'trial' ? 30 : 180,
    legalHold: o.id === 'org_zenith',
    updatedAt: o.createdAt,
    updatedBy: i % 2 === 0 ? 'rushil@cognilix.ai' : 'ananya@cognilix.ai',
  }));

  const coreMonthly: MonthlyUsage[] = [
    { orgId: 'org_moglix', month: '2026-07', paidMinutes: 7100, revenueInr: 165000, costTelecomInr: 7800, costSttInr: 4900, costLlmInr: 8600, costTtsInr: 4200, exemptMinutes: 190, exemptCostInr: 665, overageBlocks: 0 },
    { orgId: 'org_moglix', month: '2026-08', paidMinutes: 8420, revenueInr: 165000, costTelecomInr: 9200, costSttInr: 5800, costLlmInr: 10100, costTtsInr: 4900, exemptMinutes: 140, exemptCostInr: 490, overageBlocks: 0 },
    { orgId: 'org_moglix', month: '2026-09', paidMinutes: 9650, revenueInr: 165000, costTelecomInr: 10500, costSttInr: 6400, costLlmInr: 11200, costTtsInr: 5500, exemptMinutes: 165, exemptCostInr: 577, overageBlocks: 0 },
    { orgId: 'org_moglix', month: '2026-10', paidMinutes: 11200, revenueInr: 205000, costTelecomInr: 12100, costSttInr: 7400, costLlmInr: 13200, costTtsInr: 6400, exemptMinutes: 210, exemptCostInr: 735, overageBlocks: 1 },
    { orgId: 'org_moglix', month: '2026-11', paidMinutes: 9880, revenueInr: 165000, costTelecomInr: 10800, costSttInr: 6600, costLlmInr: 11700, costTtsInr: 5700, exemptMinutes: 172, exemptCostInr: 602, overageBlocks: 0 },
    { orgId: 'org_moglix', month: '2026-12', paidMinutes: 6840, revenueInr: 165000, costTelecomInr: 7500, costSttInr: 4600, costLlmInr: 8100, costTtsInr: 3900, exemptMinutes: 148, exemptCostInr: 518, overageBlocks: 0 },
    { orgId: 'org_pi', month: '2026-10', paidMinutes: 0, revenueInr: 0, costTelecomInr: 0, costSttInr: 0, costLlmInr: 0, costTtsInr: 0, exemptMinutes: 18, exemptCostInr: 63, overageBlocks: 0 },
    { orgId: 'org_pi', month: '2026-11', paidMinutes: 185, revenueInr: 0, costTelecomInr: 210, costSttInr: 130, costLlmInr: 220, costTtsInr: 110, exemptMinutes: 65, exemptCostInr: 228, overageBlocks: 0 },
    { orgId: 'org_pi', month: '2026-12', paidMinutes: 1120, revenueInr: 40000, costTelecomInr: 1230, costSttInr: 760, costLlmInr: 1310, costTtsInr: 620, exemptMinutes: 42, exemptCostInr: 147, overageBlocks: 0 },
    { orgId: 'org_cognilix', month: '2026-11', paidMinutes: 0, revenueInr: 0, costTelecomInr: 640, costSttInr: 420, costLlmInr: 790, costTtsInr: 370, exemptMinutes: 640, exemptCostInr: 2220, overageBlocks: 0 },
    { orgId: 'org_cognilix', month: '2026-12', paidMinutes: 0, revenueInr: 0, costTelecomInr: 620, costSttInr: 410, costLlmInr: 760, costTtsInr: 362, exemptMinutes: 615, exemptCostInr: 2152, overageBlocks: 0 },
    { orgId: 'org_acme', month: '2026-12', paidMinutes: 86, revenueInr: 0, costTelecomInr: 95, costSttInr: 60, costLlmInr: 102, costTtsInr: 44, exemptMinutes: 8, exemptCostInr: 28, overageBlocks: 0 },
    { orgId: 'org_zenith', month: '2026-11', paidMinutes: 3980, revenueInr: 76000, costTelecomInr: 4320, costSttInr: 2680, costLlmInr: 4650, costTtsInr: 2240, exemptMinutes: 0, exemptCostInr: 0, overageBlocks: 2 },
    { orgId: 'org_zenith', month: '2026-12', paidMinutes: 0, revenueInr: 0, costTelecomInr: 0, costSttInr: 0, costLlmInr: 0, costTtsInr: 0, exemptMinutes: 0, exemptCostInr: 0, overageBlocks: 0 },
  ];

  // Add 2026-12 & 2026-11 billing rows for the scale orgs so Billing pagination tests nicely
  const scaleMonthly: MonthlyUsage[] = scaleOrgs.map((o, idx) => {
    const rev = o.status === 'suspended' ? 0 : o.planId === 'plan_moglix_ent' ? 165000 : o.planId === 'plan_pi_monthly' || o.planId === 'plan_pi_phase1' ? 40000 : 0;
    const paid = o.status === 'suspended' ? 0 : o.minutesUsed;
    const costBase = Math.round(paid * 3.4);
    return {
      orgId: o.id,
      month: '2026-12',
      paidMinutes: paid,
      revenueInr: rev,
      costTelecomInr: Math.round(costBase * 0.31),
      costSttInr: Math.round(costBase * 0.19),
      costLlmInr: Math.round(costBase * 0.33),
      costTtsInr: Math.round(costBase * 0.17),
      exemptMinutes: idx % 5 === 0 ? 15 : 0,
      exemptCostInr: idx % 5 === 0 ? 52 : 0,
      overageBlocks: o.overageBlocksUsed,
    };
  });

  return {
    addons: SEED_ADDONS,
    plans: [
      { id: 'plan_trial', billing: 'monthly', name: 'Trial', currency: 'INR', period: '1_week', defaultTenureDays: 7, creditExpiryRule: 'end_of_period', includedMinutes: 100, priceInr: 0, seatLimit: 3, features: [], overagePolicy: 'block', blockSizeMinutes: 0, blockPriceInr: 0, blockCapPerPeriod: 0, warnThresholdPct1: 80, warnThresholdPct2: 95 },
      { id: 'plan_pi_uat', billing: 'monthly', name: 'PI UAT', currency: 'INR', period: '1_week', defaultTenureDays: 7, creditExpiryRule: 'end_of_period', includedMinutes: 200, priceInr: 0, seatLimit: 5, features: [], overagePolicy: 'block', blockSizeMinutes: 0, blockPriceInr: 0, blockCapPerPeriod: 0, warnThresholdPct1: 80, warnThresholdPct2: 95 },
      { id: 'plan_pi_phase1', billing: 'subscription', termMonths: 1, name: 'PI Phase 1', currency: 'INR', period: '4_weeks', defaultTenureDays: 28, creditExpiryRule: 'end_of_period', includedMinutes: 2000, priceInr: 40000, seatLimit: 15, features: ['audit_export'], overagePolicy: 'block', blockSizeMinutes: 0, blockPriceInr: 0, blockCapPerPeriod: 0, warnThresholdPct1: 80, warnThresholdPct2: 95 },
      { id: 'plan_pi_monthly', billing: 'monthly', name: 'PI Monthly', currency: 'INR', period: 'monthly', defaultTenureDays: 30, creditExpiryRule: 'end_of_period', includedMinutes: 2000, priceInr: 40000, seatLimit: 25, features: ['audit_export', 'api_access'], overagePolicy: 'allow', blockSizeMinutes: 1000, blockPriceInr: 18000, blockCapPerPeriod: 2, warnThresholdPct1: 80, warnThresholdPct2: 95 },
      { id: 'plan_moglix_ent', billing: 'subscription', termMonths: 12, name: 'Moglix Enterprise', currency: 'INR', period: 'monthly', defaultTenureDays: 30, creditExpiryRule: 'rollover_30d', includedMinutes: 10000, priceInr: 165000, seatLimit: 100, features: ['pii_redaction', 'sso_enforced', 'audit_export', 'custom_retention', 'api_access', 'priority_support'], overagePolicy: 'allow', blockSizeMinutes: 2500, blockPriceInr: 40000, blockCapPerPeriod: 4, warnThresholdPct1: 80, warnThresholdPct2: 95 },
      { id: 'plan_internal_exempt', billing: 'monthly', name: 'Internal Unlimited (Exempt)', currency: 'INR', period: 'unlimited', defaultTenureDays: null, creditExpiryRule: 'never', includedMinutes: 999999, priceInr: 0, seatLimit: null, features: ['pii_redaction', 'sso_enforced', 'audit_export', 'custom_retention', 'api_access', 'data_residency_in', 'priority_support', 'sandbox_env'], overagePolicy: 'exempt', blockSizeMinutes: 0, blockPriceInr: 0, blockCapPerPeriod: 0, warnThresholdPct1: 90, warnThresholdPct2: 98 },
    ],
    orgs: allOrgs,
    creditLots: [...coreLots, ...scaleLots],
    users: [...coreUsers, ...scaleUsers],
    ledger: [
      { id: 'led_1', orgId: 'org_moglix', kind: 'plan_grant', minutesDelta: 10000, amountInr: 165000, expiresAt: addDaysIso(28), actor: 'System Billing', reason: 'Monthly cycle renewal — Moglix Enterprise', timestamp: iso(43200) },
      { id: 'led_b', orgId: 'org_moglix', kind: 'manual_grant', minutesDelta: 500, amountInr: 0, expiresAt: addDaysIso(5), actor: 'rushil@cognilix.ai', reason: 'Q4 festival promotional credit (5d validity)', timestamp: iso(7200) },
      { id: 'led_2', orgId: 'org_moglix', kind: 'usage', minutesDelta: -6840, amountInr: 0, internalCostInr: 23940, actor: 'Voice Runtime', reason: 'Paid customer calls (Dec cycle)', timestamp: iso(1440) },
      { id: 'led_3', orgId: 'org_moglix', kind: 'exempt_usage', minutesDelta: 0, exemptMinutes: 148, amountInr: 0, internalCostInr: 518, actor: 'vikram@cognilix.ai', reason: 'Support QA: Saaniya OMT retry tuning', timestamp: iso(360) },
      { id: 'led_4', orgId: 'org_pi', kind: 'plan_grant', minutesDelta: 2000, amountInr: 40000, expiresAt: addDaysIso(57), actor: 'meera@cognilix.ai', reason: 'PI Phase 1 allotment activated', timestamp: iso(21600) },
      { id: 'led_5', orgId: 'org_pi', kind: 'usage', minutesDelta: -1120, amountInr: 0, internalCostInr: 3920, actor: 'Voice Runtime', reason: 'PI Packaging follow-up batches', timestamp: iso(480) },
      { id: 'led_6', orgId: 'org_pi', kind: 'exempt_usage', minutesDelta: 0, exemptMinutes: 42, amountInr: 0, internalCostInr: 147, actor: 'vikram@cognilix.ai', reason: 'Support session: 20-call Priya Balance parity check', timestamp: iso(240) },
      { id: 'led_7', orgId: 'org_cognilix', kind: 'exempt_usage', minutesDelta: 0, exemptMinutes: 615, amountInr: 0, internalCostInr: 2152, actor: 'Internal Org', reason: 'Dogfooding & Gemini 4 QA regression', timestamp: iso(180) },
      { id: 'led_8', orgId: 'org_acme', kind: 'plan_grant', minutesDelta: 100, amountInr: 0, expiresAt: addDaysIso(3), actor: 'System Trial', reason: '7-day Trial allotment', timestamp: iso(5760) },
      { id: 'led_9', orgId: 'org_acme', kind: 'usage', minutesDelta: -86, amountInr: 0, internalCostInr: 301, actor: 'Voice Runtime', reason: 'Acme pilot batch #1', timestamp: iso(150) },
      { id: 'led_10', orgId: 'org_zenith', kind: 'overage_block', minutesDelta: 2000, amountInr: 36000, expiresAt: addDaysIso(-3), actor: 'Auto-top-up', reason: '2x 1,000-min overage blocks applied before cap hit', timestamp: iso(7200) },
    ],
    monthlyUsage: [...coreMonthly, ...scaleMonthly],
    retentionPolicies: retPolicies,
    purgeJobs: [
      { id: 'pj_1', orgId: 'org_cognilix', orgName: 'Cognilix Internal', status: 'completed', itemsDeleted: 412, artifactsSummary: '310 uploads, 102 exports (>30d)', scheduledBy: 'Scheduled Nightly', runAt: iso(1380) },
      { id: 'pj_2', orgId: 'org_moglix', orgName: 'Moglix', status: 'completed', itemsDeleted: 89, artifactsSummary: '89 expired sheet uploads (>90d)', scheduledBy: 'ananya@cognilix.ai', runAt: iso(2820) },
      { id: 'pj_3', orgId: 'org_zenith', orgName: 'Zenith Pharma', status: 'blocked_legal_hold', itemsDeleted: 0, artifactsSummary: 'Skipped due to active Legal Hold', scheduledBy: 'Scheduled Nightly', runAt: iso(1380) },
    ],
    staff: [
      { id: 'st_rushil', name: 'Rushil Kaul', email: 'rushil@cognilix.ai', role: 'super_admin', active: true, lastLogin: iso(4) },
      { id: 'st_ananya', name: 'Ananya Sen', email: 'ananya@cognilix.ai', role: 'admin', active: true, lastLogin: iso(16) },
      { id: 'st_meera', name: 'Meera Iyer', email: 'meera@cognilix.ai', role: 'account_manager', active: true, lastLogin: iso(45) },
      { id: 'st_vikram', name: 'Vikram Nair', email: 'vikram@cognilix.ai', role: 'developer', active: true, lastLogin: iso(35) },
      { id: 'st_kabir', name: 'Kabir Malhotra', email: 'kabir@cognilix.ai', role: 'account_manager', active: true, lastLogin: iso(90) },
      { id: 'st_diya', name: 'Diya Chatterjee', email: 'diya@cognilix.ai', role: 'developer', active: true, lastLogin: iso(120) },
    ],
    approvals: [
      {
        id: 'apr_1',
        orgId: 'org_pi',
        kind: 'org_access',
        summary: 'Extend PI Industries access by 45 days',
        diff: [{ field: 'Access valid until', from: addDaysIso(57), to: addDaysIso(102) }, { field: 'On expiry', from: 'Block new dials', to: 'Block new dials' }],
        payload: { accessValidUntil: addDaysIso(102), onExpiryAction: 'block_dial' },
        reason: 'Phase 1 packaging surge; PI procurement head asked for a longer pilot',
        requesterStaffId: 'st_meera',
        requesterEmail: 'meera@cognilix.ai',
        requestedAt: iso(140),
        priorApprovals: [{ byStaffId: 'st_ananya', byEmail: 'ananya@cognilix.ai', at: iso(90), note: 'Checked with PI SPOC on call' }],
        status: 'pending',
      },
      {
        id: 'apr_3',
        orgId: 'org_acme',
        kind: 'user_role',
        summary: 'Change nidhi@acmelogistics.in role to Org Agent Admin',
        diff: [{ field: 'Role', from: 'Campaign Manager', to: 'Org Agent Admin' }],
        payload: { userId: 'usr_0019', role: 'org_agent_admin' },
        reason: 'Owner wants Nidhi to tune the trial agent',
        requesterStaffId: 'st_kabir',
        requesterEmail: 'kabir@cognilix.ai',
        requestedAt: iso(60),
        priorApprovals: [],
        status: 'pending',
      },
      {
        id: 'apr_2',
        orgId: 'org_moglix',
        kind: 'org_settings',
        summary: 'Switch Moglix login mode to Microsoft Entra',
        diff: [{ field: 'Login mode', from: 'Google Workspace', to: 'Microsoft Entra' }],
        payload: { ssoMode: 'Microsoft Entra' },
        reason: 'Moglix IT moving to Azure SSO (ECH-134)',
        requesterStaffId: 'st_ananya',
        requesterEmail: 'ananya@cognilix.ai',
        requestedAt: iso(4200),
        priorApprovals: [],
        status: 'rejected',
        decidedByEmail: 'rushil@cognilix.ai',
        decidedAt: iso(4100),
        decisionNote: 'Wait for ECH-134 cutover date',
      },
    ],
    sessions: [
      {
        id: 'sess_past_1',
        orgId: 'org_pi',
        staffId: 'st_vikram',
        staffName: 'Vikram Nair',
        reason: 'Run 20-call Balance parity check on Priya agent',
        durationMin: 30,
        notifyAdmins: true,
        startedAt: now - 260 * 60_000,
        expiresAt: now - 230 * 60_000,
        endedAt: now - 235 * 60_000,
        status: 'ended',
        testCallsRun: 3,
      },
    ],
    agents: [
      { id: 'ag_1', orgId: 'org_moglix', name: 'Saaniya OMT Acceptance', template: 'PaaS 42-col OMT Acceptance', engine: 'Cascade Balance (Sarvam v3)', status: 'published', updatedAt: '2026-12-02' },
      { id: 'ag_2', orgId: 'org_moglix', name: 'Dispatch Confirmation Bot', template: 'Post-PO Dispatch Follow-up', engine: 'Cascade Performance', status: 'published', updatedAt: '2026-11-28' },
      { id: 'ag_3', orgId: 'org_pi', name: 'Priya Packaging Follow-up', template: 'PI Open PO Multi-Row (v2)', engine: 'Cascade Balance (Sarvam v3)', status: 'published', updatedAt: '2026-12-02' },
      { id: 'ag_4', orgId: 'org_cognilix', name: 'Gemini 4 QA Harness', template: 'Internal Bench Agent', engine: 'Gemini 4 Live (STS)', status: 'draft', updatedAt: '2026-12-03' },
      { id: 'ag_5', orgId: 'org_acme', name: 'Acme Pod Arrival Check', template: 'Logistics POD Confirmation', engine: 'Cascade Balance', status: 'published', updatedAt: '2026-11-29' },
      { id: 'ag_6', orgId: 'org_zenith', name: 'Zenith Receivable Agent', template: 'B2B Invoice Reminder', engine: 'Cascade Quality', status: 'draft', updatedAt: '2026-11-21' },
    ],
    audit: [
      { id: 'aud_1', actor: 'rushil@cognilix.ai', actorRole: 'super_admin', action: 'org.legal_hold.enabled', orgId: 'org_zenith', orgName: 'Zenith Pharma', target: 'Retention Policy', reason: 'Disputed billing closeout — freeze artifacts', piiViewed: false, timestamp: iso(4300) },
      { id: 'aud_2', actor: 'meera@cognilix.ai', actorRole: 'account_manager', action: 'credits.approval.requested', orgId: 'org_pi', orgName: 'PI Industries', target: `+1,500 min (exp ${addDaysIso(45)})`, reason: 'Phase 1 extra packaging surge requested by PI procurement head', piiViewed: false, timestamp: iso(140) },
      { id: 'aud_3', actor: 'vikram@cognilix.ai', actorRole: 'developer', action: 'support_session.test_call_exempt', orgId: 'org_pi', orgName: 'PI Industries', target: 'Priya Packaging Follow-up', reason: '20-call parity test (billing_exempt, 0 customer min)', piiViewed: true, timestamp: iso(240) },
      { id: 'aud_4', actor: 'ananya@cognilix.ai', actorRole: 'admin', action: 'user.mfa.reset', orgId: 'org_moglix', orgName: 'Moglix', target: 'riya.gupta@moglix.com', reason: 'User changed phone; verified via owner', piiViewed: false, timestamp: iso(610) },
      { id: 'aud_5', actor: 'rushil@cognilix.ai', actorRole: 'super_admin', action: 'credits.granted', orgId: 'org_moglix', orgName: 'Moglix', target: `+500 min promo lot (exp ${addDaysIso(5)})`, reason: 'Q4 festival surge bonus', piiViewed: false, timestamp: iso(7200) },
      ...Array.from({ length: 24 }, (_, k) => {
        const o = scaleOrgs[k % scaleOrgs.length];
        return {
          id: `aud_sc_${k}`,
          actor: k % 2 === 0 ? 'ananya@cognilix.ai' : 'meera@cognilix.ai',
          actorRole: (k % 2 === 0 ? 'admin' : 'account_manager') as StaffRole,
          action: k % 3 === 0 ? (o.status === 'suspended' ? 'org.access.expired' : 'org.access.extended') : k % 3 === 1 ? 'user.reinvite.forced' : 'org.plan.assigned',
          orgId: o.id,
          orgName: o.name,
          target: k % 3 === 0 ? o.accessValidUntil || '2027-01-31' : o.domains[0],
          reason: 'Routine enterprise onboarding & renewal check',
          piiViewed: k % 7 === 0,
          timestamp: iso(300 + k * 95),
        };
      }),
    ],
    flags: [
      { key: 'gemini_4_live_sts', name: 'Gemini 4 Live STS Engine', description: 'Enable Gemini 4 Live realtime speech model in Voice Engine', enabled: true, targetMode: 'segments', targetSegments: ['internal', 'paid'], targetOrgIds: ['org_cognilix', 'org_moglix'], excludeOrgIds: ['org_zenith'], targetRoles: ['org_admin', 'org_agent_admin'], rolloutPct: 100, updatedBy: 'rushil@cognilix.ai', updatedAt: iso(300) },
      { key: 'visual_converter_scripts', name: 'Visual Converter -> Script Gen', description: 'Compile visual converter steps into Python / YAML / JSON scripts', enabled: true, targetMode: 'orgs', targetSegments: [], targetOrgIds: ['org_moglix', 'org_pi'], excludeOrgIds: [], targetRoles: ['org_admin', 'org_agent_admin'], rolloutPct: 100, updatedBy: 'rushil@cognilix.ai', updatedAt: iso(900) },
      { key: 'input_enrichment_fanout', name: '1:N Contact Fan-out Enrichment', description: 'Pre-call Input Enrichment node fan-out into SPOC call rows', enabled: true, targetMode: 'orgs', targetSegments: [], targetOrgIds: ['org_moglix'], excludeOrgIds: [], targetRoles: ['org_agent_admin'], rolloutPct: 50, updatedBy: 'rushil@cognilix.ai', updatedAt: iso(1800) },
      { key: 'auto_overage_slack_alert', name: 'Low-Balance & Expiry Alerts', description: 'Notify org admins at 80% wallet usage or <=7d tenure remaining', enabled: false, targetMode: 'segments', targetSegments: ['expiring_7d', 'low_balance'], targetOrgIds: ['org_pi', 'org_moglix', 'org_acme'], excludeOrgIds: [], targetRoles: ['org_admin', 'viewer'], rolloutPct: 25, updatedBy: 'rushil@cognilix.ai', updatedAt: iso(2400) },
      { key: 'posthog_session_replay_masked', name: 'PostHog PII-Masked Replay', description: 'Anonymized product UX funnels & replay events', enabled: false, targetMode: 'all', targetSegments: [], targetOrgIds: ['org_cognilix'], excludeOrgIds: ['org_zenith'], targetRoles: ['org_admin', 'viewer'], rolloutPct: 10, updatedBy: 'rushil@cognilix.ai', updatedAt: iso(3200) },
    ],
    pinnedOrgIds: ['org_moglix', 'org_pi', 'org_cognilix'],
    recentOrgIds: ['org_moglix', 'org_pi', 'org_acme', 'org_zenith'],
    recentUserIds: ['usr_0001', 'usr_0008', 'usr_0013'],
    savedViews: [
      { id: 'sv_exp7', scope: 'orgs', name: 'Expiring ≤ 7d', query: 'status:active', chip: 'expiring', createdBy: 'rushil@cognilix.ai' },
      { id: 'sv_low', scope: 'orgs', name: 'Low balance', query: '', chip: 'low', createdBy: 'meera@cognilix.ai' },
      { id: 'sv_ent', scope: 'orgs', name: 'Paid Enterprise', query: 'tier:paid', chip: 'all', createdBy: 'ananya@cognilix.ai' },
      { id: 'sv_mfa', scope: 'users', name: 'MFA Disabled', query: 'mfa:off', createdBy: 'rushil@cognilix.ai' },
      { id: 'sv_admins', scope: 'users', name: 'Org Admins', query: 'role:org_admin', createdBy: 'ananya@cognilix.ai' },
      { id: 'sv_pending', scope: 'users', name: 'Invite Pending', query: 'status:pending', createdBy: 'kabir@cognilix.ai' },
    ],
    bulkJobs: [
      { id: 'job_1', kind: 'reinvite', targetCount: 14, processedCount: 14, summary: 'Re-sent onboarding invites (Trial batch)', actor: 'ananya@cognilix.ai', status: 'completed', createdAt: iso(420) },
      { id: 'job_2', kind: 'extend_access', targetCount: 6, processedCount: 6, summary: 'Extended Q4 pilot access by +14d', actor: 'rushil@cognilix.ai', status: 'completed', createdAt: iso(1680) },
    ],
  };
}
