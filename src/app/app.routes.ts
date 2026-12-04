import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';
import { releaseGuard } from './release.guard';
import { ShellComponent } from './layout/shell.component';
import { AnalyticsComponent } from './pages/analytics.component';
import { ApprovalsComponent } from './pages/approvals.component';
import { AuditComponent } from './pages/audit.component';
import { BillingComponent } from './pages/billing.component';
import { FlagsComponent } from './pages/flags.component';
import { LoginComponent } from './pages/login.component';
import { OrgDetailComponent } from './pages/org-detail.component';
import { OrgsComponent } from './pages/orgs.component';
import { OverviewComponent } from './pages/overview.component';
import { PlansComponent } from './pages/plans.component';
import { RetentionComponent } from './pages/retention.component';
import { StaffComponent } from './pages/staff.component';
import { SupportSessionsComponent } from './pages/support-sessions.component';
import { UsersComponent } from './pages/users.component';
import { UserDetailComponent } from './pages/user-detail.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent, title: 'Sign in · Echo Admin' },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    canActivateChild: [releaseGuard],
    children: [
      { path: 'overview', component: OverviewComponent, title: 'Overview · Echo Admin' },
      { path: 'orgs', component: OrgsComponent, title: 'Organizations · Echo Admin' },
      { path: 'orgs/:id', component: OrgDetailComponent, title: 'Organization · Echo Admin' },
      { path: 'users', component: UsersComponent, title: 'Users · Echo Admin' },
      { path: 'users/:id', component: UserDetailComponent, title: 'User · Echo Admin' },
      { path: 'sessions', component: SupportSessionsComponent, title: 'Support sessions · Echo Admin' },
      { path: 'plans', component: PlansComponent, title: 'Plans · Echo Admin' },
      { path: 'billing', component: BillingComponent, title: 'Billing & usage · Echo Admin' },
      { path: 'approvals', component: ApprovalsComponent, title: 'Approvals · Echo Admin' },
      { path: 'retention', component: RetentionComponent, title: 'Data retention · Echo Admin' },
      { path: 'audit', component: AuditComponent, title: 'Audit log · Echo Admin' },
      { path: 'staff', component: StaffComponent, title: 'Staff & roles · Echo Admin' },
      { path: 'flags', component: FlagsComponent, title: 'Feature flags · Echo Admin' },
      { path: 'analytics', component: AnalyticsComponent, title: 'Product analytics · Echo Admin' },
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'overview' },
];
