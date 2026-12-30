import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';

export interface PageTab {
  label: string;
  route: string;
  comingSoon?: boolean;
  /** When true, the tab only highlights on an exact route match (query params ignored). */
  exact?: boolean;
}

@Component({
  selector: 'app-page-tabs',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <div class="mb-6 flex justify-center sm:justify-start">
      <div
        class="inline-flex max-w-full overflow-x-auto rounded-xl border border-slate-200/60 bg-slate-100/80 p-1 shadow-inner backdrop-blur-sm"
      >
        @for (tab of tabs(); track tab.label) {
          <!-- Render as Button if Coming Soon -->
          @if (tab.comingSoon) {
            <button
              (click)="comingSoon.emit(tab.label)"
              class="whitespace-nowrap rounded-lg px-6 py-2 text-sm font-semibold text-slate-400 transition-all duration-200 hover:bg-white/60"
            >
              {{ tab.label }}
            </button>
          }
          @else {
            <a
              [routerLink]="tab.route"
              routerLinkActive="bg-white shadow-sm"
              [routerLinkActiveOptions]="tab.exact ? exactMatchOptions : subsetMatchOptions"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              [class.text-indigo-600]="rla.isActive"
              [class.text-slate-500]="!rla.isActive"
              class="whitespace-nowrap rounded-lg px-6 py-2 text-sm font-semibold transition-all duration-200 hover:text-slate-800"
            >
              {{ tab.label }}
            </a>
          }
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageTabsComponent {
  readonly tabs = input.required<PageTab[]>();
  readonly comingSoon = output<string>();

  protected readonly exactMatchOptions: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  };

  protected readonly subsetMatchOptions: IsActiveMatchOptions = {
    paths: 'subset',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  };
}
