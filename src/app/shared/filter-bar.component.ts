import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface FilterChip {
  key: string;
  label: string;
}

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="fb-wrap">
      <div class="fb-row">
        @if (showViews()) {
          @if (!saving()) {
            <select
              class="sel fb-views"
              aria-label="Saved views"
              [ngModel]="activeViewId() ?? ''"
              (ngModelChange)="onViewSelect($event)"
            >
              <option value="">{{ allLabel() }}</option>
              @for (v of views(); track v.id) {
                <option [value]="v.id">{{ v.name }}</option>
              }
              @if (canSaveView()) {
                <option value="__save__">+ Save current view…</option>
              }
            </select>
          } @else {
            <span class="fb-save-inline">
              <input
                class="inp fb-save-inp"
                [(ngModel)]="draftViewName"
                placeholder="View name…"
                (keydown.enter)="confirmSave()"
              />
              <button type="button" class="btn btn-sm btn-primary" [disabled]="!draftViewName.trim()" (click)="confirmSave()">Save</button>
              <button type="button" class="btn btn-sm" (click)="saving.set(false)">×</button>
            </span>
          }
        }

        <input
          class="inp fb-search"
          [ngModel]="query()"
          (ngModelChange)="queryChange.emit($event)"
          [placeholder]="placeholder()"
        />

        @if (showFiltersButton()) {
          <div class="fb-pop-anchor">
            <button
              type="button"
              class="btn fb-filter-btn"
              [class.btn-primary]="open() || activeFiltersCount() > 0"
              (click)="toggleOpen($event)"
            >
              <span>Filters</span>
              @if (activeFiltersCount() > 0) {
                <span class="fb-badge">{{ activeFiltersCount() }}</span>
              }
            </button>

            @if (open()) {
              <div class="fb-sheet-backdrop" (click)="open.set(false)"></div>
              <div class="fb-pop" (click)="$event.stopPropagation()">
                <div class="fb-pop-head">
                  <b>Filters</b>
                  <button type="button" class="btn btn-sm" (click)="open.set(false)">Done</button>
                </div>
                <div class="fb-pop-body">
                  <ng-content />
                </div>
              </div>
            }
          </div>
        }

        <ng-content select="[sort]" />
        <ng-content select="[actions]" />
      </div>

      @if (chips().length || query().trim()) {
        <div class="fb-chips">
          @if (query().trim()) {
            <button type="button" class="chip on" (click)="queryChange.emit('')">
              <span>Query: {{ query().trim() }}</span>
              <span class="chip-del">×</span>
            </button>
          }
          @for (c of chips(); track c.key) {
            <button type="button" class="chip on" (click)="removeChip.emit(c.key)">
              <span>{{ c.label }}</span>
              <span class="chip-del">×</span>
            </button>
          }
          <button type="button" class="fb-clear" (click)="clearAll.emit()">Clear all</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .fb-wrap { display: grid; gap: 8px; margin-bottom: 12px; }
    .fb-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .fb-views { width: auto; min-width: 145px; max-width: 210px; }
    .fb-save-inline { display: inline-flex; gap: 5px; align-items: center; }
    .fb-save-inp { width: 140px; padding: 5px 8px; font-size: 12.5px; }
    .fb-search { flex: 1; min-width: 200px; }
    .fb-pop-anchor { position: relative; }
    .fb-filter-btn { gap: 6px; }
    .fb-badge { background: rgba(255,255,255,0.22); border-radius: 999px; padding: 0 6px; font-size: 11px; font-weight: 700; }
    .fb-sheet-backdrop { display: none; }
    .fb-pop { position: absolute; top: calc(100% + 6px); right: 0; width: 320px; max-width: 92vw; background: var(--ds-surface-raised); border: 1px solid var(--ds-border-strong); border-radius: 10px; box-shadow: 0 16px 40px rgba(0,0,0,0.22); z-index: 860; overflow: hidden; }
    .fb-pop-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-sunken); font-size: 12.5px; }
    .fb-pop-body { padding: 12px 14px; display: grid; gap: 10px; max-height: 60vh; overflow-y: auto; }
    .fb-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .fb-chips .chip { padding: 3px 9px; font-size: 11.5px; }
    .fb-clear { border: none; background: transparent; color: var(--admin-accent); font-size: 12px; font-weight: 600; cursor: pointer; padding: 2px 6px; }
    .fb-clear:hover { text-decoration: underline; }

    @media (max-width: 640px) {
      .fb-views { width: 100%; max-width: none; }
      .fb-search { min-width: 0; width: 100%; flex-basis: 100%; }
      .fb-sheet-backdrop { display: block; position: fixed; inset: 0; background: var(--ds-overlay); z-index: 855; }
      .fb-pop { position: fixed; top: auto; left: 0; right: 0; bottom: 0; width: 100%; max-width: none; border-radius: 14px 14px 0 0; z-index: 860; }
      .fb-pop-body { max-height: 70vh; }
    }
  `],
})
export class FilterBarComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  query = input<string>('');
  placeholder = input<string>('Search…');
  allLabel = input<string>('Views: All');
  views = input<{ id: string; name: string }[]>([]);
  activeViewId = input<string | null>(null);
  activeFiltersCount = input<number>(0);
  chips = input<FilterChip[]>([]);
  canSaveView = input<boolean>(true);
  showViews = input<boolean>(true);
  showFiltersButton = input<boolean>(true);

  queryChange = output<string>();
  selectView = output<string | null>();
  saveView = output<string>();
  removeChip = output<string>();
  clearAll = output<void>();

  open = signal(false);
  saving = signal(false);
  draftViewName = '';

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(ev.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.open.set(false);
    this.saving.set(false);
  }

  toggleOpen(ev: MouseEvent): void {
    ev.stopPropagation();
    this.open.set(!this.open());
  }

  onViewSelect(val: string): void {
    if (val === '__save__') {
      this.draftViewName = '';
      this.saving.set(true);
      return;
    }
    this.selectView.emit(val || null);
  }

  confirmSave(): void {
    const clean = this.draftViewName.trim();
    if (!clean) return;
    this.saveView.emit(clean);
    this.draftViewName = '';
    this.saving.set(false);
  }
}
