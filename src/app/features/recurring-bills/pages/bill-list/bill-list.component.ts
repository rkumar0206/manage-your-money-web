import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { finalize } from 'rxjs';

import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';
import { RecurringBillService } from '../../services/recurring-bill.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  BILL_KIND_MAP,
  BILL_STATUS_BADGES,
  BillKind,
  BillStatus,
  OccurrenceResponse,
  RecurringBillResponse,
  RecurringBillSummaryResponse,
  FREQUENCY_MAP,
} from '../../models/recurring-bill.model';

import { OdometerComponent } from '../../../../shared/components/odometer/odometer.component';
import {
  PillGlideTabsComponent,
  PillOption,
} from '../../../../shared/components/pill-glide-tabs/pill-glide-tabs.component';
import { SearchExpandComponent } from '../../../../shared/components/search-expand/search-expand.component';
import {
  SwipeAction,
  SwipeActionRowComponent,
} from '../../../../shared/components/swipe-action-row/swipe-action-row.component';
import { OriginMenuComponent } from '../../../../shared/components/origin-menu/origin-menu.component';
import { OriginMenuItem } from '../../../../shared/components/origin-menu/origin-menu-panel.component';
import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { HoldToConfirmButtonComponent } from '../../../../shared/components/hold-to-confirm/hold-to-confirm.component';
import { CollapseOnRemoveDirective } from '../../../../shared/directives/collapse-on-remove.directive';
import { ReminderStore } from '../../stores/reminder.store';

type StatusFilter = 'ALL' | BillStatus;

interface UpcomingRow {
  occurrence: OccurrenceResponse;
  dueLabel: string;
  relativeLabel: string;
  tone: 'overdue' | 'soon' | 'normal';
}

const ICONS = {
  pause: 'M15.75 5.25v13.5m-7.5-13.5v13.5',
  play: 'M5.25 5.25 18 12 5.25 18.75V5.25Z',
  archive:
    'M20.25 7.5 19.5 6H4.5L3.75 7.5M4.5 6V19.5A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V6m-15 0h15M9.75 10.5h4.5',
  edit: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10',
  eye: 'M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
} as const;

const KIND_ICONS: Record<BillKind, string> = {
  BILL: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  SUBSCRIPTION:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M15.91 11.672a.375.375 0 0 1 0 .656l-5.603 3.113a.375.375 0 0 1-.557-.328V8.887c0-.286.307-.466.557-.327l5.603 3.112Z',
  RENT: 'm2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25',
  EMI: 'M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  SIP: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z',
  OTHER:
    'M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z',
};

@Component({
  selector: 'app-bill-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ScrollingModule,
    InrCurrencyPipe,
    OdometerComponent,
    PillGlideTabsComponent,
    SearchExpandComponent,
    SwipeActionRowComponent,
    OriginMenuComponent,
    BottomSheetComponent,
    HoldToConfirmButtonComponent,
    CollapseOnRemoveDirective,
  ],
  templateUrl: './bill-list.component.html',
  styleUrl: './bill-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillListComponent implements OnInit {
  private readonly billService = inject(RecurringBillService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly viewport = viewChild(CdkVirtualScrollViewport);
  private readonly archiveSheet = viewChild(BottomSheetComponent);

  protected readonly archiveIcon = ICONS.archive;

  // ---- State ----
  protected readonly summary = signal<RecurringBillSummaryResponse | null>(null);
  protected readonly upcoming = signal<OccurrenceResponse[]>([]);
  protected readonly bills = signal<RecurringBillResponse[]>([]);

  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly searchTerm = signal('');

  protected readonly isLoading = signal(true);
  protected readonly isLoadingMore = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly hasMore = signal(true);

  protected readonly upcomingOpen = signal(true);

  protected readonly archiveTarget = signal<RecurringBillResponse | null>(null);
  protected readonly archiving = signal(false);
  protected readonly busyBillId = signal<number | null>(null);
  protected readonly removingId = signal<number | null>(null);

  private readonly currentPage = signal(0);
  private pendingRemoveId: number | null = null;

  protected readonly statusOptions: PillOption[] = [
    { value: 'ALL', label: 'All' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'PAUSED', label: 'Paused' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  private readonly reminderStore = inject(ReminderStore);
  /** Card height (~96px) + 12px bottom gap. Keep in sync with the template. */
  protected readonly itemSize = 108;

  // ---- Derived ----
  protected readonly displayedBills = computed<RecurringBillResponse[]>(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const list = this.bills();
    if (!term) return list;
    return list.filter(
      (b) =>
        b.name.toLowerCase().includes(term) ||
        (b.categoryName ?? '').toLowerCase().includes(term) ||
        (b.note ?? '').toLowerCase().includes(term),
    );
  });

  protected readonly upcomingRows = computed<UpcomingRow[]>(() =>
    this.upcoming().map((occ) => {
      const d = occ.daysUntilDue;
      let relativeLabel: string;
      let tone: 'overdue' | 'soon' | 'normal';

      if (d < 0) {
        relativeLabel = `Overdue by ${Math.abs(d)}d`;
        tone = 'overdue';
      } else if (d === 0) {
        relativeLabel = 'Due today';
        tone = 'overdue';
      } else if (d <= 2) {
        relativeLabel = `Due in ${d}d`;
        tone = 'soon';
      } else {
        relativeLabel = `Due in ${d}d`;
        tone = 'normal';
      }

      return {
        occurrence: occ,
        dueLabel: this.formatDate(occ.dueDate),
        relativeLabel,
        tone,
      };
    }),
  );

  ngOnInit(): void {
    this.reload();
  }

  // ---- Loading ----

  protected reload(): void {
    this.errorMessage.set(null);
    this.loadSummary();
    this.loadUpcoming();
    this.loadFirstPage();
  }

  protected loadFirstPage(): void {
    this.currentPage.set(0);
    this.bills.set([]);
    this.hasMore.set(true);
    this.loadPage(0, true);
  }

  private loadSummary(): void {
    this.billService.summary().subscribe({
      next: (s) => this.summary.set(s),
      error: () => {
        /* silent — the strip just stays absent */
      },
    });
  }

  private loadUpcoming(): void {
    this.billService.upcoming(7).subscribe({
      next: (res) => this.upcoming.set(res.occurrences ?? []),
      error: () => {
        /* silent */
      },
    });
  }

  private refreshSummaryAndUpcoming(): void {
    this.loadSummary();
    this.loadUpcoming();
  }

  private loadPage(page: number, first: boolean): void {
    if (first) {
      this.isLoading.set(true);
      this.errorMessage.set(null);
    } else {
      this.isLoadingMore.set(true);
    }

    const filter = this.statusFilter();
    const status = filter === 'ALL' ? null : filter;

    this.billService
      .list({ status, includeArchived: false, page, size: 50, sort: 'created,desc' })
      .pipe(
        finalize(() => {
          if (first) this.isLoading.set(false);
          else this.isLoadingMore.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          if (this.statusFilter() !== filter) return;
          const content = res.content ?? [];
          this.bills.update((curr) => (first ? content : [...curr, ...content]));
          this.currentPage.set(page);
          this.hasMore.set(!res.last);
        },
        error: () => {
          if (this.statusFilter() !== filter) return;
          this.errorMessage.set('Could not load recurring bills. Please try again.');
          this.hasMore.set(false);
        },
      });
  }

  protected loadMore(): void {
    if (this.isLoading() || this.isLoadingMore() || !this.hasMore()) return;
    this.loadPage(this.currentPage() + 1, false);
  }

  protected onScrollIndexChange(index: number): void {
    const total = this.displayedBills().length;
    if (
      total > 0 &&
      index >= total - 6 &&
      this.hasMore() &&
      !this.isLoadingMore() &&
      !this.isLoading()
    ) {
      this.loadMore();
    }
  }

  // ---- Filters ----

  protected onStatusChange(value: string): void {
    const next = value as StatusFilter;
    if (next === this.statusFilter()) return;
    this.statusFilter.set(next);
    this.loadFirstPage();
    this.viewport()?.scrollToIndex(0);
  }

  protected onSearch(term: string): void {
    this.searchTerm.set(term);
    this.viewport()?.scrollToIndex(0);
  }

  protected clearFilters(): void {
    const filterChanged = this.statusFilter() !== 'ALL';
    this.searchTerm.set('');
    if (filterChanged) {
      this.statusFilter.set('ALL');
      this.loadFirstPage();
    }
    this.viewport()?.scrollToIndex(0);
  }

  // ---- Bill actions ----

  protected togglePause(bill: RecurringBillResponse): void {
    if (this.busyBillId() === bill.id) return;
    const pause = bill.status === 'ACTIVE';
    this.busyBillId.set(bill.id);

    const req$ = pause ? this.billService.pause(bill.id) : this.billService.resume(bill.id);

    req$.pipe(finalize(() => this.busyBillId.set(null))).subscribe({
      next: (updated) => {
        if (this.matchesCurrentFilter(updated.status)) {
          this.bills.update((list) => list.map((b) => (b.id === updated.id ? updated : b)));
        } else {
          this.removingId.set(bill.id);
        }
        this.toast.success(pause ? `"${bill.name}" paused` : `"${bill.name}" resumed`);
        this.refreshSummaryAndUpcoming();
        this.reminderStore.refreshCount();
      },
      error: () => {
        this.toast.error(pause ? 'Could not pause the bill.' : 'Could not resume the bill.');
      },
    });
  }

  protected openArchiveSheet(bill: RecurringBillResponse): void {
    this.archiveTarget.set(bill);
  }

  protected closeArchiveSheet(): void {
    if (this.archiving()) return;
    this.archiveSheet()?.close();
  }

  protected onArchiveSheetClosed(): void {
    this.archiveTarget.set(null);
    if (this.pendingRemoveId != null) {
      this.removingId.set(this.pendingRemoveId);
      this.pendingRemoveId = null;
    }
  }

  protected confirmArchive(bill: RecurringBillResponse): void {
    if (this.archiving()) return;
    this.archiving.set(true);

    this.billService
      .archive(bill.id)
      .pipe(finalize(() => this.archiving.set(false)))
      .subscribe({
        next: () => {
          this.pendingRemoveId = bill.id;
          this.archiveSheet()?.close();
          this.toast.success(`"${bill.name}" archived`);
          this.refreshSummaryAndUpcoming();
          this.reminderStore.refreshCount();
        },
        error: () => {
          this.toast.error('Could not archive the bill.');
        },
      });
  }

  protected onCollapseDone(billId: number): void {
    this.bills.update((list) => list.filter((b) => b.id !== billId));
    if (this.removingId() === billId) this.removingId.set(null);
  }

  protected onSwipeAction(actionId: string, bill: RecurringBillResponse): void {
    if (actionId === 'pause' || actionId === 'resume') this.togglePause(bill);
    else if (actionId === 'archive') this.openArchiveSheet(bill);
  }

  protected onMenuAction(actionId: string, bill: RecurringBillResponse): void {
    switch (actionId) {
      case 'view':
        void this.router.navigate(['/bills', bill.id]);
        break;
      case 'edit':
        void this.router.navigate(['/bills', bill.id, 'edit']);
        break;
      case 'pause':
      case 'resume':
        this.togglePause(bill);
        break;
      case 'archive':
        this.openArchiveSheet(bill);
        break;
    }
  }

  // ---- Per-bill view helpers ----

  protected swipeActionsFor(bill: RecurringBillResponse): SwipeAction[] {
    if (bill.status === 'ARCHIVED') return [];
    const actions: SwipeAction[] = [];

    if (bill.status === 'ACTIVE') {
      actions.push({
        id: 'pause',
        label: 'Pause',
        iconPath: ICONS.pause,
        className: 'bg-amber-500 text-white',
      });
    } else if (bill.status === 'PAUSED') {
      actions.push({
        id: 'resume',
        label: 'Resume',
        iconPath: ICONS.play,
        className: 'bg-emerald-500 text-white',
      });
    }

    actions.push({
      id: 'archive',
      label: 'Archive',
      iconPath: ICONS.archive,
      className: 'bg-red-500 text-white',
    });

    return actions;
  }

  protected menuItemsFor(bill: RecurringBillResponse): OriginMenuItem[] {
    const items: OriginMenuItem[] = [{ id: 'view', label: 'View details', iconPath: ICONS.eye }];

    if (bill.status !== 'ARCHIVED') {
      items.push({ id: 'edit', label: 'Edit', iconPath: ICONS.edit });
    }

    if (bill.status === 'ACTIVE') {
      items.push({ id: 'pause', label: 'Pause', iconPath: ICONS.pause });
    } else if (bill.status === 'PAUSED') {
      items.push({ id: 'resume', label: 'Resume', iconPath: ICONS.play });
    }

    if (bill.status !== 'ARCHIVED') {
      items.push({
        id: 'archive',
        label: 'Archive',
        iconPath: ICONS.archive,
        danger: true,
      });
    }

    return items;
  }

  protected kindIcon(bill: RecurringBillResponse): string {
    return KIND_ICONS[bill.kind] ?? KIND_ICONS.BILL;
  }

  protected kindLabel(bill: RecurringBillResponse): string {
    return BILL_KIND_MAP.get(bill.kind)?.label ?? bill.kind;
  }

  protected statusBadge(status: BillStatus) {
    return BILL_STATUS_BADGES[status];
  }

  protected scheduleText(bill: RecurringBillResponse): string {
    const f = FREQUENCY_MAP.get(bill.frequency);
    if (!f) return bill.frequency;
    if (bill.interval === 1) return `Every ${f.unit}`;
    return `Every ${bill.interval} ${f.unit}s`;
  }

  protected nextDueInfo(bill: RecurringBillResponse): {
    text: string;
    tone: 'overdue' | 'soon' | 'normal' | 'muted';
  } {
    if (bill.status === 'PAUSED') return { text: 'Paused', tone: 'muted' };
    if (bill.status === 'COMPLETED') return { text: 'Completed', tone: 'muted' };
    if (bill.status === 'ARCHIVED') return { text: 'Archived', tone: 'muted' };
    if (!bill.nextDueDate) return { text: 'No upcoming due', tone: 'muted' };

    const days = this.daysUntil(bill.nextDueDate);
    const dateLabel = this.formatDate(bill.nextDueDate);

    if (days < 0) return { text: `Overdue · ${dateLabel}`, tone: 'overdue' };
    if (days === 0) return { text: `Due today · ${dateLabel}`, tone: 'overdue' };
    if (days <= 3) return { text: `Due in ${days}d · ${dateLabel}`, tone: 'soon' };
    return { text: `Next · ${dateLabel}`, tone: 'normal' };
  }

  protected formatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(d);
  }

  private daysUntil(iso: string): number {
    const target = new Date(`${iso}T00:00:00`);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / 86_400_000);
  }

  private matchesCurrentFilter(status: BillStatus): boolean {
    const f = this.statusFilter();
    if (f === 'ALL') return status !== 'ARCHIVED';
    return status === f;
  }

  protected trackById = (_: number, bill: RecurringBillResponse): number => bill.id;

  protected navigateToBillDetailPage(bill: RecurringBillResponse) {
    this.router.navigate([`/bills/${bill.id}`]);
  }

  /**
   * Content-driven height for the virtual scroll viewport. Clamped by
   * `.bills-scroll-viewport { max-height: ... }` in SCSS so it scrolls only
   * when there are enough bills to overflow, with no empty space when short.
   */
  protected readonly billsViewportHeight = computed(() => {
    const count = this.displayedBills().length;
    if (count === 0) return 0;
    return count * this.itemSize;
  });
}
