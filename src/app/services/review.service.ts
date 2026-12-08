import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export const REVIEW_COMMENT_MAX = 500;
export const REVIEWS_PER_PAGE = 10;

export interface Review {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt?: string;
  /** The server sends the first name and only the initial of the last name */
  user: { firstName: string; lastName: string };
}

export interface ReviewPage {
  items: Review[];
  page: number;
  limit: number;
  total: number;
  count: number;
  /** null when the product has no reviews */
  average: number | null;
}

export interface ReviewStatus {
  /** Delivered order with this product and no review yet */
  canReview: boolean;
  /** My review, when there is one */
  review: Review | null;
}

interface ApiResponse<T> {
  ok: boolean;
  message: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ReviewService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/review`;

  listByProduct(productId: number, page = 1, limit = REVIEWS_PER_PAGE): Observable<ReviewPage> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return this.http
      .get<ApiResponse<ReviewPage>>(`${this.base}/product/${productId}`, { params })
      .pipe(map((r) => r.data));
  }

  /** Whether I can review the product (form), or what I already wrote. Needs a session */
  myStatus(productId: number): Observable<ReviewStatus> {
    return this.http.get<ApiResponse<ReviewStatus>>(`${this.base}/product/${productId}/mine`).pipe(map((r) => r.data));
  }

  /** Ids of delivered products I have not reviewed yet */
  pending(): Observable<number[]> {
    return this.http.get<ApiResponse<number[]>>(`${this.base}/pending`).pipe(map((r) => r.data ?? []));
  }

  create(productId: number, rating: number, comment: string): Observable<Review> {
    const body: { productId: number; rating: number; comment?: string } = { productId, rating };
    if (comment.trim()) body.comment = comment.trim();
    return this.http.post<ApiResponse<Review>>(this.base, body).pipe(map((r) => r.data));
  }

  update(id: number, changes: { rating?: number; comment?: string }): Observable<Review> {
    return this.http.patch<ApiResponse<Review>>(`${this.base}/${id}`, changes).pipe(map((r) => r.data));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/${id}`).pipe(map(() => undefined));
  }
}
