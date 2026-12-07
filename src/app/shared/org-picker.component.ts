import { Component, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-org-picker',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="op-wrap" (click)="$event.stopPropagation()">
      @if (mode() === 'multi') {
        <div class="op-chips">
          @for (id of selectedIds(); track id) {
            <span class="pill pill-indigo">
              {{ store.orgName(id) }}
              @if (!disabled()) {
                <button type="button" class="op-x" (click)="removeMulti(id)" title="Remove org">×</button>
              }
            </span>
          }
          @if (!disabled()) {
            <input
              class="inp op-inp"
              [ngModel]="q()"
              (ngModelChange)="q.set($event); open.set(true)"
              (focus)="open.set(true)"
              [placeholder]="placeholder()"
            />
          }
        </div>
      } @else {
        <div class="op-single">
          <input
            class="inp"
            [disabled]="disabled()"
            [ngModel]="open() ? q() : singleDisplay()"
            (ngModelChange)="q.set($event); open.set(true)"
            (focus)="q.set(''); open.set(true)"
            [placeholder]="placeholder()"
          />
          @if (allowAll() && value() && !disabled()) {
            <button type="button" class="op-clear" (click)="pickSingle('')" title="Clear org filter">×</button>
          }
        </div>
      }

      @if (open() && !disabled()) {
        <div class="op-drop">
          @if (mode() === 'single' && allowAll()) {
            <button type="button" class="op-opt" (click)="pickSingle('')">
              <b>All organizations</b>
              <span class="muted">Across {{ store.state().orgs.length }} orgs</span>
            </button>
          }
          @if (mode() === 'single' && allowGlobal()) {
            <button type="button" class="op-opt" (click)="pickSingle('global')">
              <b>Global</b>
              <span class="muted">Platform-wide events</span>
            </button>
          }
          @for (o of matches(); track o.id) {
            <button
              type="button"
              class="op-opt"
              (click)="mode() === 'multi' ? toggleMulti(o.id) : pickSingle(o.id)"
            >
              <div>
                <b class="mono">{{ o.id }}</b>
                <div class="muted" style="font-size:11px">{{ o.domains[0] || 'Email-only' }} · {{ o.id }}</div>
              </div>
              <span class="pill" style="font-size:10.5px">{{ o.type }}</span>
            </button>
          } @empty {
            <div class="muted" style="padding:10px 12px; font-size:12px">No matching organizations</div>
          }
          @if (totalMatched() > 8) {
            <div class="muted" style="padding:6px 10px; font-size:11px; border-top:1px solid var(--ds-border)">
              Showing top 8 of {{ totalMatched() }} matches — type to narrow
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .op-wrap { position: relative; min-width: 220px; }
    .op-single { position: relative; display: flex; align-items: center; }
    .op-clear { position: absolute; right: 7px; border: none; background: transparent; color: var(--ds-text-muted); cursor: pointer; font-size: 15px; line-height: 1; }
    .op-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .op-inp { width: 185px; padding: 4px 8px; font-size: 12px; }
    .op-x { border: none; background: transparent; color: inherit; cursor: pointer; font-size: 13px; padding: 0 2px; line-height: 1; }
    .op-drop { position: absolute; left: 0; right: 0; top: calc(100% + 4px); min-width: 260px; max-height: 280px; overflow-y: auto; background: var(--ds-surface-raised); border: 1px solid var(--ds-border-strong); border-radius: 8px; box-shadow: 0 12px 28px rgba(0,0,0,0.18); z-index: 820; padding: 4px; display: grid; gap: 2px; }
    .op-opt { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left; border: none; background: transparent; padding: 7px 9px; border-radius: 6px; cursor: pointer; font-size: 12.5px; color: var(--ds-text); }
    .op-opt:hover { background: var(--ds-hover); }
  `],
})
export class OrgPickerComponent {
  readonly store = inject(MockStoreService);

  mode = input<'single' | 'multi'>('single');
  value = input<string>('');
  selectedIds = input<string[]>([]);
  allowAll = input<boolean>(false);
  allowGlobal = input<boolean>(false);
  disabled = input<boolean>(false);
  placeholder = input<string>('Search organization…');

  valueChange = output<string>();
  selectedIdsChange = output<string[]>();

  q = signal('');
  open = signal(false);

  readonly allMatches = computed(() => {
    const query = this.q().trim().toLowerCase();
    const taken = new Set(this.mode() === 'multi' ? this.selectedIds() : []);
    return this.store.state().orgs.filter((o) => {
      if (taken.has(o.id)) return false;
      if (!query) return true;
      return `${o.name} ${o.domains.join(' ')} ${o.id}`.toLowerCase().includes(query);
    });
  });

  readonly totalMatched = computed(() => this.allMatches().length);
  readonly matches = computed(() => this.allMatches().slice(0, 8));

  singleDisplay(): string {
    const v = this.value();
    if (!v) return this.allowAll() ? 'All organizations' : '';
    if (v === 'global') return 'Global';
    return this.store.orgName(v);
  }

  @HostListener('document:click')
  onDocClick(): void {
    this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.open.set(false);
  }

  pickSingle(id: string): void {
    this.valueChange.emit(id);
    this.q.set('');
    this.open.set(false);
  }

  toggleMulti(id: string): void {
    const cur = this.selectedIds();
    this.selectedIdsChange.emit(cur.includes(id) ? cur : [...cur, id]);
    this.q.set('');
    this.open.set(false);
  }

  removeMulti(id: string): void {
    this.selectedIdsChange.emit(this.selectedIds().filter((x) => x !== id));
  }
}
