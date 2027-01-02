import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';

import { InrCurrencyPipe } from '../../../features/shared/pipes/inr-currency.pipe';
import { ToastService } from '../../../core/services/toast.service';
import { ReminderStore } from '../../../features/recurring-bills/stores/reminder.store';
import { ReminderResponse } from '../../../features/recurring-bills/models/reminder.model';
import {
  SwipeAction,
  SwipeActionRowComponent,
} from '../../../shared/components/swipe-action-row/swipe-action-row.component';
import { CollapseOnRemoveDirective } from '../../../shared/directives/collapse-on-remove.directive';
import { extractHttpErrorMessage } from '../../../features/shared/utils/http-error.util';

const ICONS = {
  bell: 'M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0',
  tag: 'M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z M6 6h.008v.008H6V6Z',
  refresh:
    'M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99',
  close: 'M6 18 18 6M6 6l12 12',
  clock: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  check: 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  trash:
    'm14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0',
  plus: 'M12 4.5v15m7.5-7.5h-15',
} as const;

@Component({
  selector: 'app-reminder-panel',
  standalone: true,
  imports: [DatePipe, InrCurrencyPipe, SwipeActionRowComponent, CollapseOnRemoveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex w-full min-w-0 max-h-[min(72dvh,580px)] flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/95 shadow-2xl shadow-slate-900/15 backdrop-blur-xl"
    >
      <!-- Header -->
      <header
        class="flex w-full min-w-0 shrink-0 items-center justify-between gap-2 border-b border-slate-200/70 px-4 py-3"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/25"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="1.8"
              stroke="currentColor"
              class="h-4 w-4"
            >
              <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="icons.bell" />
            </svg>
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-bold text-slate-900">Reminders</p>
            <p class="truncate text-[11px] text-slate-500">{{ store.count() }} due now</p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            (click)="reload()"
            [disabled]="store.isLoadingActive()"
            aria-label="Refresh reminders"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:scale-95 disabled:opacity-50"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="1.8"
              stroke="currentColor"
              class="h-4 w-4"
              [class.animate-spin]="store.isLoadingActive()"
            >
              <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="icons.refresh" />
            </svg>
          </button>

          <button
            type="button"
            (click)="close()"
            aria-label="Close reminders"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:scale-95"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke-width="2"
              stroke="currentColor"
              class="h-4 w-4"
            >
              <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="icons.close" />
            </svg>
          </button>
        </div>
      </header>

      <!-- Body -->
      <div class="min-h-0 w-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-2.5">
        @if (
          store.isLoadingActive() &&
          store.reminders().length === 0 &&
          scheduledCustom().length === 0
        ) {
          <div class="space-y-2 p-1">
            @for (i of [1, 2, 3]; track i) {
              <div class="h-16 w-full animate-pulse rounded-xl bg-slate-200/70"></div>
            }
          </div>
        } @else if (store.activeError() && store.reminders().length === 0) {
          <div
            class="flex flex-col items-center gap-2 rounded-xl border border-red-200 bg-red-50/70 p-5 text-center"
          >
            <p class="text-xs font-medium text-red-700">{{ store.activeError() }}</p>
            <button
              type="button"
              (click)="reload()"
              class="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-700 shadow-sm hover:shadow-md"
            >
              Retry
            </button>
          </div>
        } @else if (store.reminders().length === 0 && scheduledCustom().length === 0) {
          <div class="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
            <div
              class="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="1.8"
                stroke="currentColor"
                class="h-6 w-6"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
            </div>
            <p class="text-sm font-semibold text-slate-800">You're all caught up</p>
            <p class="text-xs text-slate-500">No reminders are due right now.</p>
          </div>
        } @else {
          <!-- Due now -->
          @if (store.reminders().length > 0) {
            <p
              class="px-1.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400"
            >
              Due now
            </p>

            <ul class="w-full min-w-0 space-y-2">
              @for (r of store.reminders(); track r.id) {
                <li
                  class="w-full min-w-0"
                  [appCollapseOnRemove]="removingId() === r.id"
                  (collapseDone)="onCollapseDone(r, true)"
                >
                  <app-swipe-action-row
                    [actions]="swipeActionsFor(r)"
                    [actionWidthPx]="64"
                    (actionSelected)="onSwipe($event, r)"
                  >
                    <article
                      class="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white/90 shadow-sm"
                    >
                      <div
                        class="flex w-full min-w-0 items-start gap-2 p-3"
                        [class.cursor-pointer]="r.occurrence != null"
                        (click)="onRowClick(r)"
                      >
                        <!-- Icon -->
                        <div
                          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm"
                          [class.bg-indigo-100]="r.occurrence != null"
                          [class.text-indigo-600]="r.occurrence != null"
                          [class.bg-fuchsia-100]="r.occurrence == null"
                          [class.text-fuchsia-600]="r.occurrence == null"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke-width="1.8"
                            stroke="currentColor"
                            class="h-4 w-4"
                          >
                            <path
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              [attr.d]="r.occurrence != null ? icons.bell : icons.tag"
                            />
                          </svg>
                        </div>

                        <!-- Text -->
                        <div class="min-w-0 flex-1">
                          <p
                            class="min-w-0 truncate text-sm font-semibold text-slate-900"
                            [title]="r.title"
                          >
                            {{ r.title }}
                          </p>

                          @if (r.message) {
                            <p class="mt-0.5 line-clamp-2 break-words text-[11px] text-slate-500">
                              {{ r.message }}
                            </p>
                          }

                          <div
                            class="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500"
                          >
                            @if (r.occurrence; as occ) {
                              @if (occ.status === 'OVERDUE') {
                                <span
                                  class="rounded-full border border-red-200 bg-red-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-700"
                                >
                                  Overdue
                                </span>
                              }
                              <span>{{ formatDate(occ.dueDate) }}</span>
                              <span>·</span>
                              <span
                                class="font-medium"
                                [class.text-red-600]="
                                  relativeDue(occ.dueDate) === 'today' ||
                                  relativeDue(occ.dueDate) === 'overdue'
                                "
                              >
                                {{ relativeLabel(occ.dueDate) }}
                              </span>
                              @if (occ.expectedAmount != null) {
                                <span>·</span>
                                <span class="font-semibold text-slate-700">
                                  {{ occ.expectedAmount | inr }}
                                </span>
                              } @else {
                                <span>·</span>
                                <span class="font-medium">Variable</span>
                              }
                            } @else {
                              <span>Due {{ r.remindAt | date: 'dd MMM, hh:mm a' }}</span>
                            }
                          </div>
                        </div>

                        <!-- Quick actions -->
                        <div
                          class="flex shrink-0 items-center gap-0.5"
                          (click)="$event.stopPropagation()"
                        >
                          <button
                            type="button"
                            (click)="toggleSnooze(r.id)"
                            [attr.aria-expanded]="snoozeOpenId() === r.id"
                            aria-label="Snooze reminder"
                            class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600 active:scale-90"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke-width="1.8"
                              stroke="currentColor"
                              class="h-4 w-4"
                            >
                              <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                [attr.d]="icons.clock"
                              />
                            </svg>
                          </button>

                          @if (r.type === 'CUSTOM') {
                            <button
                              type="button"
                              (click)="deleteCustomActive(r)"
                              aria-label="Delete reminder"
                              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 active:scale-90"
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke-width="1.8"
                                stroke="currentColor"
                                class="h-4 w-4"
                              >
                                <path
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  [attr.d]="icons.trash"
                                />
                              </svg>
                            </button>
                          } @else {
                            <button
                              type="button"
                              (click)="dismiss(r)"
                              aria-label="Dismiss reminder"
                              class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600 active:scale-90"
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke-width="1.8"
                                stroke="currentColor"
                                class="h-4 w-4"
                              >
                                <path
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  [attr.d]="icons.check"
                                />
                              </svg>
                            </button>
                          }
                        </div>
                      </div>

                      <!-- Inline snooze chooser -->
                      @if (snoozeOpenId() === r.id) {
                        <div
                          class="flex w-full min-w-0 items-center gap-1.5 border-t border-slate-200/70 bg-slate-50/70 px-3 py-2 animate-fade-in"
                          (click)="$event.stopPropagation()"
                        >
                          <span
                            class="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                          >
                            Snooze
                          </span>
                          @for (d of snoozeOptions; track d) {
                            <button
                              type="button"
                              (click)="snooze(r, d)"
                              class="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-700 shadow-sm transition-all hover:bg-amber-50 active:scale-95"
                            >
                              {{ d }}d
                            </button>
                          }
                        </div>
                      }
                    </article>
                  </app-swipe-action-row>
                </li>
              }
            </ul>
          }

          <!-- Scheduled custom reminders (session) -->
          @if (scheduledCustom().length > 0) {
            <p
              class="mt-3 px-1.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400"
            >
              Scheduled custom reminders
            </p>

            <ul class="w-full min-w-0 space-y-2">
              @for (c of scheduledCustom(); track c.id) {
                <li
                  class="w-full min-w-0"
                  [appCollapseOnRemove]="removingId() === c.id"
                  (collapseDone)="onCollapseDone(c, false)"
                >
                  <article
                    class="flex w-full min-w-0 items-start gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/60 p-3"
                  >
                    <div
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-100 text-fuchsia-600 shadow-sm"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke-width="1.8"
                        stroke="currentColor"
                        class="h-4 w-4"
                      >
                        <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="icons.tag" />
                      </svg>
                    </div>

                    <div class="min-w-0 flex-1">
                      <p
                        class="min-w-0 truncate text-sm font-semibold text-slate-800"
                        [title]="c.title"
                      >
                        {{ c.title }}
                      </p>
                      @if (c.message) {
                        <p class="mt-0.5 line-clamp-2 break-words text-[11px] text-slate-500">
                          {{ c.message }}
                        </p>
                      }
                      <p class="mt-1 text-[11px] text-slate-500">
                        Scheduled · {{ c.remindAt | date: 'dd MMM yyyy, hh:mm a' }}
                      </p>
                    </div>

                    <button
                      type="button"
                      (click)="deleteScheduled(c)"
                      aria-label="Delete reminder"
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 active:scale-90"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke-width="1.8"
                        stroke="currentColor"
                        class="h-4 w-4"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          [attr.d]="icons.trash"
                        />
                      </svg>
                    </button>
                  </article>
                </li>
              }
            </ul>
          }
        }
      </div>

      <!-- Footer -->
      <footer class="w-full min-w-0 shrink-0 border-t border-slate-200/70 p-2.5">
        <button
          type="button"
          (click)="onCreate()"
          class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-100 hover:shadow-md active:translate-y-0 active:scale-[0.99]"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="2"
            stroke="currentColor"
            class="h-3.5 w-3.5"
          >
            <path stroke-linecap="round" stroke-linejoin="round" [attr.d]="icons.plus" />
          </svg>
          New reminder
        </button>
      </footer>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        animation: reminder-panel-in 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      @keyframes reminder-panel-in {
        from {
          opacity: 0;
          transform: scale(0.92);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }
      @keyframes reminder-fade-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .animate-fade-in {
        animation: reminder-fade-in 180ms ease-out both;
      }
      @media (prefers-reduced-motion: reduce) {
        :host,
        .animate-fade-in {
          animation: none;
        }
      }
    `,
  ],
})
export class ReminderPanelComponent {
  readonly originX = input(0);
  readonly originY = input(0);

  readonly closed = output<void>();
  readonly createReminder = output<void>();

  protected readonly store = inject(ReminderStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly icons = ICONS;
  protected readonly snoozeOptions = [1, 3, 7] as const;

  protected readonly snoozeOpenId = signal<number | null>(null);
  protected readonly removingId = signal<number | null>(null);

  protected readonly scheduledCustom = computed(() => {
    const activeIds = new Set(this.store.reminders().map((r) => r.id));
    const now = Date.now();
    return this.store
      .scheduled()
      .filter(
        (c) =>
          c.type === 'CUSTOM' &&
          c.status === 'PENDING' &&
          !activeIds.has(c.id) &&
          new Date(c.remindAt).getTime() > now,
      );
  });

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const rect = el.getBoundingClientRect();
      const ox = Math.min(Math.max(this.originX() - rect.left, 0), rect.width);
      const oy = Math.min(Math.max(this.originY() - rect.top, 0), rect.height);
      el.style.transformOrigin = `${ox}px ${oy}px`;
    });
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }

  protected close(): void {
    this.closed.emit();
  }

  protected reload(): void {
    this.store.loadPanel(); // loadActive() + loadScheduled()
  }

  protected onCreate(): void {
    this.createReminder.emit();
  }

  // ---- Row actions ----

  protected swipeActionsFor(r: ReminderResponse): SwipeAction[] {
    const snooze: SwipeAction = {
      id: 'snooze',
      label: '1d',
      iconPath: ICONS.clock,
      className: 'bg-amber-500 text-white',
    };
    if (r.type === 'CUSTOM') {
      return [
        snooze,
        {
          id: 'delete',
          label: 'Delete',
          iconPath: ICONS.trash,
          className: 'bg-red-500 text-white',
        },
      ];
    }
    return [
      snooze,
      {
        id: 'dismiss',
        label: 'Dismiss',
        iconPath: ICONS.check,
        className: 'bg-slate-600 text-white',
      },
    ];
  }

  protected onSwipe(actionId: string, r: ReminderResponse): void {
    if (actionId === 'snooze') this.snooze(r, 1);
    else if (actionId === 'dismiss') this.dismiss(r);
    else if (actionId === 'delete') this.deleteCustomActive(r);
  }

  protected onRowClick(r: ReminderResponse): void {
    const occ = r.occurrence;
    if (!occ) return;
    this.closed.emit();
    void this.router.navigate(['/bills', occ.billId]);
  }

  protected toggleSnooze(id: number): void {
    this.snoozeOpenId.update((cur) => (cur === id ? null : id));
  }

  protected dismiss(r: ReminderResponse): void {
    if (this.removingId() === r.id) return;
    this.store.dismissReminder(r.id).subscribe({
      next: () => {
        this.toast.success('Reminder dismissed');
        this.snoozeOpenId.set(null);
        this.removingId.set(r.id);
      },
      error: (err) => {
        const msg = err?.error?.message || err?.error?.error || 'Could not dismiss reminder.';
        this.toast.error(msg);
      },
    });
  }

  protected snooze(r: ReminderResponse, days: number): void {
    if (this.removingId() === r.id) return;
    this.store.snoozeReminder(r.id, days).subscribe({
      next: () => {
        this.toast.success(`Snoozed for ${days} day${days === 1 ? '' : 's'}`);
        this.snoozeOpenId.set(null);
        this.removingId.set(r.id); // collapses the row out of "Due now"
      },
      error: (err) => {
        this.toast.error(extractHttpErrorMessage(err, 'Could not snooze reminder.'));
      },
    });
  }

  protected deleteCustomActive(r: ReminderResponse): void {
    if (this.removingId() === r.id) return;
    this.store.deleteCustom(r.id).subscribe({
      next: () => {
        this.store.decrementCount();
        this.toast.success('Reminder deleted');
        this.snoozeOpenId.set(null);
        this.removingId.set(r.id);
      },
      error: (err) => {
        const msg = err?.error?.message || err?.error?.error || 'Could not delete reminder.';
        this.toast.error(msg);
      },
    });
  }

  protected deleteScheduled(c: ReminderResponse): void {
    if (this.removingId() === c.id) return;
    this.store.deleteCustom(c.id).subscribe({
      next: () => {
        this.toast.success('Reminder deleted');
        this.removingId.set(c.id);
      },
      error: (err) => {
        const msg = err?.error?.message || err?.error?.error || 'Could not delete reminder.';
        this.toast.error(msg);
      },
    });
  }

  protected onCollapseDone(r: ReminderResponse, wasActive: boolean): void {
    if (wasActive) {
      this.store.removeActiveLocal(r.id);
    } else {
      this.store.removeScheduledLocal(r.id);
    }
    if (this.removingId() === r.id) this.removingId.set(null);
  }

  // ---- Formatting ----

  protected formatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
    }).format(d);
  }

  protected relativeDue(iso: string): 'overdue' | 'today' | 'upcoming' {
    const target = new Date(`${iso}T00:00:00`);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
    if (diff < 0) return 'overdue';
    if (diff === 0) return 'today';
    return 'upcoming';
  }

  protected relativeLabel(iso: string): string {
    const target = new Date(`${iso}T00:00:00`);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
    if (diff < 0) return `Overdue by ${Math.abs(diff)}d`;
    if (diff === 0) return 'Due today';
    return `Due in ${diff}d`;
  }
}
