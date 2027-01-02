import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { ChartConfiguration } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ExpenseStatsService } from '../../../expense/services/expense-stats.service';
import { DashboardCardComponent } from '../../components/dashboard-card/dashboard-card.component';
import { CategoryMonthlyStatsResponseDTO } from '../../../expense/models/expense.model';
import { INK_GRID, INK_TEXT, INK_TOOLTIP_BG } from '../../models/dashboard.model';
import {
  PillGlideTabsComponent,
  PillOption,
} from '../../../../shared/components/pill-glide-tabs/pill-glide-tabs.component';

type ViewMode = 'bar' | 'line';
type SeriesMode = 'monthly' | 'cumulative';

@Component({
  selector: 'app-monthly-trend',
  standalone: true,
  imports: [CommonModule, DashboardCardComponent, BaseChartDirective, PillGlideTabsComponent],
  templateUrl: './monthly-trend.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthlyTrendComponent {
  private readonly stats = inject(ExpenseStatsService);

  readonly year = input<number>(new Date().getFullYear());
  readonly paymentMethods = input<string[]>([]);

  protected readonly data = signal<CategoryMonthlyStatsResponseDTO | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly viewMode = signal<ViewMode>('bar');
  protected readonly seriesMode = signal<SeriesMode>('monthly');

  protected readonly viewOptions: PillOption[] = [
    { value: 'bar', label: 'Bar' },
    { value: 'line', label: 'Line' },
  ];
  protected readonly seriesOptions: PillOption[] = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'cumulative', label: 'Cumulative' },
  ];

  protected readonly chartType = computed<'bar' | 'line'>(() => this.viewMode());

  protected readonly chartData = computed<ChartConfiguration<'bar' | 'line'>['data']>(() => {
    const d = this.data();
    const months = d?.months ?? [];

    const raw = months.map((m) => Number(m.amount) || 0);
    const values =
      this.seriesMode() === 'cumulative'
        ? raw.reduce<number[]>((acc, v, i) => {
            acc.push((i === 0 ? 0 : acc[i - 1]) + v);
            return acc;
          }, [])
        : raw;

    const labels = months.map((m) => m.monthName.slice(0, 3));
    const labelText = this.seriesMode() === 'cumulative' ? 'Cumulative' : 'Spent';

    if (this.viewMode() === 'line') {
      return {
        labels,
        datasets: [
          {
            data: values,
            label: labelText,
            borderColor: '#6366f1',
            backgroundColor: 'rgba(99, 102, 241, 0.15)',
            fill: true,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: '#6366f1',
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            borderWidth: 2,
          },
        ],
      };
    }

    return {
      labels,
      datasets: [
        {
          data: values,
          label: labelText,
          backgroundColor: 'rgba(99, 102, 241, 0.55)',
          borderColor: '#6366f1',
          borderWidth: 1,
          borderRadius: 6,
          hoverBackgroundColor: '#6366f1',
        },
      ],
    };
  });

  protected readonly chartOptions = computed<ChartConfiguration<'bar' | 'line'>['options']>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 500, easing: 'easeOutQuart' },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: INK_GRID },
        ticks: {
          color: INK_TEXT,
          font: { size: 11 },
          callback: (v) => {
            const n = Number(v);
            if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`;
            if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
            if (n >= 1_000) return `₹${(n / 1_000).toFixed(1)}K`;
            return `₹${n}`;
          },
        },
      },
      x: {
        grid: { display: false },
        ticks: { color: INK_TEXT, font: { size: 11 } },
      },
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
            return this.data()?.months[idx]?.monthName ?? '';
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
  }));

  constructor() {
    effect(() => {
      const year = this.year();
      const methods = this.paymentMethods();
      untracked(() => this.load(year, methods));
    });
  }

  protected reload(): void {
    this.load(this.year(), this.paymentMethods());
  }

  protected onViewChange(v: string): void {
    this.viewMode.set(v as ViewMode);
  }

  protected onSeriesChange(v: string): void {
    this.seriesMode.set(v as SeriesMode);
  }

  private load(year: number, paymentMethods: string[]): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.stats
      .getMonthlyTotalsForYear(year, undefined, paymentMethods.length ? paymentMethods : undefined)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => this.data.set(res),
        error: () => this.errorMessage.set('Could not load monthly data.'),
      });
  }
}
