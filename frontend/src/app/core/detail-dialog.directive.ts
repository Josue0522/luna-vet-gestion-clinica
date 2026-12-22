import { Directive, ElementRef, effect, inject, input, output } from '@angular/core';

@Directive({
  selector: 'dialog[lvDetailDialog]',
  host: {
    '(cancel)': 'cancel($event)',
    '(click)': 'closeFromBackdrop($event)',
    '(keydown)': 'keepFocusInside($event)'
  }
})
export class DetailDialogDirective {
  readonly lvDetailDialog = input.required<boolean>();
  readonly focusFallback = input<HTMLElement>();
  readonly dismiss = output<void>();
  private readonly dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  private trigger: HTMLElement | null = null;

  constructor() {
    effect(() => {
      const shouldOpen = this.lvDetailDialog();
      if (this.dialog.open === shouldOpen) return;

      if (shouldOpen) {
        const focused = this.dialog.ownerDocument.activeElement;
        this.trigger = focused instanceof HTMLElement ? focused : null;
        this.dialog.showModal();
      } else {
        this.dialog.close();
        const target = this.trigger?.isConnected ? this.trigger : this.focusFallback();
        target?.focus();
        this.trigger = null;
      }
    });
  }

  cancel(event: Event): void {
    event.preventDefault();
    this.dismiss.emit();
  }

  closeFromBackdrop(event: MouseEvent): void {
    if (event.target !== this.dialog) return;
    const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      this.dismiss.emit();
    }
  }

  keepFocusInside(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const buttons = this.dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const active = this.dialog.ownerDocument.activeElement;
    if (!first || !last || (event.shiftKey ? active !== first : active !== last)) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
