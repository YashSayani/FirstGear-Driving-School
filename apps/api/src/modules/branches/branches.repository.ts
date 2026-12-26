import { asc, inArray } from 'drizzle-orm';
import type { BranchDTO } from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import { branches } from '../../db/schema/index.js';

export interface BranchesRepository {
  findByIds(executor: DbExecutor, branchIds: string[]): Promise<BranchDTO[]>;
}

export function createBranchesRepository(): BranchesRepository {
  return {
    async findByIds(executor, branchIds) {
      if (branchIds.length === 0) return [];
      const rows = await executor
        .select({
          id: branches.id,
          code: branches.code,
          name: branches.name,
          timezone: branches.timezone,
          isActive: branches.isActive,
        })
        .from(branches)
        .where(inArray(branches.id, branchIds))
        .orderBy(asc(branches.name));
      return rows;
    },
  };
}
