import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NAV_ITEMS, NavItem } from '../../../core/navigation/nav-items';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  readonly collapsed = input<boolean>(false);
  readonly toggleCollapsed = output<void>();

  protected readonly mainItems = computed<NavItem[]>(() =>
    NAV_ITEMS.filter((i) => i.section === 'main'),
  );

  protected readonly propertyItems = computed<NavItem[]>(() =>
    NAV_ITEMS.filter((i) => i.section === 'property'),
  );

  // Track which parent routes are expanded
  protected readonly expandedMenus = signal<Set<string>>(new Set(['/expenses'])); // Open Expenses by default

  protected toggleExpanded(route: string): void {
    // Don't toggle submenus if the sidebar is collapsed
    if (this.collapsed()) return;

    this.expandedMenus.update((current) => {
      const next = new Set(current);
      if (next.has(route)) {
        next.delete(route);
      } else {
        next.add(route);
      }
      return next;
    });
  }

  protected isExpanded(route: string): boolean {
    return this.expandedMenus().has(route);
  }
}
