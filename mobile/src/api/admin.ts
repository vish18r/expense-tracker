import { authedRequest } from './authedRequest';
import type { AdminUser, AuditEntry, Page } from '../adminTypes';

export const fetchAdminUsers = (page = 0, size = 50) =>
  authedRequest<Page<AdminUser>>(`/api/admin/users?page=${page}&size=${size}`);

export const createStaffUser = (input: { name: string; phone: string; email: string; temporaryPassword: string }) =>
  authedRequest<AdminUser>('/api/admin/users', { method: 'POST', body: input });

export const setUserEnabled = (id: string, enabled: boolean) =>
  authedRequest<AdminUser>(`/api/admin/users/${id}/${enabled ? 'enable' : 'disable'}`, { method: 'PUT' });

export const resetUserPassword = (id: string, temporaryPassword: string) =>
  authedRequest<AdminUser>(`/api/admin/users/${id}/reset-password`, { method: 'POST', body: { temporaryPassword } });

/** DELETE /api/admin/users/{id}: needs the admin's own password and a reason. */
export const deleteUser = (id: string, password: string, reason: string) =>
  authedRequest<{ message: string }>(`/api/admin/users/${id}`, { method: 'DELETE', body: { password, reason } });

export const fetchAudit = (page = 0, size = 50) => authedRequest<Page<AuditEntry>>(`/api/admin/audit?page=${page}&size=${size}`);
