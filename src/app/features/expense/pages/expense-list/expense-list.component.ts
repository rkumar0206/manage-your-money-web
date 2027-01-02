import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  effect,
  untracked,
  viewChild,
  input,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import {
  AMOUNT_OPERATORS,
  AmountFilterOperator,
  DEFAULT_PILL_CLASS,
  DATE_RANGE_PRESETS,
  DateRangePreset,
  Expense,
  ExpenseSearchRequest,
  PAYMENT_METHOD_MAP,
} from '../../models/expense.model';
import { ExpenseService } from '../../services/expense.service';
import { ExpenseCategoryService } from '../../../expense-category/services/expense-category.service';
import { CategoryName } from '../../../expense-category/models/expense-category.model';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { CopyExpenseDialogComponent } from '../../../shared/components/copy-expense-dialog/copy-expense-dialog.component';
import { MoveExpenseDialogComponent } from '../../../shared/components/move-expense-dialog/move-expense-dialog.component';
import { ExpenseFilterStore } from '../../stores/expense-filter.store';
import {
  PageTab,
  PageTabsComponent,
} from '../../../../shared/components/page-tabs/page-tabs.component';

import { OdometerComponent } from '../../../../shared/components/odometer/odometer.component';
import {
  SwipeAction,
  SwipeActionRowComponent,
} from '../../../../shared/components/swipe-action-row/swipe-action-row.component';
import { OriginMenuComponent } from '../../../../shared/components/origin-menu/origin-menu.component';
import { OriginMenuItem } from '../../../../shared/components/origin-menu/origin-menu-panel.component';
import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { HoldToConfirmButtonComponent } from '../../../../shared/components/hold-to-confirm/hold-to-confirm.component';
import { CollapseOnRemoveDirective } from '../../../../shared/directives/collapse-on-remove.directive';
import { ToastService } from '../../../../core/services/toast.service';
import { extractHttpErrorMessage } from '../../../shared/utils/http-error.util';

@Component({
  selector: 'app-expense-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ScrollingModule,
    CopyExpenseDialogComponent,
    MoveExpenseDialogComponent,
    PageTabsComponent,
    OdometerComponent,
    SwipeActionRowComponent,
    OriginMenuComponent,
    BottomSheetComponent,
    HoldToConfirmButtonComponent,
    CollapseOnRemoveDirective,
  ],
  templateUrl: './expense-list.component.html',
  styleUrl: './expense-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseListComponent {
  private readonly expenseService = inject(ExpenseService);
  private readonly categoryService = inject(ExpenseCategoryService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);

  /** ?categoryId= (query param binding). */
  readonly categoryId = input<string | undefined>(undefined);

  // ===========================================================================
  // Data
  // ===========================================================================

  protected readonly expenses = signal<Expense[]>([]);
  protected readonly categories = signal<CategoryName[]>([]);
  protected readonly availablePaymentMethods = signal<string[]>([]);

  protected readonly isLoading = signal(true);
  protected readonly isLoadingMore = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  // ---- Server aggregates ----
  protected readonly serverTotal = signal<number | null>(null);
  protected readonly serverCount = signal<number | null>(null);
  protected readonly isLoadingTotal = signal(false);

  // ---- Pagination ----
  private readonly currentPage = signal(0);
  protected readonly hasMore = signal(true);

  // --------- Copy and Move ----------
  protected readonly copyTarget = signal<Expense | null>(null);
  protected readonly copyLoading = signal(false);
  protected readonly copyError = signal<string | null>(null);

  protected readonly moveTarget = signal<Expense | null>(null);
  protected readonly moveLoading = signal(false);
  protected readonly moveError = signal<string | null>(null);

  // ===========================================================================
  // Filter state
  // ===========================================================================

  private readonly filterStore = inject(ExpenseFilterStore);

  protected readonly searchTerm = this.filterStore.searchTerm;
  protected readonly selectedCategoryId = this.filterStore.categoryId;
  protected readonly selectedPaymentMethods = this.filterStore.paymentMethods;
  protected readonly amountOperator = this.filterStore.amountOperator;
  protected readonly amount = this.filterStore.amount;
  protected readonly amountTo = this.filterStore.amountTo;
  protected readonly dateRangePreset = this.filterStore.dateRangePreset;
  protected readonly createdFrom = this.filterStore.createdFrom;
  protected readonly createdTo = this.filterStore.createdTo;

  /** UI-only toggle for the advanced filter panel. */
  protected readonly advancedOpen = signal(false);

  protected readonly amountOperators = AMOUNT_OPERATORS;
  protected readonly dateRangePresets = DATE_RANGE_PRESETS;

  // ===========================================================================
  // Delete / sheet
  // ===========================================================================

  private readonly deleteSheet = viewChild(BottomSheetComponent);

  protected readonly deleteTarget = signal<Expense | null>(null);
  protected readonly deleteLoading = signal(false);
  protected readonly removingId = signal<number | null>(null);

  private pendingRemoveId: number | null = null;

  protected readonly tabs: PageTab[] = [
    { label: 'Ledger', route: '/expenses', exact: true },
    { label: 'Categories', route: '/categories', exact: true },
    { label: 'Insights', route: '/expenses/insights', exact: true },
  ];

  // ===========================================================================
  // Virtual scroll
  // ===========================================================================

  /** Virtual row height: 120px card + 12px bottom gap. Keep in sync with template. */
  protected readonly itemSize = 132;

  protected readonly viewportHeight = computed(() => this.expenses().length * this.itemSize);

  // ===========================================================================
  // Derived — filter criteria, active-filter count, labels
  // ===========================================================================

  protected readonly criteria = computed<ExpenseSearchRequest>(() => {
    const c: ExpenseSearchRequest = {};

    const term = this.searchTerm().trim();
    if (term) c.spentOn = term;

    const catId = this.selectedCategoryId();
    if (catId != null) c.categoryId = catId;

    const methods = [...this.selectedPaymentMethods()];
    if (methods.length > 0) c.paymentMethods = methods;

    const op = this.amountOperator();
    const amt = this.amount();
    if (op && amt != null) {
      c.amountOperator = op;
      c.amount = amt;
      if (op === 'IS_BETWEEN') {
        const to = this.amountTo();
        if (to != null) c.amountTo = to;
      }
    }

    const preset = this.dateRangePreset();
    if (preset && preset !== 'ALL_TIME') {
      c.dateRangePreset = preset;
    } else {
      const from = this.createdFrom();
      const to = this.createdTo();
      if (from) c.createdFrom = new Date(from).toISOString();
      if (to) c.createdTo = new Date(to).toISOString();
    }

    return c;
  });

  protected readonly activeFilterCount = computed(() => {
    let n = 0;
    if (this.searchTerm().trim()) n++;
    if (this.selectedCategoryId() != null) n++;
    if (this.selectedPaymentMethods().size > 0) n++;
    if (this.amountOperator() && this.amount() != null) n++;
    const preset = this.dateRangePreset();
    if (preset && preset !== 'ALL_TIME') n++;
    else if (this.createdFrom() || this.createdTo()) n++;
    return n;
  });

  protected readonly hasAnyFilter = computed(() => this.activeFilterCount() > 0);

  protected readonly activeCategoryName = computed(() => {
    const id = this.selectedCategoryId();
    if (id == null) return null;
    return this.categories().find((c) => c.id === id)?.name ?? `#${id}`;
  });

  protected readonly datePresetLabel = computed(() => {
    const preset = this.dateRangePreset();
    if (!preset || preset === 'ALL_TIME') return null;
    return DATE_RANGE_PRESETS.find((p) => p.value === preset)?.label ?? null;
  });

  protected readonly totalLabel = computed(() => {
    const category = this.activeCategoryName();
    const preset = this.datePresetLabel();

    const base = category ? `Total in ${category}` : 'Total spent';
    return preset ? `${base} · ${preset}` : base;
  });

  protected readonly showAmountTo = computed(() => this.amountOperator() === 'IS_BETWEEN');

  protected readonly showCustomRange = computed(() => {
    const p = this.dateRangePreset();
    return p === 'ALL_TIME';
  });

  protected readonly deleteMessage = computed(() => {
    const e = this.deleteTarget();
    if (!e) return '';
    const label = e.spentOn?.trim() || e.categoryName || 'this expense';
    return `${label} (${this.formatCurrency(e.amount)}) will be permanently removed. This action cannot be undone.`;
  });

  protected onScrollIndexChange(index: number): void {
    const total = this.expenses().length;
    if (total > 0 && index >= total - 10 && this.hasMore() && !this.isLoadingMore()) {
      this.loadMore();
    }
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  constructor() {
    this.seedFromUrl(this.route.snapshot.queryParamMap);

    effect(() => {
      const qp = this.categoryId();
      untracked(() => {
        if (qp == null) return;
        const parsed = Number(qp);
        if (!Number.isNaN(parsed) && parsed !== this.selectedCategoryId()) {
          this.selectedCategoryId.set(parsed);
        }
      });
    });

    this.loadCategories();
    this.loadPaymentMethods();

    toObservable(this.criteria)
      .pipe(
        debounceTime(300),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((criteria) => {
        this.loadFirstPage();
        this.syncUrlFromCriteria(criteria);
      });
  }

  private seedFromUrl(params: ParamMap): void {
    const q = params.get('q');
    if (q != null) this.searchTerm.set(q);

    const catId = params.get('categoryId');
    if (catId != null) {
      const n = Number(catId);
      if (!Number.isNaN(n)) this.selectedCategoryId.set(n);
    }

    const pm = params.get('pm');
    if (pm != null) {
      this.selectedPaymentMethods.set(new Set(pm.split(',').filter(Boolean)));
    }

    const preset = params.get('preset') as DateRangePreset | null;
    if (preset != null && DATE_RANGE_PRESETS.some((p) => p.value === preset)) {
      this.dateRangePreset.set(preset);
    }

    const op = params.get('op') as AmountFilterOperator | null;
    if (op != null && AMOUNT_OPERATORS.some((o) => o.value === op)) {
      this.amountOperator.set(op);
    }

    const amt = params.get('amt');
    if (amt != null) {
      const n = Number(amt);
      if (!Number.isNaN(n)) this.amount.set(n);
    }

    const amtTo = params.get('amtTo');
    if (amtTo != null) {
      const n = Number(amtTo);
      if (!Number.isNaN(n)) this.amountTo.set(n);
    }

    const from = params.get('from');
    if (from != null) this.createdFrom.set(from);

    const to = params.get('to');
    if (to != null) this.createdTo.set(to);
  }

  private syncUrlFromCriteria(c: ExpenseSearchRequest): void {
    const desired: Record<string, string | null> = {
      q: c.spentOn ?? null,
      categoryId: c.categoryId != null ? String(c.categoryId) : null,
      pm: c.paymentMethods?.length ? c.paymentMethods.join(',') : null,
      preset: this.dateRangePreset(),
      op: c.amountOperator ?? null,
      amt: c.amount != null ? String(c.amount) : null,
      amtTo: c.amountTo != null ? String(c.amountTo) : null,
      from: c.createdFrom ?? null,
      to: c.createdTo ?? null,
    };

    const current = this.route.snapshot.queryParamMap;
    let changed = false;
    for (const key of Object.keys(desired)) {
      if ((current.get(key) ?? null) !== desired[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: desired,
      replaceUrl: true,
    });
  }

  // ===========================================================================
  // Data loading
  // ===========================================================================

  protected loadFirstPage(): void {
    this.currentPage.set(0);
    this.expenses.set([]);
    this.hasMore.set(true);

    const snapshot = this.criteria();
    this.loadPage(0, snapshot, true);
    this.loadTotal(snapshot);
  }

  private loadPage(page: number, criteria: ExpenseSearchRequest, first: boolean): void {
    if (first) {
      this.isLoading.set(true);
      this.errorMessage.set(null);
    } else {
      this.isLoadingMore.set(true);
    }

    this.expenseService
      .search(criteria, page, 50, 'created,desc')
      .pipe(
        finalize(() => {
          if (first) this.isLoading.set(false);
          else this.isLoadingMore.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          if (JSON.stringify(this.criteria()) !== JSON.stringify(criteria)) return;

          this.expenses.update((curr) =>
            first ? (res.content ?? []) : [...curr, ...(res.content ?? [])],
          );
          this.currentPage.set(page);
          this.hasMore.set(!res.last);

          if (first) this.serverCount.set(res.totalElements ?? 0);
        },
        error: () => {
          this.errorMessage.set('Could not load expenses. Please try again.');
          this.hasMore.set(false);
        },
      });
  }

  private loadTotal(criteria: ExpenseSearchRequest): void {
    this.isLoadingTotal.set(true);
    this.expenseService
      .searchTotal(criteria)
      .pipe(finalize(() => this.isLoadingTotal.set(false)))
      .subscribe({
        next: (total) => {
          if (JSON.stringify(this.criteria()) !== JSON.stringify(criteria)) return;
          this.serverTotal.set(Number(total) || 0);
        },
        error: () => {
          if (JSON.stringify(this.criteria()) !== JSON.stringify(criteria)) return;
          this.serverTotal.set(null);
        },
      });
  }

  protected loadMore(): void {
    if (this.isLoading() || this.isLoadingMore() || !this.hasMore()) return;
    this.loadPage(this.currentPage() + 1, this.criteria(), false);
  }

  protected reload(): void {
    this.loadFirstPage();
  }

  private loadCategories(): void {
    this.categoryService.getNames().subscribe({
      next: (data) => this.categories.set(data ?? []),
      error: () => {
        /* silent */
      },
    });
  }

  private loadPaymentMethods(): void {
    this.expenseService.distinctPaymentMethods().subscribe({
      next: (methods) => this.availablePaymentMethods.set(methods.methods ?? []),
      error: () => {
        /* silent */
      },
    });
  }

  // ===========================================================================
  // Filter mutations
  // ===========================================================================

  protected onSearchInput(value: string): void {
    this.searchTerm.set(value);
  }

  protected onCategoryChange(value: string): void {
    const parsed = value === '' ? null : Number(value);
    const next = parsed != null && !Number.isNaN(parsed) ? parsed : null;

    if (this.selectedCategoryId() === next) return;

    this.selectedCategoryId.set(next);
  }

  protected togglePaymentFilter(method: string): void {
    this.selectedPaymentMethods.update((curr) => {
      const next = new Set(curr);
      next.has(method) ? next.delete(method) : next.add(method);
      return next;
    });
  }

  protected isPaymentSelected(method: string): boolean {
    return this.selectedPaymentMethods().has(method);
  }

  protected onAmountOperatorChange(value: string): void {
    const op = (value || null) as AmountFilterOperator | null;
    this.amountOperator.set(op);
    if (op !== 'IS_BETWEEN') this.amountTo.set(null);
    if (!op) this.amount.set(null);
  }

  protected onAmountInput(value: string): void {
    const n = value === '' ? null : Number(value);
    this.amount.set(n != null && !Number.isNaN(n) ? n : null);
  }

  protected onAmountToInput(value: string): void {
    const n = value === '' ? null : Number(value);
    this.amountTo.set(n != null && !Number.isNaN(n) ? n : null);
  }

  protected onDateRangePresetChange(value: string): void {
    this.dateRangePreset.set(value as DateRangePreset);
    if (value !== 'ALL_TIME') {
      this.createdFrom.set('');
      this.createdTo.set('');
    }
  }

  protected onCreatedFromChange(value: string): void {
    this.createdFrom.set(value);
  }

  protected onCreatedToChange(value: string): void {
    this.createdTo.set(value);
  }

  protected toggleAdvanced(): void {
    this.advancedOpen.update((v) => !v);
  }

  protected clearAllFilters(): void {
    this.filterStore.reset();
  }

  // ===========================================================================
  // Card / menu / swipe actions
  // ===========================================================================

  protected navigateToEdit(expense: Expense): void {
    void this.router.navigate(['/expenses', expense.id, 'edit']);
  }

  protected swipeActionsFor(_expense: Expense): SwipeAction[] {
    return [
      {
        id: 'edit',
        label: 'Edit',
        iconPath: ICONS.edit,
        className: 'bg-indigo-500 text-white',
      },
      {
        id: 'delete',
        label: 'Delete',
        iconPath: ICONS.trash,
        className: 'bg-red-500 text-white',
      },
    ];
  }

  protected onSwipeAction(actionId: string, expense: Expense): void {
    if (actionId === 'edit') this.navigateToEdit(expense);
    else if (actionId === 'delete') this.openDeleteSheet(expense);
  }

  protected menuItemsFor(_expense: Expense): OriginMenuItem[] {
    return [
      { id: 'edit', label: 'Edit', iconPath: ICONS.edit },
      { id: 'copy', label: 'Copy', iconPath: ICONS.copy },
      { id: 'move', label: 'Move', iconPath: ICONS.move },
      { id: 'delete', label: 'Delete', iconPath: ICONS.trash, danger: true },
    ];
  }

  protected onMenuAction(actionId: string, expense: Expense): void {
    switch (actionId) {
      case 'edit':
        this.navigateToEdit(expense);
        break;
      case 'copy':
        this.copyError.set(null);
        this.copyTarget.set(expense);
        break;
      case 'move':
        this.moveError.set(null);
        this.moveTarget.set(expense);
        break;
      case 'delete':
        this.openDeleteSheet(expense);
        break;
    }
  }

  // ===========================================================================
  // Delete (bottom sheet + hold to confirm)
  // ===========================================================================

  protected openDeleteSheet(expense: Expense): void {
    this.deleteTarget.set(expense);
  }

  protected closeDeleteSheet(): void {
    if (this.deleteLoading()) return;
    this.deleteSheet()?.close();
  }

  protected onDeleteSheetClosed(): void {
    this.deleteTarget.set(null);
    if (this.pendingRemoveId != null) {
      this.removingId.set(this.pendingRemoveId);
      this.pendingRemoveId = null;
    }
  }

  protected confirmDelete(expense: Expense): void {
    if (this.deleteLoading()) return;
    this.deleteLoading.set(true);

    this.expenseService
      .remove(expense.id)
      .pipe(finalize(() => this.deleteLoading.set(false)))
      .subscribe({
        next: () => {
          this.pendingRemoveId = expense.id;
          this.deleteSheet()?.close();
          this.toast.success('Expense deleted');
          // Refresh aggregate from server — keeps everything authoritative.
          this.loadTotal(this.criteria());
          this.serverCount.update((c) => (c == null ? null : Math.max(0, c - 1)));
        },
        error: (err: unknown) => {
          const msg = extractHttpErrorMessage(
            err,
            'Could not delete the expense. Please try again.',
          );
          this.toast.error(msg);
          this.deleteSheet()?.close();
        },
      });
  }

  protected onDeleteCollapseDone(expenseId: number): void {
    this.expenses.update((list) => list.filter((e) => e.id !== expenseId));
    if (this.removingId() === expenseId) this.removingId.set(null);
  }

  // ---------------------------------------------------------------------------
  // Copy
  // ---------------------------------------------------------------------------

  protected cancelCopy(): void {
    if (this.copyLoading()) return;
    this.copyTarget.set(null);
    this.copyError.set(null);
  }

  protected onConfirmCopy(isoDate: string): void {
    const src = this.copyTarget();
    if (!src) return;

    this.copyLoading.set(true);
    this.copyError.set(null);

    this.expenseService
      .create({
        spentOn: src.spentOn,
        currency: '₹',
        amount: Number(src.amount),
        categoryId: src.categoryId,
        paymentMethods: src.paymentMethods ?? [],
        created: isoDate,
      })
      .pipe(finalize(() => this.copyLoading.set(false)))
      .subscribe({
        next: () => {
          this.copyTarget.set(null);
          this.toast.success('Expense copied');
          this.reload();
        },
        error: (err: unknown) => {
          this.copyError.set(
            extractHttpErrorMessage(err, 'Could not copy the expense. Please try again.'),
          );
        },
      });
  }

  // ---------------------------------------------------------------------------
  // Move
  // ---------------------------------------------------------------------------

  protected cancelMove(): void {
    if (this.moveLoading()) return;
    this.moveTarget.set(null);
    this.moveError.set(null);
  }

  protected onConfirmMove(newCategoryId: number): void {
    const src = this.moveTarget();
    if (!src) return;

    this.moveLoading.set(true);
    this.moveError.set(null);

    this.expenseService
      .update(src.id, {
        spentOn: src.spentOn,
        amount: Number(src.amount),
        categoryId: newCategoryId,
        paymentMethods: src.paymentMethods ?? [],
        created: src.created,
      })
      .pipe(finalize(() => this.moveLoading.set(false)))
      .subscribe({
        next: () => {
          this.moveTarget.set(null);
          this.toast.success('Expense moved');
          this.reload();
        },
        error: (err: unknown) => {
          this.moveError.set(
            extractHttpErrorMessage(err, 'Could not move the expense. Please try again.'),
          );
        },
      });
  }

  // ===========================================================================
  // Template helpers
  // ===========================================================================

  protected readonly trashIcon = ICONS.trash;

  protected trackById = (_: number, item: Expense): number => item.id;

  protected formatCurrency(value: number | null | undefined): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);
  }

  protected formatDate(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';

    const pad = (n: number) => String(n).padStart(2, '0');

    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = d.getFullYear();

    let hours = d.getHours();
    const minutes = pad(d.getMinutes());
    const meridiem = hours >= 12 ? 'PM' : 'AM';

    hours = hours % 12;
    if (hours === 0) hours = 12;
    const hh = pad(hours);

    return `${day}-${month}-${year} ${hh}:${minutes} ${meridiem}`;
  }

  protected methodLabel(method: string): string {
    return PAYMENT_METHOD_MAP.get(method)?.label ?? method.replace(/_/g, ' ');
  }

  protected pillClassFor(method: string): string {
    const base =
      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap';
    const color = PAYMENT_METHOD_MAP.get(method)?.pillClass ?? DEFAULT_PILL_CLASS;
    return `${base} ${color}`;
  }

  protected methodColorClasses(method: string): string {
    return PAYMENT_METHOD_MAP.get(method)?.pillClass ?? DEFAULT_PILL_CLASS;
  }

  protected goToNewExpense(): void {
    const cat = this.selectedCategoryId();
    this.router.navigate(['/expenses', 'new'], {
      queryParams: cat != null ? { categoryId: cat } : undefined,
    });
  }
}

const ICONS = {
  edit: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10',
  copy: 'M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25',
  move: 'M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
  trash:
    'm14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0',
} as const;
