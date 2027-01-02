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
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { DateRangePreset, ExpenseSummaryResponseDTO } from '../../../expense/models/expense.model';
import { ExpenseStatsService } from '../../../expense/services/expense-stats.service';
import { OdometerComponent } from '../../../../shared/components/odometer/odometer.component';

type SparklineKind = 'amount' | 'count' | 'avg' | null;

interface Kpi {
  key: 'total' | 'count' | 'avg' | 'largest';
  label: string;
  rawValue: number;
  prefix: string;
  showDecimals: boolean;
  hint: string;
  iconPath: string;
  delta: number | null;
  deltaInvert: boolean;
  sparkline: number[];
  sparklineKind: SparklineKind;
  link?: any[];
}

const PREVIOUS_PRESET: Partial<Record<DateRangePreset, DateRangePreset>> = {
  THIS_MONTH: 'PREVIOUS_MONTH',
  THIS_WEEK: 'PREVIOUS_WEEK',
};

@Component({
  selector: 'app-kpi-row',
  standalone: true,
  imports: [CommonModule, RouterLink, OdometerComponent],
  templateUrl: './kpi-row.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiRowComponent {
  private readonly stats = inject(ExpenseStatsService);

  readonly dateRangePreset = input<DateRangePreset>('THIS_YEAR');
  readonly presetLabel = input<string>('This year');
  readonly paymentMethods = input<string[]>([]);

  protected readonly summary = signal<ExpenseSummaryResponseDTO | null>(null);
  protected readonly previous = signal<ExpenseSummaryResponseDTO | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly kpis = computed<Kpi[]>(() => {
    const s = this.summary();
    if (!s) return [];

    const p = this.previous();

    const delta = (curr: number, prev: number | null | undefined): number | null => {
      if (prev == null || prev === 0) return null;
      const d = ((curr - prev) / prev) * 100;
      if (!Number.isFinite(d) || Math.abs(d) < 0.5) return null;
      return Math.round(d);
    };

    const sparklineFromSummary = (kind: SparklineKind): number[] => {
      const points = s.sparkline ?? [];
      if (!points.length) return [];
      if (kind === 'amount') return points.map((pt) => Number(pt.amount) || 0);
      if (kind === 'count') return points.map((pt) => pt.count || 0);
      if (kind === 'avg')
        return points.map((pt) => (pt.count > 0 ? (Number(pt.amount) || 0) / pt.count : 0));
      return [];
    };

    return [
      {
        key: 'total',
        label: 'Total spent',
        rawValue: Number(s.totalAmount) || 0,
        prefix: '₹',
        showDecimals: false,
        hint: this.presetLabel(),
        iconPath:
          'M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
        delta: delta(Number(s.totalAmount) || 0, p?.totalAmount),
        deltaInvert: true,
        sparkline: sparklineFromSummary('amount'),
        sparklineKind: 'amount',
        link: ['/expenses'],
      },
      {
        key: 'count',
        label: 'Expenses',
        rawValue: Number(s.totalCount) || 0,
        prefix: '',
        showDecimals: false,
        hint: 'entries logged',
        iconPath:
          'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z',
        delta: delta(Number(s.totalCount) || 0, p?.totalCount),
        deltaInvert: true,
        sparkline: sparklineFromSummary('count'),
        sparklineKind: 'count',
        link: ['/expenses'],
      },
      {
        key: 'avg',
        label: 'Average',
        rawValue: Number(s.avgAmount) || 0,
        prefix: '₹',
        showDecimals: true,
        hint: 'per expense',
        iconPath:
          'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z',
        delta: delta(Number(s.avgAmount) || 0, p?.avgAmount),
        deltaInvert: false,
        sparkline: sparklineFromSummary('avg'),
        sparklineKind: 'avg',
      },
      {
        key: 'largest',
        label: 'Largest',
        rawValue: Number(s.largestExpense) || 0,
        prefix: '₹',
        showDecimals: false,
        hint: s.largestExpenseNote ? `${s.largestExpenseNote}` : 'single expense',
        iconPath:
          'M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941',
        delta: null,
        deltaInvert: false,
        sparkline: [],
        sparklineKind: null,
        link: s.largestExpenseId ? ['/expenses', s.largestExpenseId, 'edit'] : undefined,
      },
    ];
  });

  constructor() {
    effect(() => {
      const preset = this.dateRangePreset();
      const pm = this.paymentMethods();
      untracked(() => this.load(preset, pm));
    });
  }

  protected reload(): void {
    this.load(this.dateRangePreset(), this.paymentMethods());
  }

  private load(preset: DateRangePreset, pm: string[]): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.stats
      .getSummary(preset, pm.length ? pm : null)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (data) => this.summary.set(data),
        error: () => this.errorMessage.set('Could not load summary.'),
      });

    const prevPreset = PREVIOUS_PRESET[preset];
    if (!prevPreset) {
      this.previous.set(null);
      return;
    }
    this.stats.getSummary(prevPreset, pm.length ? pm : null).subscribe({
      next: (data) => this.previous.set(data),
      error: () => this.previous.set(null),
    });
  }

  // ---- SVG sparkline helpers ----

  protected sparklinePath(values: number[]): string {
    if (values.length < 2) return '';
    const w = 100,
      h = 26,
      pad = 2;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min || 1;
    const stepX = (w - pad * 2) / (values.length - 1);
    const usableH = h - pad * 2;
    return values
      .map((v, i) => {
        const x = pad + i * stepX;
        const y = pad + (1 - (v - min) / range) * usableH;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
  }

  protected sparklineAreaPath(values: number[]): string {
    const path = this.sparklinePath(values);
    if (!path) return '';
    const w = 100,
      h = 26;
    return `${path} L ${w - 2} ${h - 2} L 2 ${h - 2} Z`;
  }

  protected sparklineId(kpi: Kpi): string {
    return `spark-${kpi.key}`;
  }
}
