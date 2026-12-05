import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiStarInputComponent, UiStarsComponent } from './ui-stars.component';

@Component({
  standalone: true,
  imports: [UiStarsComponent, UiStarInputComponent],
  template: `
    <ui-stars id="a" [value]="avg" [count]="count" />
    <ui-star-input id="input" [value]="rating" (valueChange)="rating = $event" />
  `,
})
class HostComponent {
  avg: number | null = 4.3;
  count: number | null = 12;
  rating = 0;
}

describe('stars (SPEC 15)', () => {
  function create() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('reads the average and the number of reviews as text for screen readers', () => {
    const { el } = create();
    expect(el.querySelector('#a [role="img"]')!.getAttribute('aria-label')).toBe('4.3 de 5 estrellas, 12 reseñas');
  });

  it('uses the singular for one review and says so when there are none', () => {
    const { fixture, el } = create();
    fixture.componentInstance.avg = 5;
    fixture.componentInstance.count = 1;
    fixture.detectChanges();
    expect(el.querySelector('#a [role="img"]')!.getAttribute('aria-label')).toBe('5 de 5 estrellas, 1 reseña');

    fixture.componentInstance.avg = null;
    fixture.componentInstance.count = null;
    fixture.detectChanges();
    expect(el.querySelector('#a [role="img"]')!.getAttribute('aria-label')).toBe('Sin reseñas todavía');
  });

  it('fills as many stars as the rounded value', () => {
    const { el } = create();
    const filled = el.querySelectorAll('#a svg.text-secondary').length;
    expect(filled).toBe(4);
  });

  it('is a group of five native radios, each read out with its number of stars', () => {
    const { el } = create();
    const radios = el.querySelectorAll<HTMLInputElement>('#input input[type="radio"]');
    expect(radios.length).toBe(5);
    expect(new Set(Array.from(radios).map((r) => r.name)).size).toBe(1);
    const labels = Array.from(el.querySelectorAll('#input label')).map((l) => l.textContent!.trim());
    expect(labels).toEqual(['1 estrella', '2 estrellas', '3 estrellas', '4 estrellas', '5 estrellas']);
    expect(el.querySelector('#input legend')!.textContent).toContain('Tu calificación');
  });

  it('emits the chosen value when a radio changes (what the arrow keys do)', () => {
    const { fixture, el } = create();
    const third = el.querySelectorAll<HTMLInputElement>('#input input[type="radio"]')[2];
    third.checked = true;
    third.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.rating).toBe(3);
    expect(el.querySelectorAll('#input svg.text-secondary').length).toBe(3);
  });
});
