import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, filter, finalize, tap } from 'rxjs';
import { ReminderService } from '../services/reminder.service';
import {
  ReminderCreateRequest,
  ReminderResponse,
  ReminderSnoozeRequest,
} from '../models/reminder.model';

@Injectable({ providedIn: 'root' })
export class ReminderStore {
  private readonly reminderService = inject(ReminderService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly count = signal(0);
  readonly reminders = signal<ReminderResponse[]>([]);

  readonly isLoadingActive = signal(false);
  readonly isRefreshingCount = signal(false);
  readonly activeError = signal<string | null>(null);

  readonly scheduled = signal<ReminderResponse[]>([]);
  readonly isLoadingScheduled = signal(false);
  private scheduledInFlight = false;

  private countInFlight = false;
  private activeInFlight = false;

  constructor() {
    this.refreshCount();

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.refreshCount());

    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        this.refreshCount();
      }
    }, 60_000);

    this.destroyRef.onDestroy(() => clearInterval(intervalId));
  }

  // -------------------------------------------------------------------------
  // Count
  // -------------------------------------------------------------------------

  refreshCount(): void {
    if (this.countInFlight) return;
    this.countInFlight = true;
    this.isRefreshingCount.set(true);

    this.reminderService
      .getActiveCount()
      .pipe(
        finalize(() => {
          this.countInFlight = false;
          this.isRefreshingCount.set(false);
        }),
      )
      .subscribe({
        next: (res) => this.count.set(Number(res.count) || 0),
        error: () => {
          /* silent background refresh */
        },
      });
  }

  loadScheduled(): void {
    if (this.scheduledInFlight) return;
    this.scheduledInFlight = true;
    this.isLoadingScheduled.set(true);

    this.reminderService
      .getScheduled()
      .pipe(
        finalize(() => {
          this.scheduledInFlight = false;
          this.isLoadingScheduled.set(false);
        }),
      )
      .subscribe({
        next: (res) => this.scheduled.set(res.reminders ?? []),
        error: () => {
          /* silent — panel just shows no scheduled section */
        },
      });
  }

  /** Load both sections (called when the panel opens / refreshes). */
  loadPanel(): void {
    this.loadActive();
    this.loadScheduled();
  }

  removeScheduledLocal(id: number): void {
    this.scheduled.update((list) => list.filter((r) => r.id !== id));
  }

  // -------------------------------------------------------------------------
  // Active list
  // -------------------------------------------------------------------------

  loadActive(): void {
    if (this.activeInFlight) return;
    this.activeInFlight = true;
    this.isLoadingActive.set(true);
    this.activeError.set(null);

    this.reminderService
      .getActive()
      .pipe(
        finalize(() => {
          this.activeInFlight = false;
          this.isLoadingActive.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          const list = res.reminders ?? [];
          this.reminders.set(list);
          this.count.set(list.length);
        },
        error: () => {
          this.activeError.set('Could not load reminders.');
        },
      });
  }

  // -------------------------------------------------------------------------
  // Dismiss / snooze (returns the API observable; caller animates collapse,
  // then calls removeActiveLocal)
  // -------------------------------------------------------------------------

  dismissReminder(id: number): Observable<ReminderResponse> {
    return this.reminderService.dismiss(id).pipe(tap(() => this.decrementCountIfActive(id)));
  }

  snoozeReminder(id: number, days: number): Observable<ReminderResponse> {
    const payload: ReminderSnoozeRequest = { days };
    return this.reminderService.snooze(id, payload).pipe(
      tap((updated) => {
        this.decrementCountIfActive(id);

        if (
          updated.type === 'CUSTOM' &&
          updated.status === 'PENDING' &&
          new Date(updated.remindAt).getTime() > Date.now()
        ) {
          this.scheduled.update((list) =>
            [...list.filter((r) => r.id !== updated.id), updated].sort(
              (a, b) => a.remindAt.localeCompare(b.remindAt) || a.id - b.id,
            ),
          );
        }
      }),
    );
  }

  private decrementCountIfActive(id: number): void {
    if (this.reminders().some((r) => r.id === id)) {
      this.count.update((c) => Math.max(0, c - 1));
    }
  }

  decrementCount(): void {
    this.count.update((c) => Math.max(0, c - 1));
  }

  removeActiveLocal(id: number): void {
    this.reminders.update((list) => list.filter((r) => r.id !== id));
  }

  // -------------------------------------------------------------------------
  // Custom reminders
  // -------------------------------------------------------------------------

  createCustom(req: ReminderCreateRequest): Observable<ReminderResponse> {
    return this.reminderService.createCustom(req).pipe(
      tap((created) => {
        const isDue = new Date(created.remindAt).getTime() <= Date.now();
        if (isDue) this.loadActive();
        else this.loadScheduled();
        this.refreshCount();
      }),
    );
  }

  deleteCustom(id: number): Observable<void> {
    return this.reminderService.deleteCustom(id);
  }
}
