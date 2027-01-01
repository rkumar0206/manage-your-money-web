import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  type?: ToastType;
  /** ms; 0 = sticky. Defaults: success/info 3200, warning 4200, error 5200. */
  duration?: number;
  action?: ToastAction;
}

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
  action?: ToastAction;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(message: string, opts: ToastOptions = {}): number {
    const type = opts.type ?? 'info';
    const duration = opts.duration ?? this.defaultDuration(type);
    const id = this.nextId++;
    this._toasts.update((list) => [...list, { id, message, type, duration, action: opts.action }]);
    return id;
  }

  success(message: string, opts: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(message, { ...opts, type: 'success' });
  }
  error(message: string, opts: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(message, { ...opts, type: 'error' });
  }
  info(message: string, opts: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(message, { ...opts, type: 'info' });
  }
  warning(message: string, opts: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(message, { ...opts, type: 'warning' });
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }

  clear(): void {
    this._toasts.set([]);
  }

  private defaultDuration(type: ToastType): number {
    switch (type) {
      case 'error':
        return 5200;
      case 'warning':
        return 4200;
      default:
        return 3200;
    }
  }
}
