import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-checkmark-draw',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 52 52"
      fill="none"
      aria-hidden="true"
      class="block"
    >
      <circle cx="26" cy="26" r="24" stroke="currentColor" stroke-width="3" opacity="0.18" />
      <circle
        class="check-circle-draw"
        cx="26"
        cy="26"
        r="24"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
      />
      <path
        class="check-path"
        d="M14.5 27.5 22.5 35.5 38 19"
        stroke="currentColor"
        stroke-width="3.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
      }
      .check-circle-draw {
        stroke-dasharray: 151;
        stroke-dashoffset: 151;
        animation: check-circle 480ms cubic-bezier(0.65, 0, 0.35, 1) forwards;
      }
      .check-path {
        stroke-dasharray: 36;
        stroke-dashoffset: 36;
        animation: check-draw 320ms cubic-bezier(0.65, 0, 0.35, 1) 420ms forwards;
      }
      @keyframes check-circle {
        to {
          stroke-dashoffset: 0;
        }
      }
      @keyframes check-draw {
        to {
          stroke-dashoffset: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .check-circle-draw,
        .check-path {
          animation: none;
          stroke-dashoffset: 0;
        }
      }
    `,
  ],
})
export class CheckmarkDrawComponent {
  readonly size = input(56);
}
