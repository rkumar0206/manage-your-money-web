import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import {
  CategoryBreakdownResponseDTO,
  DateRangePreset,
  ExpenseSummaryResponseDTO,
} from '../../../expense/models/expense.model';
import { ExpenseStatsService } from '../../../expense/services/expense-stats.service';

type Tone = 'positive' | 'negative' | 'neutral';

interface Insight {
  id: string;
  iconPath: string;
  text: string;
  tone: Tone;
  link?: any[];
}

const PREVIOUS_PRESET: Partial<Record<DateRangePreset, DateRangePreset>> = {
  THIS_MONTH: 'PREVIOUS_MONTH',
  THIS_WEEK: 'PREVIOUS_WEEK',
};

const PREVIOUS_LABEL: Partial<Record<DateRangePreset, string>> = {
  THIS_MONTH: 'last month',
  THIS_WEEK: 'last week',
};

const ICONS = {
  trendUp:
    'M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941',
  trendDown:
    'M2.25 6 9 12.75l4.306-4.306a11.95 11.95 0 0 1 5.814 5.518l2.74 1.22m0 0-5.94 2.281m5.94-2.28 2.28-5.941',
  pie: 'M10.5 6a7.5 7.5 0 1 0 7.5 7.5h-7.5V6Z M13.5 10.5H21A7.5 7.5 0 0 0 13.5 3v7.5Z',
} as const;

@Component({
  selector: 'app-insight-hero',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (insights().length > 0) {
      <div class="mb-4">
        <div
          class="flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-sm backdrop-blur-xl transition-all duration-300"
          [class.border-emerald-200/70]="activeInsight()?.tone === 'positive'"
          [class.bg-emerald-50/70]="activeInsight()?.tone === 'positive'"
          [class.border-red-200/70]="activeInsight()?.tone === 'negative'"
          [class.bg-red-50/70]="activeInsight()?.tone === 'negative'"
          [class.border-indigo-200/70]="activeInsight()?.tone === 'neutral'"
          [class.bg-indigo-50/70]="activeInsight()?.tone === 'neutral'"
        >
          @if (activeInsight(); as insight) {
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
              [class.bg-gradient-to-br]="true"
              [class.from-emerald-500]="insight.tone === 'positive'"
              [class.to-teal-500]="insight.tone === 'positive'"
              [class.from-red-500]="insight.tone === 'negative'"
              [class.to-rose-500]="insight.tone === 'negative'"
              [class.from-indigo-500]="insight.tone === 'neutral'"
              [class.to-fuchsia-500]="insight.tone === 'neutral'"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="1.8"
                stroke="currentColor"
                class="h-4 w-4"
              >
                <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="insight.iconPath" />
              </svg>
            </span>

            <p class="min-w-0 flex-1 text-sm font-medium text-slate-800">
              {{ insight.text }}
            </p>

            @if (insight.link) {
              <a
                [routerLink]="insight.link"
                class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-indigo-600 hover:bg-white/70"
              >
                View →
              </a>
            }
          }
        </div>

        @if (insights().length > 1) {
          <div class="mt-2 flex justify-center gap-1.5">
            @for (item of insights(); track item.id; let i = $index) {
              <button
                type="button"
                (click)="setActive(i)"
                [attr.aria-label]="'Show insight ' + (i + 1)"
                class="h-1.5 rounded-full transition-all duration-300"
                [class.w-4]="i === activeIndex()"
                [class.bg-indigo-500]="i === activeIndex()"
                [class.w-1.5]="i !== activeIndex()"
                [class.bg-slate-300]="i !== activeIndex()"
              ></button>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
    `,
  ],
})
export class InsightHeroComponent {
  private readonly stats = inject(ExpenseStatsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly dateRangePreset = input<DateRangePreset>('THIS_MONTH');
  readonly paymentMethods = input<string[]>([]);

  protected readonly insights = signal<Insight[]>([]);
  protected readonly activeIndex = signal(0);
  protected readonly activeInsight = computed<Insight | null>(() => {
    const list = this.insights();
    if (!list.length) return null;
    return list[this.activeIndex() % list.length] ?? list[0];
  });

  private rotateTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const preset = this.dateRangePreset();
      const pm = this.paymentMethods();
      untracked(() => this.load(preset, pm));
    });
    this.destroyRef.onDestroy(() => this.stopRotation());
  }

  protected setActive(i: number): void {
    this.activeIndex.set(i);
    this.restartRotation();
  }

  private load(preset: DateRangePreset, pm: string[]): void {
    const pmArg = pm.length ? pm : null;
    const prevPreset = PREVIOUS_PRESET[preset];

    const current$ = this.stats.getSummary(preset, pmArg).pipe(catchError(() => of(null)));
    const previous$ = prevPreset
      ? this.stats.getSummary(prevPreset, pmArg).pipe(catchError(() => of(null)))
      : of(null);
    const breakdown$ = this.stats
      .getCategoryBreakdown(preset, 3, pmArg)
      .pipe(catchError(() => of(null)));

    forkJoin({ current: current$, previous: previous$, breakdown: breakdown$ })
      .pipe(
        finalize(() => {
          /* no-op */
        }),
      )
      .subscribe(({ current, previous, breakdown }) => {
        this.buildInsights(preset, current, previous, breakdown);
      });
  }

  private buildInsights(
    preset: DateRangePreset,
    current: ExpenseSummaryResponseDTO | null,
    previous: ExpenseSummaryResponseDTO | null,
    breakdown: CategoryBreakdownResponseDTO | null,
  ): void {
    const list: Insight[] = [];

    // 1) Delta vs previous period
    if (current && previous && previous.totalAmount > 0) {
      const pct =
        ((Number(current.totalAmount) - Number(previous.totalAmount)) /
          Number(previous.totalAmount)) *
        100;
      const absPct = Math.abs(pct);
      if (absPct >= 5) {
        const up = pct > 0;
        const label = PREVIOUS_LABEL[preset] ?? 'previous period';
        list.push({
          id: 'delta',
          iconPath: up ? ICONS.trendUp : ICONS.trendDown,
          text: `Spending is ${up ? 'up' : 'down'} ${Math.round(absPct)}% vs ${label}.`,
          tone: up ? 'negative' : 'positive',
          link: ['/expenses'],
        });
      }
    }

    // 2) Top category
    if (breakdown && breakdown.categories?.length) {
      const top = breakdown.categories[0];
      if (top.categoryId != null && top.amount > 0) {
        const share = top.percentage != null ? Math.round(top.percentage) : null;
        list.push({
          id: 'top-cat',
          iconPath: ICONS.pie,
          text:
            share != null
              ? `${top.categoryName} leads spending at ${share}% of the period.`
              : `${top.categoryName} is your top category this period.`,
          tone: 'neutral',
          link: ['/expenses'],
        });
      }
    }

    this.insights.set(list);
    this.activeIndex.set(0);

    if (list.length > 1) this.restartRotation();
    else this.stopRotation();
  }

  private restartRotation(): void {
    this.stopRotation();
    if (this.insights().length <= 1) return;
    this.rotateTimer = setInterval(() => {
      const n = this.insights().length;
      if (n > 1) this.activeIndex.update((i) => (i + 1) % n);
    }, 5000);
  }

  private stopRotation(): void {
    if (this.rotateTimer) {
      clearInterval(this.rotateTimer);
      this.rotateTimer = null;
    }
  }
}
