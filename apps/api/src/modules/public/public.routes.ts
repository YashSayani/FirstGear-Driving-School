import { Router, type RequestHandler } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import {
  publicEnquirySchema,
  type PublicCourseDTO,
  type PublicSiteInfoDTO,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { branches, courses, enquiries } from '../../db/schema/index.js';
import { notFoundError } from '../../lib/errors.js';
import { parseBody } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { loadBranchSchedulingSettings } from '../settings/settings.service.js';

const PREFERRED_COURSE_ORDER = ['TWO-WHEELER', 'CAR-LEARNER', 'CAR-LICENCE', 'REFRESHER'];

function sortPublicCourses(rows: PublicCourseDTO[]): PublicCourseDTO[] {
  return [...rows].sort((a, b) => {
    const idxA = PREFERRED_COURSE_ORDER.indexOf(a.code);
    const idxB = PREFERRED_COURSE_ORDER.indexOf(b.code);
    const rankA = idxA === -1 ? 99 : idxA;
    const rankB = idxB === -1 ? 99 : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return a.basePricePaise - b.basePricePaise;
  });
}

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return digits;
  }
  return raw.trim();
}

export function createPublicRouter(
  db: DbClient,
  auditService: AuditService,
  publicEnquiryRateLimiter: RequestHandler,
) {
  const router = Router();

  // Read-only public course & branch summary — zero internal IDs, users, or entitlements exposed.
  router.get('/site-info', async (_req, res, next) => {
    try {
      const [branch] = await db
        .select({ id: branches.id, name: branches.name, timezone: branches.timezone })
        .from(branches)
        .where(eq(branches.isActive, true))
        .orderBy(asc(branches.createdAt))
        .limit(1);

      if (!branch) {
        throw notFoundError('Driving school branch configuration is unavailable.');
      }

      const [courseRows, branchConfig] = await Promise.all([
        db
          .select({
            code: courses.code,
            name: courses.name,
            description: courses.description,
            vehicleCategory: courses.vehicleCategory,
            basePricePaise: courses.basePricePaise,
            lessonDurationMinutes: courses.lessonDurationMinutes,
          })
          .from(courses)
          .where(and(eq(courses.branchId, branch.id), eq(courses.isActive, true))),
        loadBranchSchedulingSettings(db, branch.id),
      ]);

      const payload: PublicSiteInfoDTO = {
        branchName: branch.name,
        cityRegion: 'Pune, Maharashtra',
        operatingHours: {
          start: branchConfig.operatingHours.start,
          end: branchConfig.operatingHours.end,
          timezone: branchConfig.operatingHours.timezone,
        },
        courses: sortPublicCourses(
          courseRows.map((c) => ({
            code: c.code,
            name: c.name,
            description: c.description,
            vehicleCategory: c.vehicleCategory as PublicCourseDTO['vehicleCategory'],
            basePricePaise: c.basePricePaise,
            lessonDurationMinutes: c.lessonDurationMinutes,
          })),
        ),
      };

      res.status(200).json({ data: payload });
    } catch (err) {
      next(err);
    }
  });

  // Narrowly scoped public enquiry submission (rate-limited, honeypot-protected, no duplicate oracle).
  router.post('/enquiries', publicEnquiryRateLimiter, async (req, res, next) => {
    try {
      const input = parseBody(publicEnquirySchema, req);

      // Silent honeypot success so bots do not learn detection rules
      if (input.website && input.website.trim().length > 0) {
        res.status(202).json({
          message: 'Thank you! Your enquiry has been received. Our team will contact you shortly.',
        });
        return;
      }

      const [branch] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.isActive, true))
        .orderBy(asc(branches.createdAt))
        .limit(1);

      if (!branch) {
        throw notFoundError('Unable to accept enquiries right now.');
      }

      let matchedCourseId: string | null = null;
      let matchedCategory: string | null = null;
      if (input.interestedCourseCode) {
        const [course] = await db
          .select({ id: courses.id, vehicleCategory: courses.vehicleCategory })
          .from(courses)
          .where(
            and(
              eq(courses.branchId, branch.id),
              eq(courses.code, input.interestedCourseCode),
              eq(courses.isActive, true),
            ),
          )
          .limit(1);
        if (course) {
          matchedCourseId = course.id;
          matchedCategory = course.vehicleCategory;
        }
      }

      const noteParts: string[] = [];
      if (input.email) noteParts.push(`Email: ${input.email}`);
      if (input.message) noteParts.push(input.message);
      noteParts.push(`Contact consent recorded on ${new Date().toISOString()} via public website.`);

      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(enquiries)
          .values({
            branchId: branch.id,
            fullName: input.fullName,
            phone: normalizeIndianPhone(input.phone),
            preferredContactMethod: input.email ? 'PHONE_OR_EMAIL' : 'PHONE',
            source: 'WEB',
            interestedCourseId: matchedCourseId,
            vehicleCategory: matchedCategory,
            preferredSchedule: input.preferredContactTime || null,
            pickupRequired: false,
            notes: noteParts.join('\n'),
            status: 'NEW',
            assignedStaffUserId: null,
            createdByUserId: null,
          })
          .returning({ id: enquiries.id });

        if (!row) throw new Error('Failed to store public enquiry.');

        await auditService.record(
          {
            branchId: branch.id,
            actorUserId: null,
            action: 'enquiry.public_submitted',
            targetType: 'enquiry',
            targetId: row.id,
            outcome: 'SUCCESS',
            requestId: req.requestId,
            afterSummary: {
              source: 'WEB',
              hasCourseSelection: Boolean(matchedCourseId),
              consentGiven: true,
            },
          },
          tx,
        );

        return row;
      });

      // Return identical generic success message regardless of phone history (no enumeration oracle).
      void created;
      res.status(201).json({
        message: 'Thank you! Your enquiry has been received. Our team will contact you shortly.',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
