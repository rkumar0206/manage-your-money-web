import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
  effect,
  untracked,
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
import {
  CategoryName,
} from '../../../expense-category/models/expense-category.model';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  ScrollingModule,
} from '@angular/cdk/scrolling';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ExpenseMenuComponent } from '../../../shared/components/expense-menu/expense-menu.component';
import { ComponentPortal } from '@angular/cdk/portal';
import {
  CopyExpenseDialogComponent
} from '../../../shared/components/copy-expense-dialog/copy-expense-dialog.component';
import {
  MoveExpenseDialogComponent
} from '../../../shared/components/move-expense-dialog/move-expense-dialog.component';
import { ExpenseFilterStore } from '../../stores/expense-filter.store';
import { PageTab, PageTabsComponent } from '../../../../shared/components/page-tabs/page-tabs.component';

@Component({
  selector: 'app-expense-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ConfirmDialogComponent,
    ScrollingModule,
    CopyExpenseDialogComponent,
    MoveExpenseDialogComponent,
    PageTabsComponent,
  ],
  templateUrl: './expense-list.component.html',
  styleUrl: './expense-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseListComponent {
  private readonly expenseService = inject(ExpenseService);
  private readonly categoryService = inject(ExpenseCategoryService);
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
  // Delete / menu
  // ===========================================================================

  private readonly overlay = inject(Overlay);
  private overlayRef: OverlayRef | null = null;

  protected readonly deleteTarget = signal<Expense | null>(null);
  protected readonly deleteLoading = signal(false);

  // Define the tabs for this section
  protected readonly tabs: PageTab[] = [
    { label: 'Ledger', route: '/expenses', exact: true },
    { label: 'Categories', route: '/categories', exact: true },
    { label: 'Insights', route: '/expenses/insights', exact: true },
  ];

  // ===========================================================================
  // Derived — filter criteria, active-filter count, labels
  // ===========================================================================

  /** Builds the criteria object sent to the backend. Strips empty values. */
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
    // Trigger a fetch when within 10 items of the end
    if (total > 0 && index >= total - 10 && this.hasMore() && !this.isLoadingMore()) {
      this.loadMore();
    }
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  constructor() {
    // 1. Seed the store from URL on mount (URL is authoritative when present).
    this.seedFromUrl(this.route.snapshot.queryParamMap);

    // 2. Input → store: apply ?categoryId even if the route later changes.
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

    // 3. Criteria changes → reload + write URL.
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

  /** Reads URL query params and overrides store state for the ones present. */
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

  /** Mirrors the current filter state into the URL. No-op if nothing changed. */
  private syncUrlFromCriteria(c: ExpenseSearchRequest): void {
    const desired: Record<string, string | null> = {
      q: c.spentOn ?? null,
      categoryId: c.categoryId != null ? String(c.categoryId) : null,
      pm: c.paymentMethods?.length ? c.paymentMethods.join(',') : null,
      //preset: c.dateRangePreset ?? null,
      preset: this.dateRangePreset(),
      op: c.amountOperator ?? null,
      amt: c.amount != null ? String(c.amount) : null,
      amtTo: c.amountTo != null ? String(c.amountTo) : null,
      from: c.createdFrom ?? null,
      to: c.createdTo ?? null,
    };

    const current = this.route.snapshot.queryParamMap;
    const keys = Object.keys(desired);
    let changed = false;
    for (const key of keys) {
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
          // Drop if criteria changed mid-flight.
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
        /* silent — non-critical for the expense list */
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
  //  menu
  // ===========================================================================

  protected openMenu(expense: Expense, event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();

    // Close any existing menu
    this.closeMenu();

    const origin = event.currentTarget as HTMLElement;

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(origin)
      .withPositions([
        // Preferred: below the button, right-aligned
        { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
        // Fallback: above the button, right-aligned
        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
      ])
      .withPush(true);

    this.overlayRef = this.overlay.create({
      positionStrategy,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      panelClass: 'expense-menu-panel',
    });

    const portal = new ComponentPortal(ExpenseMenuComponent);
    const ref = this.overlayRef.attach(portal);

    ref.setInput('expense', expense);
    ref.setInput('categoryId', this.selectedCategoryId());

    ref.instance.closed.subscribe(() => this.closeMenu());
    ref.instance.deleted.subscribe((e) => {
      this.closeMenu();
      this.requestDelete(e);
    });

    ref.instance.copyRequested.subscribe((e) => {
      this.closeMenu();
      this.copyError.set(null);
      this.copyTarget.set(e);
    });

    ref.instance.moveRequested.subscribe((e) => {
      this.closeMenu();
      this.moveError.set(null);
      this.moveTarget.set(e);
    });

    // Clicking the transparent backdrop closes the menu
    this.overlayRef.backdropClick().subscribe(() => this.closeMenu());
  }

  private closeMenu(): void {
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }

  // ===========================================================================
  // Delete
  // ===========================================================================

  protected requestDelete(expense: Expense): void {
    this.closeMenu();
    this.deleteTarget.set(expense);
  }

  protected cancelDelete(): void {
    if (this.deleteLoading()) return;
    this.deleteTarget.set(null);
  }

  protected onConfirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;

    this.deleteLoading.set(true);
    this.expenseService
      .remove(target.id)
      .pipe(finalize(() => this.deleteLoading.set(false)))
      .subscribe({
        next: () => {
          this.expenses.update((list) => list.filter((e) => e.id !== target.id));
          this.deleteTarget.set(null);
          // Refresh aggregate from server — keeps everything authoritative.
          this.loadTotal(this.criteria());
          this.serverCount.update((c) => (c == null ? null : Math.max(0, c - 1)));
        },
        error: () => {
          this.errorMessage.set('Could not delete the expense. Please try again.');
          this.deleteTarget.set(null);
        },
      });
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
          this.reload();
        },
        error: () => {
          this.copyError.set('Could not copy the expense. Please try again.');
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
          this.reload();
        },
        error: () => {
          this.moveError.set('Could not move the expense. Please try again.');
        },
      });
  }

  // ===========================================================================
  // Template helpers
  // ===========================================================================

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
    if (hours === 0) hours = 12; // 12 AM / 12 PM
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
