import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type AccountStatus = 'active' | 'suspended';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: 'user' | 'admin';
  status: AccountStatus;
  suspendedReason: string | null;
  createdAt: string;
  seller?: { id: string; businessName: string; status: string } | null;
  ordersCount?: number;
  reviewsCount?: number;
}

export interface AdminProduct {
  id: number;
  name: string;
  price: string;
  stock: number;
  category: string;
  image: string;
  hidden: boolean;
  hiddenReason: string | null;
  seller: { id: string; businessName: string };
}

export interface AdminAction {
  id: number;
  adminId: string;
  admin: { name: string; email: string } | null;
  action: 'user:suspend' | 'user:reactivate' | 'product:hide' | 'product:show' | 'review:delete';
  targetType: string;
  targetId: string;
  reason: string | null;
  createdAt: string;
}

interface ApiResponse<T> {
  ok: boolean;
  message: string;
  data: T;
}

const toParams = (query: Record<string, string | number | boolean | undefined | null>) => {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
  }
  return params;
};

/** Moderation endpoints (SPEC 20). Every call needs an admin session. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/admin`;

  listUsers(query: { q?: string; role?: string; status?: string; page?: number }): Observable<Page<AdminUser>> {
    return this.http
      .get<ApiResponse<Page<AdminUser>>>(`${this.base}/users`, { params: toParams(query) })
      .pipe(map((r) => r.data));
  }

  getUser(id: string): Observable<AdminUser> {
    return this.http.get<ApiResponse<AdminUser>>(`${this.base}/users/${id}`).pipe(map((r) => r.data));
  }

  setUserStatus(id: string, status: AccountStatus, reason: string): Observable<AdminUser> {
    return this.http
      .patch<ApiResponse<AdminUser>>(`${this.base}/users/${id}/status`, { status, reason })
      .pipe(map((r) => r.data));
  }

  listProducts(query: {
    q?: string;
    category?: string;
    hidden?: boolean | '';
    sellerId?: string;
    page?: number;
  }): Observable<Page<AdminProduct>> {
    return this.http
      .get<ApiResponse<Page<AdminProduct>>>(`${this.base}/products`, { params: toParams(query) })
      .pipe(map((r) => r.data));
  }

  setProductHidden(id: number, hidden: boolean, reason: string): Observable<AdminProduct> {
    return this.http
      .patch<ApiResponse<AdminProduct>>(`${this.base}/products/${id}/visibility`, { hidden, reason })
      .pipe(map((r) => r.data));
  }

  deleteReview(id: number, reason: string): Observable<{ id: number; productId: number }> {
    return this.http
      .request<ApiResponse<{ id: number; productId: number }>>('delete', `${this.base}/reviews/${id}`, { body: { reason } })
      .pipe(map((r) => r.data));
  }

  audit(page = 1): Observable<Page<AdminAction>> {
    return this.http
      .get<ApiResponse<Page<AdminAction>>>(`${this.base}/audit`, { params: toParams({ page }) })
      .pipe(map((r) => r.data));
  }
}
