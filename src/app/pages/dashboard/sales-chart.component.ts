import { Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SalesPoint, formatBucket, formatMoney, layoutBars } from './sales-math';

const W = 600;
const H = 180;

@Component({
  selector: 'app-sales-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <figure class="m-0">
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + (H + 4)" class="w-full h-auto" role="img"
           [attr.aria-label]="summary()" preserveAspectRatio="none">
        <line [attr.x1]="0" [attr.x2]="W" [attr.y1]="H" [attr.y2]="H" stroke="currentColor" stroke-opacity=".3" />
        <g *ngIf="layout().max > 0">
          <line [attr.x1]="0" [attr.x2]="W" [attr.y1]="avgY()" [attr.y2]="avgY()"
                stroke="currentColor" stroke-opacity=".5" stroke-dasharray="4 4" />
          <line [attr.x1]="0" [attr.x2]="W" y1="0" y2="0" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="2 4" />
        </g>
        <rect *ngFor="let b of layout().bars" [attr.x]="b.x" [attr.y]="b.y" [attr.width]="b.width" [attr.height]="b.height"
              [attr.fill]="b.best ? 'var(--color-accent-green, #1f6f43)' : 'var(--color-primary, #2f5d50)'"
              [attr.fill-opacity]="b.best ? 1 : .75" [attr.data-best]="b.best ? 'true' : null">
          <title>{{ label(b.point) }}</title>
        </rect>
      </svg>
      <div class="mt-2 flex justify-between text-[13px] text-text-muted" aria-hidden="true">
        <span>{{ first() }}</span>
        <span>promedio Bs {{ money(layout().average) }} · máximo Bs {{ money(layout().max) }}</span>
        <span>{{ last() }}</span>
      </div>
      <figcaption class="sr-only" id="sales-chart-text">{{ summary() }}</figcaption>
    </figure>
  `,
})
export class SalesChartComponent {
  readonly W = W;
  readonly H = H;
  private pts = signal<SalesPoint[]>([]);
  bucket: 'day' | 'week' | 'month' = 'day';

  @Input() set points(v: SalesPoint[]) {
    this.pts.set(v ?? []);
  }
  @Input() set bucketType(v: 'day' | 'week' | 'month') {
    this.bucket = v;
    this.pts.update((p) => [...p]);
  }

  layout = computed(() => layoutBars(this.pts(), W, H));
  avgY = computed(() => H - (this.layout().max ? (this.layout().average / this.layout().max) * H : 0));
  first = computed(() => (this.pts().length ? formatBucket(this.pts()[0].start, this.bucket) : ''));
  last = computed(() => {
    const p = this.pts();
    return p.length ? formatBucket(p[p.length - 1].start, this.bucket) : '';
  });
  summary = computed(() => {
    const { bestIndex, max } = this.layout();
    const p = this.pts();
    if (bestIndex < 0) return 'Gráfico de ingresos: sin ventas en el período.';
    return (
      `Gráfico de ingresos en ${p.length} ${this.bucket === 'day' ? 'días' : this.bucket === 'week' ? 'semanas' : 'meses'}. ` +
      `Mejor momento: ${formatBucket(p[bestIndex].start, this.bucket)} con Bs ${formatMoney(max)}.`
    );
  });

  money = formatMoney;
  label(p: SalesPoint): string {
    return `${formatBucket(p.start, this.bucket)}: Bs ${formatMoney(p.total)} (${p.orders} ${p.orders === 1 ? 'pedido' : 'pedidos'})`;
  }
}
