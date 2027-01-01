import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-search-expand',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [class]="
        'inline-flex items-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ' +
        (expanded() ? expandedWidthClass() : 'w-10')
      "
    >
      @if (!expanded()) {
        <button
          type="button"
          (click)="expand()"
          aria-label="Open search"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-500 shadow-sm transition-all duration-200 hover:border-slate-300 hover:text-slate-900 active:scale-95"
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
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
            />
          </svg>
        </button>
      } @else {
        <div
          class="flex h-10 w-full items-center gap-2 rounded-xl border border-indigo-200 bg-white/90 px-3 shadow-sm ring-4 ring-indigo-500/10"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="1.8"
            stroke="currentColor"
            class="h-4 w-4 shrink-0 text-indigo-500"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
            />
          </svg>

          <input
            #inputEl
            type="text"
            [value]="text()"
            [placeholder]="placeholder()"
            autocomplete="off"
            (input)="onInput($event)"
            (keydown)="onKeydown($event)"
            (blur)="onBlur()"
            class="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none"
          />

          @if (text()) {
            <button
              type="button"
              (click)="clear()"
              aria-label="Clear search"
              class="rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 active:scale-90"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="2"
                stroke="currentColor"
                class="h-3.5 w-3.5"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class SearchExpandComponent {
  readonly placeholder = input('Search…');
  /** External value (initial / cleared by parent). */
  readonly value = input('');
  readonly debounceMs = input(300);
  readonly startExpanded = input(false);
  readonly expandedWidthClass = input('w-56 sm:w-64');

  /** Emits every keystroke (raw text). */
  readonly valueChange = output<string>();
  /** Emits debounced trimmed text (or immediately on Enter / clear). */
  readonly search = output<string>();
  readonly expandedChange = output<boolean>();

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  protected readonly expanded = signal(false);
  protected readonly text = signal('');

  private debounceId: ReturnType<typeof setTimeout> | null = null;
  private blurId: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (this.startExpanded()) {
      this.expanded.set(true);
      afterNextRender(() => this.focusInput());
    }

    effect(() => {
      const external = this.value();
      if (external !== this.text()) {
        this.text.set(external);
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.debounceId) clearTimeout(this.debounceId);
      if (this.blurId) clearTimeout(this.blurId);
    });
  }

  protected expand(): void {
    if (this.expanded()) return;
    this.expanded.set(true);
    this.expandedChange.emit(true);
    setTimeout(() => this.focusInput(), 40);
  }

  protected collapse(): void {
    if (!this.expanded()) return;
    this.expanded.set(false);
    this.expandedChange.emit(false);
  }

  protected onInput(e: Event): void {
    const t = (e.target as HTMLInputElement).value;
    this.text.set(t);
    this.valueChange.emit(t);

    if (this.debounceId) clearTimeout(this.debounceId);
    this.debounceId = setTimeout(() => {
      this.search.emit(t.trim());
    }, this.debounceMs());
  }

  protected onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.debounceId) clearTimeout(this.debounceId);
      this.search.emit(this.text().trim());
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.clear();
      this.collapse();
    }
  }

  protected onBlur(): void {
    if (this.blurId) clearTimeout(this.blurId);
    this.blurId = setTimeout(() => {
      const active = document.activeElement;
      if (active && this.host.nativeElement.contains(active)) return;
      if (!this.text().trim()) this.collapse();
    }, 120);
  }

  protected clear(): void {
    this.text.set('');
    this.valueChange.emit('');
    if (this.debounceId) clearTimeout(this.debounceId);
    this.search.emit('');
    this.focusInput();
  }

  private focusInput(): void {
    const el = this.inputEl()?.nativeElement;
    if (el) el.focus();
  }
}
