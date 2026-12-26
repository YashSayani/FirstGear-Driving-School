import type { AuditLogDTO, ListAuditLogsQuery, PaginatedResponse } from '@firstgear/shared';
import type { DbClient, DbExecutor } from '../../db/index.js';
import { redactSummary } from '../../lib/security.js';
import type { AuditRepository, RecordAuditInput } from './audit.repository.js';

export interface AuditService {
  record(input: RecordAuditInput, executor?: DbExecutor): Promise<void>;
  list(branchIds: string[], query: ListAuditLogsQuery): Promise<PaginatedResponse<AuditLogDTO>>;
}

export function createAuditService(db: DbClient, repo: AuditRepository): AuditService {
  return {
    async record(input, executor) {
      await repo.insert(executor ?? db, {
        ...input,
        beforeSummary: redactSummary(input.beforeSummary),
        afterSummary: redactSummary(input.afterSummary),
      });
    },

    async list(branchIds, query) {
      const { rows, total } = await repo.listScoped(db, branchIds, query);
      return {
        data: rows,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        },
      };
    },
  };
}
