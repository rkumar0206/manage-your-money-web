import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { Observable, finalize, of, switchMap } from 'rxjs';

import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';
import { ToastService } from '../../../../core/services/toast.service';
import { RecurringBillService } from '../../services/recurring-bill.service';
import {
  BILL_KIND_MAP,
  BILL_STATUS_BADGES,
  BillKind,
  BillStatus,
  FREQUENCY_MAP,
  OCCURRENCE_STATUS_BADGES,
  OccurrenceResponse,
  OccurrenceStatus,
  RecurringBillResponse,
} from '../../models/recurring-bill.model';
import { DEFAULT_PILL_CLASS, PAYMENT_METHOD_MAP } from '../../../expense/models/expense.model';

import {
  PillGlideTabsComponent,
  PillOption,
} from '../../../../shared/components/pill-glide-tabs/pill-glide-tabs.component';
import {
  SwipeAction,
  SwipeActionRowComponent,
} from '../../../../shared/components/swipe-action-row/swipe-action-row.component';
import { OriginMenuComponent } from '../../../../shared/components/origin-menu/origin-menu.component';
import { OriginMenuItem } from '../../../../shared/components/origin-menu/origin-menu-panel.component';
import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { HoldToConfirmButtonComponent } from '../../../../shared/components/hold-to-confirm/hold-to-confirm.component';
import { CollapseOnRemoveDirective } from '../../../../shared/directives/collapse-on-remove.directive';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { PayOccurrenceDialogComponent } from '../../dialogs/pay-occurrence-dialog/pay-occurrence-dialog.component';
import { AdjustOccurrenceDialogComponent } from '../../dialogs/adjust-occurrence-dialog/adjust-occurrence-dialog.component';
import { SkipOccurrenceDialogComponent } from '../../dialogs/ skip-occurrence-dialog/skip-occurrence-dialog.component';
import { ReminderStore } from '../../stores/reminder.store';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

type Tab = 'open' | 'history';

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

const ICONS = {
  pay: 'M4.5 12.75l6 6 9-13.5',
  skip: 'M3 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 0 1 0 1.954l-7.108 4.061A1.125 1.125 0 0 1 3 16.811V8.69ZM12.75 8.689c0-.864.933-1.406 1.683-.977l7.108 4.061a1.125 1.125 0 0 1 0 1.954l-7.108 4.061a1.125 1.125 0 0 1-1.683-.977V8.69Z',
  edit: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10',
  reopen:
    'M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99',
  archive:
    'M20.25 7.5 19.5 6H4.5L3.75 7.5M4.5 6V19.5A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V6m-15 0h15M9.75 10.5h4.5',
  pause: 'M15.75 5.25v13.5m-7.5-13.5v13.5',
  play: 'M5.25 5.25 18 12 5.25 18.75V5.25Z',
} as const;

@Component({
  selector: 'app-bill-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ScrollingModule,
    InrCurrencyPipe,
    PillGlideTabsComponent,
    SwipeActionRowComponent,
    OriginMenuComponent,
    BottomSheetComponent,
    HoldToConfirmButtonComponent,
    CollapseOnRemoveDirective,
    ConfirmDialogComponent,
    PayOccurrenceDialogComponent,
    SkipOccurrenceDialogComponent,
    AdjustOccurrenceDialogComponent,
    SkipOccurrenceDialogComponent,
  ],
  templateUrl: './bill-detail.component.html',
  styleUrl: './bill-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillDetailComponent {
  private readonly billService = inject(RecurringBillService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();

  private readonly archiveSheet = viewChild(BottomSheetComponent);

  // ---- Bill state ----
  protected readonly bill = signal<RecurringBillResponse | null>(null);
  protected readonly isLoadingBill = signal(true);
  protected readonly billError = signal<string | null>(null);
  protected readonly billBusy = signal<'pause' | 'resume' | 'archive' | null>(null);

  // ---- Occurrences ----
  protected readonly allOccurrences = signal<OccurrenceResponse[]>([]);
  protected readonly isLoadingOccurrences = signal(true);
  protected readonly activeTab = signal<Tab>('open');

  protected readonly removingOccurrenceId = signal<number | null>(null);

  // ---- Dialogs / sheets ----
  protected readonly payTarget = signal<OccurrenceResponse | null>(null);
  protected readonly skipTarget = signal<OccurrenceResponse | null>(null);
  protected readonly adjustTarget = signal<OccurrenceResponse | null>(null);
  protected readonly reopenTarget = signal<OccurrenceResponse | null>(null);
  protected readonly reopening = signal(false);
  protected readonly archiveSheetOpen = signal(false);

  private pendingCollapseId: number | null = null;
  private navigateAfterArchive = false;

  protected readonly archiveIcon = ICONS.archive;

  protected readonly openSwipeActions: SwipeAction[] = [
    { id: 'adjust', label: 'Adjust', iconPath: ICONS.edit, className: 'bg-sky-500 text-white' },
    { id: 'skip', label: 'Skip', iconPath: ICONS.skip, className: 'bg-amber-500 text-white' },
    { id: 'pay', label: 'Pay', iconPath: ICONS.pay, className: 'bg-emerald-500 text-white' },
  ];

  protected readonly historySwipeActions: SwipeAction[] = [
    {
      id: 'reopen',
      label: 'Reopen',
      iconPath: ICONS.reopen,
      className: 'bg-indigo-500 text-white',
    },
  ];

  protected readonly openMenuItems: OriginMenuItem[] = [
    { id: 'pay', label: 'Pay', iconPath: ICONS.pay },
    { id: 'skip', label: 'Skip', iconPath: ICONS.skip },
    { id: 'adjust', label: 'Adjust', iconPath: ICONS.edit },
  ];

  protected readonly historyMenuItems: OriginMenuItem[] = [
    { id: 'reopen', label: 'Reopen', iconPath: ICONS.reopen },
  ];

  private readonly reminderStore = inject(ReminderStore);

  // ---- Derived ----
  protected readonly billId = computed(() => {
    const n = Number(this.id());
    return Number.isNaN(n) ? null : n;
  });

  protected readonly openOccurrences = computed<OccurrenceResponse[]>(() =>
    [...this.allOccurrences()]
      .filter((o) => o.status === 'PENDING' || o.status === 'OVERDUE')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id),
  );

  protected readonly historyOccurrences = computed<OccurrenceResponse[]>(() =>
    [...this.allOccurrences()]
      .filter((o) => o.status === 'PAID' || o.status === 'SKIPPED')
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.id - a.id),
  );

  protected readonly tabOptions = computed<PillOption[]>(() => [
    { value: 'open', label: 'Open', count: this.openOccurrences().length },
    { value: 'history', label: 'History', count: this.historyOccurrences().length },
  ]);

  protected readonly activeOccurrences = computed(() =>
    this.activeTab() === 'open' ? this.openOccurrences() : this.historyOccurrences(),
  );

  protected readonly activeViewportHeight = computed(() => {
    const n = this.activeOccurrences().length;
    if (n === 0) return 0;
    return Math.min(440, Math.max(96, n * 96));
  });

  protected readonly reopenMessage = computed(() => {
    const occ = this.reopenTarget();
    if (!occ) return '';
    return `Reopening "${occ.billName}" (${this.formatDate(occ.dueDate)}) will delete the linked expense and mark the occurrence as open again.`;
  });

  constructor() {
    effect(() => {
      const numId = this.billId();
      if (numId != null) {
        untracked(() => this.loadAll(numId));
      }
    });
  }

  // =========================================================================
  // Loading
  // =========================================================================

  private loadAll(billId: number): void {
    this.billError.set(null);
    this.isLoadingBill.set(true);
    this.isLoadingOccurrences.set(true);
    this.bill.set(null);
    this.allOccurrences.set([]);

    this.billService
      .getById(billId)
      .pipe(finalize(() => this.isLoadingBill.set(false)))
      .subscribe({
        next: (b) => this.bill.set(b),
        error: () => this.billError.set('Could not load this recurring bill.'),
      });

    this.loadOccurrences(billId, false);
  }

  private loadBillSilent(billId: number): void {
    this.billService.getById(billId).subscribe({
      next: (b) => this.bill.set(b),
      error: () => {
        /* silent */
      },
    });
  }

  private loadOccurrences(billId: number, silent: boolean): void {
    if (!silent) this.isLoadingOccurrences.set(true);

    this.fetchOccurrencePages(billId, 0, [])
      .pipe(
        finalize(() => {
          if (!silent) this.isLoadingOccurrences.set(false);
        }),
      )
      .subscribe({
        next: (all) => this.allOccurrences.set(all),
        error: () => {
          if (!silent) this.toast.error('Could not load occurrences.');
        },
      });
  }

  private fetchOccurrencePages(
    billId: number,
    page: number,
    acc: OccurrenceResponse[],
  ): Observable<OccurrenceResponse[]> {
    return this.billService
      .searchOccurrences({ billId, page, size: 200, sort: 'dueDate,asc' })
      .pipe(
        switchMap((res) => {
          const content = res.content ?? [];
          const combined = [...acc, ...content];
          if (res.last || content.length === 0 || combined.length >= 2000) {
            return of(combined);
          }
          return this.fetchOccurrencePages(billId, page + 1, combined);
        }),
      );
  }

  protected reload(): void {
    const id = this.billId();
    if (id != null) this.loadAll(id);
  }

  // =========================================================================
  // Bill actions
  // =========================================================================

  protected togglePause(bill: RecurringBillResponse): void {
    if (this.billBusy() !== null) return;
    const pausing = bill.status === 'ACTIVE';
    this.billBusy.set(pausing ? 'pause' : 'resume');

    const req$ = pausing ? this.billService.pause(bill.id) : this.billService.resume(bill.id);

    req$.pipe(finalize(() => this.billBusy.set(null))).subscribe({
      next: (updated) => {
        this.bill.set(updated);
        this.toast.success(pausing ? `"${bill.name}" paused` : `"${bill.name}" resumed`);
        // Pause deletes future pending occurrences; resume regenerates them.
        this.loadOccurrences(bill.id, true);
        this.reminderStore.refreshCount();
      },
      error: () => {
        this.toast.error(pausing ? 'Could not pause the bill.' : 'Could not resume the bill.');
      },
    });
  }

  protected openArchiveSheet(): void {
    this.archiveSheetOpen.set(true);
  }

  protected closeArchiveSheet(): void {
    if (this.billBusy() === 'archive') return;
    this.archiveSheet()?.close();
  }

  protected onArchiveSheetClosed(): void {
    this.archiveSheetOpen.set(false);
    if (this.navigateAfterArchive) {
      this.navigateAfterArchive = false;
      void this.router.navigate(['/bills']);
    }
  }

  protected confirmArchive(): void {
    const bill = this.bill();
    if (!bill || this.billBusy() === 'archive') return;

    this.billBusy.set('archive');
    this.billService
      .archive(bill.id)
      .pipe(finalize(() => this.billBusy.set(null)))
      .subscribe({
        next: () => {
          this.toast.success(`"${bill.name}" archived`);
          this.reminderStore.refreshCount();
          this.navigateAfterArchive = true;
          this.archiveSheet()?.close();
        },
        error: () => {
          this.toast.error('Could not archive the bill.');
        },
      });
  }

  // =========================================================================
  // Occurrence actions
  // =========================================================================

  protected onTabChange(value: string): void {
    this.activeTab.set(value as Tab);
  }

  protected openPayDialog(occ: OccurrenceResponse): void {
    this.payTarget.set(occ);
  }

  protected openSkipDialog(occ: OccurrenceResponse): void {
    this.skipTarget.set(occ);
  }

  protected openAdjustDialog(occ: OccurrenceResponse): void {
    this.adjustTarget.set(occ);
  }

  protected onOpenSwipe(actionId: string, occ: OccurrenceResponse): void {
    if (actionId === 'pay') this.openPayDialog(occ);
    else if (actionId === 'skip') this.openSkipDialog(occ);
    else if (actionId === 'adjust') this.openAdjustDialog(occ);
  }

  protected onOpenMenu(actionId: string, occ: OccurrenceResponse): void {
    if (actionId === 'pay') this.openPayDialog(occ);
    else if (actionId === 'skip') this.openSkipDialog(occ);
    else if (actionId === 'adjust') this.openAdjustDialog(occ);
  }

  protected onHistorySwipe(actionId: string, occ: OccurrenceResponse): void {
    if (actionId === 'reopen') this.reopenTarget.set(occ);
  }

  protected onHistoryMenu(actionId: string, occ: OccurrenceResponse): void {
    if (actionId === 'reopen') this.reopenTarget.set(occ);
  }

  // ---- Dialog results ----

  protected onPaid(updated: OccurrenceResponse): void {
    this.toast.success(`"${updated.billName}" paid`);
    this.reminderStore.refreshCount();
    this.pendingCollapseId = updated.id;
  }

  protected onPayDialogClosed(): void {
    this.payTarget.set(null);
    this.triggerPendingCollapse();
  }

  protected onSkipped(updated: OccurrenceResponse): void {
    this.toast.info(`"${updated.billName}" skipped`);
    this.reminderStore.refreshCount();
    this.pendingCollapseId = updated.id;
  }

  protected onSkipDialogClosed(): void {
    this.skipTarget.set(null);
    this.triggerPendingCollapse();
  }

  protected onAdjusted(updated: OccurrenceResponse): void {
    this.adjustTarget.set(null);
    this.allOccurrences.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
    this.reminderStore.refreshCount();
    const id = this.billId();
    if (id != null) this.loadBillSilent(id);
  }

  protected onAdjustDialogClosed(): void {
    this.adjustTarget.set(null);
  }

  protected cancelReopen(): void {
    if (this.reopening()) return;
    this.reopenTarget.set(null);
  }

  protected confirmReopen(occ: OccurrenceResponse): void {
    if (this.reopening()) return;
    this.reopening.set(true);

    this.billService
      .reopenOccurrence(occ.id)
      .pipe(finalize(() => this.reopening.set(false)))
      .subscribe({
        next: () => {
          this.reopenTarget.set(null);
          this.toast.success('Occurrence reopened');
          this.reminderStore.refreshCount();
          this.removingOccurrenceId.set(occ.id);
        },
        error: (err) => {
          this.reopenTarget.set(null);
          const msg = extractHttpErrorMessage(err, 'Could not reopen occurrence.');
          this.toast.error(msg);
        },
      });
  }

  private triggerPendingCollapse(): void {
    if (this.pendingCollapseId != null) {
      this.removingOccurrenceId.set(this.pendingCollapseId);
      this.pendingCollapseId = null;
    }
  }

  protected onOccurrenceCollapsed(id: number): void {
    this.allOccurrences.update((list) => list.filter((o) => o.id !== id));
    if (this.removingOccurrenceId() === id) this.removingOccurrenceId.set(null);
    const billId = this.billId();
    if (billId != null) {
      this.loadOccurrences(billId, true);
      this.loadBillSilent(billId);
    }
  }

  // =========================================================================
  // Template helpers
  // =========================================================================

  protected kindIcon(bill: RecurringBillResponse): string {
    return KIND_ICONS[bill.kind] ?? KIND_ICONS.BILL;
  }

  protected kindLabel(bill: RecurringBillResponse): string {
    return BILL_KIND_MAP.get(bill.kind)?.label ?? bill.kind;
  }

  protected statusBadge(status: BillStatus) {
    return BILL_STATUS_BADGES[status];
  }

  protected occStatusBadge(status: OccurrenceStatus) {
    return OCCURRENCE_STATUS_BADGES[status];
  }

  protected scheduleText(bill: RecurringBillResponse): string {
    const f = FREQUENCY_MAP.get(bill.frequency);
    if (!f) return bill.frequency;
    return bill.interval === 1 ? `Every ${f.unit}` : `Every ${bill.interval} ${f.unit}s`;
  }

  protected methodLabel(method: string): string {
    return PAYMENT_METHOD_MAP.get(method)?.label ?? method.replace(/_/g, ' ');
  }

  protected methodPillClass(method: string): string {
    const base =
      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ';
    return base + (PAYMENT_METHOD_MAP.get(method)?.pillClass ?? DEFAULT_PILL_CLASS);
  }

  protected formatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }

  protected formatDateTime(isoInstant: string): string {
    const d = new Date(isoInstant);
    if (Number.isNaN(d.getTime())) return isoInstant;
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }

  protected dayNumber(isoDate: string): string {
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return String(d.getDate()).padStart(2, '0');
  }

  protected monthShort(isoDate: string): string {
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(d);
  }

  protected relativeDueLabel(days: number): string {
    if (days < 0) return `Overdue by ${Math.abs(days)}d`;
    if (days === 0) return 'Due today';
    return `Due in ${days}d`;
  }

  protected trackOccurrenceById = (_: number, occ: OccurrenceResponse): number => occ.id;
}
