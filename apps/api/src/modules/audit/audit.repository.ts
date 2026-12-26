import { and, count, desc, eq, inArray } from 'drizzle-orm';
import type { AuditLogDTO, ListAuditLogsQuery } from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import { auditLogs, users } from '../../db/schema/index.js';

export interface RecordAuditInput {
  branchId?: string | null;
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  requestId: string;
  beforeSummary?: Record<string, unknown> | null;
  afterSummary?: Record<string, unknown> | null;
}

export interface AuditRepository {
  insert(executor: DbExecutor, input: RecordAuditInput): Promise<void>;
  listScoped(
    executor: DbExecutor,
    branchIds: string[],
    query: ListAuditLogsQuery,
  ): Promise<{ rows: AuditLogDTO[]; total: number }>;
}

export function createAuditRepository(): AuditRepository {
  return {
    async insert(executor, input) {
      await executor.insert(auditLogs).values({
        branchId: input.branchId ?? null,
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        outcome: input.outcome,
        requestId: input.requestId,
        beforeSummary: input.beforeSummary ?? null,
        afterSummary: input.afterSummary ?? null,
      });
    },

    async listScoped(executor, branchIds, query) {
      if (branchIds.length === 0) {
        return { rows: [], total: 0 };
      }

      const conditions = [inArray(auditLogs.branchId, branchIds)];
      if (query.action) {
        conditions.push(eq(auditLogs.action, query.action));
      }
      if (query.targetType) {
        conditions.push(eq(auditLogs.targetType, query.targetType));
      }
      if (query.outcome) {
        conditions.push(eq(auditLogs.outcome, query.outcome));
      }

      const whereClause = and(...conditions);
      const offset = (query.page - 1) * query.pageSize;

      const [totalRow] = await executor
        .select({ total: count() })
        .from(auditLogs)
        .where(whereClause);

      const results = await executor
        .select({
          id: auditLogs.id,
          branchId: auditLogs.branchId,
          actorUserId: auditLogs.actorUserId,
          actorEmail: users.email,
          action: auditLogs.action,
          targetType: auditLogs.targetType,
          targetId: auditLogs.targetId,
          outcome: auditLogs.outcome,
          requestId: auditLogs.requestId,
          beforeSummary: auditLogs.beforeSummary,
          afterSummary: auditLogs.afterSummary,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.actorUserId, users.id))
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt))
        .limit(query.pageSize)
        .offset(offset);

      return {
        total: Number(totalRow?.total ?? 0),
        rows: results.map((row) => ({
          id: row.id,
          branchId: row.branchId,
          actorUserId: row.actorUserId,
          actorEmail: row.actorEmail ?? null,
          action: row.action,
          targetType: row.targetType,
          targetId: row.targetId,
          outcome: row.outcome as AuditLogDTO['outcome'],
          requestId: row.requestId,
          beforeSummary: row.beforeSummary ?? null,
          afterSummary: row.afterSummary ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  };
}
