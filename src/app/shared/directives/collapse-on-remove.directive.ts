import { Directive, ElementRef, OnDestroy, effect, inject, input, output } from '@angular/core';

@Directive({
  selector: '[appCollapseOnRemove]',
  standalone: true,
})
export class CollapseOnRemoveDirective implements OnDestroy {
  readonly appCollapseOnRemove = input<boolean>(false);
  readonly collapseDone = output<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  private started = false;
  private doneEmitted = false;
  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private listenerCleanup: (() => void) | null = null;

  constructor() {
    effect(() => {
      if (this.appCollapseOnRemove()) {
        this.start();
      } else {
        this.reset();
      }
    });
  }

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.doneEmitted = false;

    const el = this.el.nativeElement;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      this.finish();
      return;
    }

    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);

    el.style.overflow = 'hidden';
    el.style.height = `${rect.height}px`;
    el.style.opacity = cs.opacity || '1';
    el.style.marginTop = cs.marginTop;
    el.style.marginBottom = cs.marginBottom;
    el.style.transform = 'translateY(0) scale(1)';
    el.style.transition =
      'height 260ms cubic-bezier(0.16,1,0.3,1), opacity 180ms ease, margin 260ms cubic-bezier(0.16,1,0.3,1), transform 260ms cubic-bezier(0.16,1,0.3,1)';

    void el.offsetHeight; // force reflow

    requestAnimationFrame(() => {
      el.style.height = '0px';
      el.style.opacity = '0';
      el.style.marginTop = '0px';
      el.style.marginBottom = '0px';
      el.style.transform = 'translateY(-4px) scale(0.98)';
    });

    const onEnd = (ev: TransitionEvent) => {
      if (ev.target === el && ev.propertyName === 'height') this.finish();
    };
    el.addEventListener('transitionend', onEnd);
    this.listenerCleanup = () => el.removeEventListener('transitionend', onEnd);

    this.timeoutId = setTimeout(() => this.finish(), 340);
  }

  private finish(): void {
    if (this.doneEmitted) return;
    this.doneEmitted = true;
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.listenerCleanup?.();
    this.listenerCleanup = null;
    this.collapseDone.emit();
  }

  private reset(): void {
    this.started = false;
    this.doneEmitted = false;
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.listenerCleanup?.();
    this.listenerCleanup = null;

    const el = this.el.nativeElement;
    el.style.height = '';
    el.style.opacity = '';
    el.style.marginTop = '';
    el.style.marginBottom = '';
    el.style.overflow = '';
    el.style.transform = '';
    el.style.transition = '';
  }

  ngOnDestroy(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.listenerCleanup?.();
  }
}
