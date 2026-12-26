import { z } from 'zod';
import { STAFF_ROLE_CODES } from './rbac.js';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.');

export const passwordPolicySchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`)
  .refine((val) => /[a-zA-Z]/.test(val) && /\d/.test(val), {
    message: 'Password must include at least one letter and one number.',
  });

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+\d][\d\s-]{7,18}$/, 'Enter a valid phone number.');

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password.').max(PASSWORD_MAX_LENGTH),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid reset token.').max(256),
    newPassword: passwordPolicySchema,
  })
  .strict();

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(PASSWORD_MAX_LENGTH),
    newPassword: passwordPolicySchema,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const uuidSchema = z.string().uuid('Invalid identifier format.');

export const createStaffSchema = z
  .object({
    email: emailSchema,
    fullName: z.string().trim().min(2, 'Enter the full name.').max(120),
    phone: phoneSchema.optional().nullable(),
    password: passwordPolicySchema,
    roleCode: z.enum(STAFF_ROLE_CODES, {
      errorMap: () => ({ message: 'Select a valid staff role.' }),
    }),
    branchIds: z.array(uuidSchema).min(1, 'Select at least one branch.').max(20),
  })
  .strict();

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter the full name.').max(120).optional(),
    phone: phoneSchema.optional().nullable(),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: 'Provide at least one field to update.',
  });

export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const updateStaffStatusSchema = z
  .object({
    isActive: z.boolean(),
    reason: z.string().trim().min(3, 'Provide a brief reason.').max(300).optional(),
  })
  .strict();

export type UpdateStaffStatusInput = z.infer<typeof updateStaffStatusSchema>;

export const updateStaffRoleSchema = z
  .object({
    roleCode: z.enum(STAFF_ROLE_CODES, {
      errorMap: () => ({ message: 'Select a valid staff role.' }),
    }),
  })
  .strict();

export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export const listUsersQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const listAuditLogsQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().max(100).optional(),
  targetType: z.string().trim().max(60).optional(),
  outcome: z.enum(['SUCCESS', 'FAILURE', 'DENIED']).optional(),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
