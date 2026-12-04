import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MockStoreService } from '../data/mock-store.service';

@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (total() > 0) {
      <div class="pager">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
          <span class="muted">Showing <b>{{ startIdx() }}–{{ endIdx() }}</b> of <b>{{ total() }}</b></span>
          @if (store.isFull()) {
            <span class="pill mono" style="font-size:10.5px" title="Keyset cursor pagination offset">cursor: {{ cursorToken() }}</span>
          }
        </div>
        <div class="pg-ctrl">
          <label class="muted" style="display:flex; align-items:center; gap:5px; font-size:12px">
            Rows
            <select class="sel pg-sel" [ngModel]="pageSize()" (ngModelChange)="onSizeChange(+$event)">
              <option [value]="15">15</option>
              <option [value]="25">25</option>
              <option [value]="50">50</option>
            </select>
          </label>
          <span class="muted mono" style="font-size:11.5px">{{ page() + 1 }} / {{ maxPage() + 1 }}</span>
          <button class="btn btn-sm" [disabled]="page() <= 0" (click)="pageChange.emit(0)">« First</button>
          <button class="btn btn-sm" [disabled]="page() <= 0" (click)="pageChange.emit(page() - 1)">‹ Prev</button>
          <button class="btn btn-sm" [disabled]="page() >= maxPage()" (click)="pageChange.emit(page() + 1)">Next ›</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-top: 1px solid var(--ds-border); background: var(--ds-surface); border-radius: 0 0 10px 10px; font-size: 12px; flex-wrap: wrap; }
    .pg-ctrl { display: flex; align-items: center; gap: 8px; }
    .pg-sel { width: auto; padding: 3px 6px; font-size: 12px; }
  `],
})
export class PagerComponent {
  readonly store = inject(MockStoreService);
  total = input.required<number>();
  page = input.required<number>();
  pageSize = input<number>(15);

  pageChange = output<number>();
  pageSizeChange = output<number>();

  readonly maxPage = computed(() => Math.max(0, Math.ceil(this.total() / this.pageSize()) - 1));
  readonly startIdx = computed(() => (this.total() === 0 ? 0 : this.page() * this.pageSize() + 1));
  readonly endIdx = computed(() => Math.min(this.total(), (this.page() + 1) * this.pageSize()));
  readonly cursorToken = computed(() => 'cur_' + ((this.startIdx() * 2654435761) >>> 0).toString(36).padStart(6, '0').slice(0, 6));

  onSizeChange(size: number): void {
    this.pageSizeChange.emit(size);
    this.pageChange.emit(0);
  }
}
