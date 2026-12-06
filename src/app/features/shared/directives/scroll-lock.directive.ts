import { Directive, inject, OnDestroy, OnInit } from '@angular/core';
import { DOCUMENT } from '@angular/common';

@Directive({
  selector: '[appScrollLock]',
  standalone: true,
})
export class ScrollLockDirective implements OnInit, OnDestroy {
  private readonly document = inject(DOCUMENT);
  private scrollbarWidth = 0;

  ngOnInit(): void {
    // Calculate scrollbar width to prevent page layout shift when it disappears
    this.scrollbarWidth = window.innerWidth - this.document.documentElement.clientWidth;

    // Lock the body
    this.document.body.style.overflow = 'hidden';
    if (this.scrollbarWidth > 0) {
      this.document.body.style.paddingRight = `${this.scrollbarWidth}px`;
    }
  }

  ngOnDestroy(): void {
    // Unlock the body when modal closes
    this.document.body.style.overflow = '';
    this.document.body.style.paddingRight = '';
  }
}
