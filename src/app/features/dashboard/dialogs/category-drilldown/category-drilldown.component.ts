import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ChartConfiguration } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ExpenseStatsService } from '../../../expense/services/expense-stats.service';
import {
  CategoryMonthlyStatsResponseDTO,
  DateRangePreset,
  TopVendorsResponseDTO,
} from '../../../expense/models/expense.model';
import { BottomSheetComponent } from '../../../../shared/components/bottom-sheet/bottom-sheet.component';
import { InrCurrencyPipe } from '../../../shared/pipes/inr-currency.pipe';
import { INK_GRID, INK_TEXT, INK_TOOLTIP_BG } from '../../models/dashboard.model';

@Component({
  selector: 'app-category-drilldown',
  standalone: true,
  imports: [CommonModule, RouterLink, BaseChartDirective, BottomSheetComponent, InrCurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet [title]="categoryName()" [subtitle]="presetLabel()" (closed)="closed.emit()">
      <div class="space-y-4">
        <div class="rounded-2xl border border-slate-200/70 bg-slate-50/80 p-4">
          <p class="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Monthly trend · {{ year() }}
          </p>
          <div class="relative mt-3 h-40 w-full">
            @if (isLoading()) {
              <div class="flex h-full items-center justify-center">
                <svg class="h-5 w-5 animate-spin text-indigo-500" viewBox="0 0 24 24" fill="none">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-opacity="0.25"
                    stroke-width="4"
                  />
                  <path
                    d="M22 12a10 10 0 0 1-10 10"
                    stroke="currentColor"
                    stroke-width="4"
                    stroke-linecap="round"
                  />
                </svg>
              </div>
            } @else if (monthly()) {
              <canvas baseChart [data]="chartData()" [options]="chartOptions" type="bar"></canvas>
            } @else {
              <div class="flex h-full items-center justify-center text-xs text-slate-400">
                No data for this year.
              </div>
            }
          </div>
        </div>

        @if (vendors() && vendors()!.vendors.length > 0) {
          <div>
            <p class="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Top vendors in this category
            </p>
            <ul class="space-y-1.5">
              @for (v of vendors()!.vendors; track v.spentOn) {
                <li
                  class="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/80 px-3 py-2 text-sm"
                >
                  <span class="min-w-0 truncate text-slate-700" [title]="v.spentOn">{{
                    v.spentOn
                  }}</span>
                  <span class="shrink-0 font-semibold tabular-nums text-slate-900">{{
                    v.amount | inr
                  }}</span>
                </li>
              }
            </ul>
          </div>
        }

        <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            (click)="closed.emit()"
            class="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition-all hover:border-slate-300 hover:text-slate-900"
          >
            Close
          </button>
          <a
            routerLink="/expenses"
            [queryParams]="{ categoryId: categoryId(), preset: dateRangePreset() }"
            (click)="closed.emit()"
            class="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
          >
            See all expenses
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="2"
              stroke="currentColor"
              class="h-4 w-4"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
              />
            </svg>
          </a>
        </div>
      </div>
    </app-bottom-sheet>
  `,
})
export class CategoryDrilldownDialogComponent {
  private readonly stats = inject(ExpenseStatsService);

  readonly categoryId = input.required<number>();
  readonly categoryName = input.required<string>();
  readonly dateRangePreset = input.required<DateRangePreset>();
  readonly presetLabel = input<string>('');
  readonly year = input.required<number>();
  readonly paymentMethods = input<string[]>([]);

  readonly closed = output<void>();

  protected readonly isLoading = signal(true);
  protected readonly monthly = signal<CategoryMonthlyStatsResponseDTO | null>(null);
  protected readonly vendors = signal<TopVendorsResponseDTO | null>(null);

  protected readonly chartData = computed<ChartConfiguration<'bar'>['data']>(() => {
    const m = this.monthly();
    return {
      labels: m?.months.map((x) => x.monthName.slice(0, 3)) ?? [],
      datasets: [
        {
          data: m?.months.map((x) => Number(x.amount) || 0) ?? [],
          backgroundColor: 'rgba(99, 102, 241, 0.55)',
          borderColor: '#6366f1',
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    };
  });

  protected readonly chartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 500, easing: 'easeOutQuart' },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: INK_GRID },
        ticks: {
          color: INK_TEXT,
          font: { size: 10 },
          callback: (v) => {
            const n = Number(v);
            if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
            if (n >= 1_000) return `₹${(n / 1_000).toFixed(1)}K`;
            return `₹${n}`;
          },
        },
      },
      x: { grid: { display: false }, ticks: { color: INK_TEXT, font: { size: 10 } } },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: INK_TOOLTIP_BG,
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          title: (items) => {
            const idx = items[0]?.dataIndex ?? 0;
            return this.monthly()?.months[idx]?.monthName ?? '';
          },
          label: (ctx) =>
            new Intl.NumberFormat('en-IN', {
              style: 'currency',
              currency: 'INR',
              maximumFractionDigits: 2,
            }).format(Number(ctx.parsed.y) || 0),
        },
      },
    },
  };

  constructor() {
    effect(() => {
      const id = this.categoryId();
      const y = this.year();
      const preset = this.dateRangePreset();
      const pm = this.paymentMethods();
      untracked(() => this.load(id, y, preset, pm));
    });
  }

  private load(categoryId: number, year: number, preset: DateRangePreset, pm: string[]): void {
    this.isLoading.set(true);
    const pmArg = pm.length ? pm : null;

    forkJoin({
      monthly: this.stats
        .getMonthlyTotalsForYear(year, categoryId, pmArg ?? undefined)
        .pipe(catchError(() => of(null))),
      vendors: this.stats
        .getTopVendors(preset, 5, pmArg, categoryId)
        .pipe(catchError(() => of(null))),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe(({ monthly, vendors }) => {
        this.monthly.set(monthly);
        this.vendors.set(vendors);
      });
  }
}
