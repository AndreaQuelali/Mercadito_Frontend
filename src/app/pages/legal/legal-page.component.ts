import { Component, OnInit, inject } from '@angular/core';
import { NgFor } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { LegalDoc, PRIVACY_DOC, TERMS_DOC, TERMS_UPDATED } from '../../content/legal';

@Component({
  standalone: true,
  selector: 'app-legal-page',
  imports: [RouterLink, NgFor],
  template: `
    <main class="legal">
      <a routerLink="/" class="legal__back">← Volver al inicio</a>
      <h1>{{ doc.title }}</h1>
      <p class="legal__updated">Última actualización: {{ updated }}</p>
      <p>{{ doc.intro }}</p>
      <section *ngFor="let s of doc.sections">
        <h2>{{ s.title }}</h2>
        <p *ngFor="let p of s.paragraphs">{{ p }}</p>
      </section>
    </main>
  `,
  styles: [`
    .legal { max-width: 46rem; margin: 0 auto; padding: 2rem 1rem; line-height: 1.65; }
    h1 { font-size: 2rem; font-weight: 700; margin: 1rem 0 .25rem; }
    h2 { font-size: 1.2rem; font-weight: 600; margin: 1.75rem 0 .5rem; }
    .legal__updated { opacity: .7; font-size: .875rem; margin-bottom: 1rem; }
    .legal__back { text-decoration: underline; font-size: .9rem; }
  `],
})
export class LegalPageComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private title = inject(Title);
  private meta = inject(Meta);

  doc: LegalDoc = TERMS_DOC;
  readonly updated = TERMS_UPDATED;

  ngOnInit(): void {
    this.doc = this.route.snapshot.data['doc'] === 'privacy' ? PRIVACY_DOC : TERMS_DOC;
    this.title.setTitle(`${this.doc.title} · Mercadito`);
    this.meta.updateTag({ name: 'description', content: this.doc.intro });
  }
}
