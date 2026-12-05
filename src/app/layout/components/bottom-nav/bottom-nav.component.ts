import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs/operators';
import { NAV_ITEMS, NavItem } from '../../../core/navigation/nav-items';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './bottom-nav.component.html',
  styleUrl: './bottom-nav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomNavComponent {
  private readonly router = inject(Router);

  protected readonly items = computed<NavItem[]>(() => NAV_ITEMS.filter((i) => i.showInBottomNav));

  // Reactively track the current URL (stripping query params)
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split('?')[0]),
      startWith(this.router.url.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );

  /**
   * Determines if a tab should be active.
   * Matches if the current URL starts with the item's route,
   * OR if it matches any of the item's children routes (e.g. /categories matches /expenses).
   */
  protected isActive(item: NavItem): boolean {
    const url = this.currentUrl();
    if (url.startsWith(item.route)) return true;
    return item.children?.some((c) => url.startsWith(c.route)) ?? false;
  }
}
