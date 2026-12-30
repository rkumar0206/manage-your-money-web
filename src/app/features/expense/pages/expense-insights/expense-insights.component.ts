import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ChartConfiguration } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ExpenseStatsService } from '../../services/expense-stats.service';
import { ExpenseCategoryService } from '../../../expense-category/services/expense-category.service';
import { CategoryName } from '../../../expense-category/models/expense-category.model';
import {
  CategoryBreakdownResponseDTO,
  DATE_RANGE_PRESETS,
  DateRangePreset,
} from '../../models/expense.model';
import { DashboardCardComponent } from '../../../dashboard/components/dashboard-card/dashboard-card.component';
import { CHART_PALETTE, INK_TOOLTIP_BG } from '../../../dashboard/models/dashboard.model';
import {
  PageTab,
  PageTabsComponent,
} from '../../../../shared/components/page-tabs/page-tabs.component';

interface CategoryRow {
  id: number;
  name: string;
  amount: number;
  color: string;
}

interface SelectedCategoryRow extends CategoryRow {
  percent: number;
  formattedAmount: string;
}

@Component({
  selector: 'app-expense-insights',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageTabsComponent,
    DashboardCardComponent,
    BaseChartDirective,
  ],
  templateUrl: './expense-insights.component.html',
  styleUrl: './expense-insights.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseInsightsComponent {
  private readonly stats = inject(ExpenseStatsService);
  private readonly categoryService = inject(ExpenseCategoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private selectionInitialized = false;

  protected readonly presets = DATE_RANGE_PRESETS;

  protected readonly tabs: PageTab[] = [
    { label: 'Ledger', route: '/expenses', exact: true },
    { label: 'Categories', route: '/categories', exact: true },
    { label: 'Insights', route: '/expenses/insights', exact: true },
  ];

  // ---- State ----
  protected readonly preset = signal<DateRangePreset>('THIS_MONTH');
  protected readonly allCategories = signal<CategoryName[]>([]);
  protected readonly breakdown = signal<CategoryBreakdownResponseDTO | null>(null);
  protected readonly selectedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly selectionReady = signal(false);

  protected readonly isLoadingCategories = signal(true);
  protected readonly isLoadingBreakdown = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly toastMessage = signal<string | null>(null);

  private readonly urlCategoryIds = signal<number[] | null>(null);

  protected readonly chartType = 'doughnut' as const;

  // ---- Derived ----
  protected readonly presetLabel = computed(
    () => this.presets.find((p) => p.value === this.preset())?.label ?? 'This month',
  );

  /** Full category list merged with breakdown amounts; stable colors by category order. */
  protected readonly rows = computed<CategoryRow[]>(() => {
    const names = this.allCategories();
    const b = this.breakdown();

    const amounts = new Map<number, number>();
    for (const c of b?.categories ?? []) {
      amounts.set(c.categoryId, Number(c.amount) || 0);
    }

    const seen = new Set<number>();
    const list: CategoryRow[] = [];

    names.forEach((n, index) => {
      seen.add(n.id);
      list.push({
        id: n.id,
        name: n.name,
        amount: amounts.get(n.id) ?? 0,
        color: CHART_PALETTE[index % CHART_PALETTE.length],
      });
    });

    // Safety net: include any category present in breakdown but missing from names.
    for (const c of b?.categories ?? []) {
      if (seen.has(c.categoryId)) continue;
      const index = list.length;
      list.push({
        id: c.categoryId,
        name: c.categoryName,
        amount: Number(c.amount) || 0,
        color: CHART_PALETTE[index % CHART_PALETTE.length],
      });
    }

    return list;
  });

  protected readonly isAllSelected = computed(() => {
    const rows = this.rows();
    if (rows.length === 0) return false;
    const selected = this.selectedIds();
    return rows.every((r) => selected.has(r.id));
  });

  protected readonly selectedRows = computed(() => {
    const selected = this.selectedIds();
    return this.rows().filter((r) => selected.has(r.id));
  });

  protected readonly selectedTotal = computed(() =>
    this.selectedRows().reduce((sum, r) => sum + r.amount, 0),
  );

  protected readonly allTotal = computed(() => {
    const b = this.breakdown();
    if (b) return Number(b.totalAmount) || 0;
    return this.rows().reduce((sum, r) => sum + r.amount, 0);
  });

  protected readonly percentOfAll = computed(() => {
    const all = this.allTotal();
    return all > 0 ? (this.selectedTotal() / all) * 100 : 0;
  });

  /** Selected categories with spend > 0, sorted by amount desc, with share among selected. */
  protected readonly selectedWithPercent = computed<SelectedCategoryRow[]>(() => {
    const total = this.selectedTotal();
    return this.selectedRows()
      .filter((r) => r.amount > 0)
      .map((r) => ({
        ...r,
        percent: total > 0 ? (r.amount / total) * 100 : 0,
        formattedAmount: this.formatCurrency(r.amount),
      }))
      .sort((a, b) => b.amount - a.amount);
  });

  protected readonly formattedSelectedTotal = computed(() =>
    this.formatCurrency(this.selectedTotal()),
  );

  protected readonly topSelected = computed<SelectedCategoryRow | null>(() => {
    const list = this.selectedWithPercent();
    if (list.length === 0) return null;
    return list.reduce((max, item) => (item.amount > max.amount ? item : max), list[0]);
  });

  protected readonly chartData = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const items = this.selectedWithPercent();
    return {
      labels: items.map((i) => i.name),
      datasets: [
        {
          data: items.map((i) => i.amount),
          backgroundColor: items.map((i) => i.color),
          borderColor: '#ffffff',
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    };
  });

  protected readonly chartOptions: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: INK_TOOLTIP_BG,
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const item = this.selectedWithPercent()[ctx.dataIndex];
            const amount = item?.amount ?? (Number(ctx.parsed) || 0);
            const percent = item?.percent ?? 0;
            return `${ctx.label}: ${this.formatCurrency(amount)} (${percent.toFixed(1)}%)`;
          },
        },
      },
    },
  };

  constructor() {
    this.seedFromUrl(this.route.snapshot.queryParamMap);
    this.loadCategories();

    // Reload breakdown whenever preset changes.
    effect(() => {
      const preset = this.preset();
      untracked(() => this.loadBreakdown(preset));
    });

    // Sync preset + selected categories to URL.
    effect(() => {
      const ready = this.selectionReady();
      const preset = this.preset();
      const selected = this.selectedIds();
      const names = this.allCategories();

      untracked(() => {
        if (!ready) return;
        this.syncUrl(preset, selected, names);
      });
    });

    this.destroyRef.onDestroy(() => {
      if (this.toastTimer) clearTimeout(this.toastTimer);
    });
  }

  // ---- URL ----

  private seedFromUrl(params: ParamMap): void {
    const presetParam = params.get('preset') as DateRangePreset | null;
    if (presetParam && DATE_RANGE_PRESETS.some((p) => p.value === presetParam)) {
      this.preset.set(presetParam);
    }

    const catParam = params.get('cat');
    if (catParam) {
      const ids = catParam
        .split(',')
        .map((v) => Number(v))
        .filter((n) => !Number.isNaN(n));
      if (ids.length > 0) this.urlCategoryIds.set(ids);
    }
  }

  private syncUrl(
    preset: DateRangePreset,
    selected: ReadonlySet<number>,
    names: CategoryName[],
  ): void {
    const allSelected = names.length > 0 && names.every((n) => selected.has(n.id));

    const desired: Record<string, string | null> = {
      preset: preset !== 'THIS_MONTH' ? preset : null,
      cat:
        allSelected || selected.size === 0 ? null : [...selected].sort((a, b) => a - b).join(','),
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

  // ---- Loading ----

  private loadCategories(): void {
    this.isLoadingCategories.set(true);
    this.errorMessage.set(null);

    this.categoryService
      .getNames()
      .pipe(finalize(() => this.isLoadingCategories.set(false)))
      .subscribe({
        next: (names) => {
          const list = names ?? [];
          this.allCategories.set(list);
          this.initSelection(list);
        },
        error: () => {
          this.allCategories.set([]);
          this.errorMessage.set('Could not load categories.');
          this.selectionReady.set(true);
        },
      });
  }

  private initSelection(names: CategoryName[]): void {
    if (this.selectionInitialized) return;
    this.selectionInitialized = true;

    const urlIds = this.urlCategoryIds();
    if (urlIds && urlIds.length > 0) {
      const existing = new Set(names.map((n) => n.id));
      const valid = urlIds.filter((id) => existing.has(id));
      if (valid.length > 0) {
        this.selectedIds.set(new Set(valid));
        this.selectionReady.set(true);
        return;
      }
    }

    // Default: select all user categories.
    this.selectedIds.set(new Set(names.map((n) => n.id)));
    this.selectionReady.set(true);
  }

  private loadBreakdown(preset: DateRangePreset): void {
    this.isLoadingBreakdown.set(true);
    this.errorMessage.set(null);

    this.stats
      .getCategoryBreakdown(preset, 0)
      .pipe(finalize(() => this.isLoadingBreakdown.set(false)))
      .subscribe({
        next: (res) => {
          if (this.preset() !== preset) return;
          this.breakdown.set(res);
        },
        error: () => {
          if (this.preset() !== preset) return;
          this.breakdown.set(null);
          this.errorMessage.set('Could not load category breakdown.');
        },
      });
  }

  protected reload(): void {
    this.errorMessage.set(null);
    if (this.allCategories().length === 0) {
      this.loadCategories();
    }
    this.loadBreakdown(this.preset());
  }

  // ---- Filter mutations ----

  protected onPresetChange(value: string): void {
    const preset = value as DateRangePreset;
    if (DATE_RANGE_PRESETS.some((p) => p.value === preset)) {
      this.preset.set(preset);
    }
  }

  protected isSelected(id: number): boolean {
    return this.selectedIds().has(id);
  }

  protected toggleCategory(id: number): void {
    const current = this.selectedIds();
    const next = new Set(current);

    if (next.has(id)) {
      if (next.size === 1) {
        this.showToast('At least one category must be selected.');
        return;
      }
      next.delete(id);
    } else {
      next.add(id);
    }

    this.selectedIds.set(next);
  }

  protected toggleSelectAllOrFirst(): void {
    const rows = this.rows();
    if (rows.length === 0) return;

    if (this.isAllSelected()) {
      this.selectedIds.set(new Set([rows[0].id]));
    } else {
      this.selectedIds.set(new Set(rows.map((r) => r.id)));
    }
  }

  private showToast(message: string): void {
    this.toastMessage.set(message);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMessage.set(null), 2500);
  }

  // ---- Helpers ----

  private formatCurrency(v: number | null | undefined): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(v) || 0);
  }
}
