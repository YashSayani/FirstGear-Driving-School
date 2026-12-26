import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  DOCUMENT_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  PERMISSIONS,
  reviewDocumentSchema,
  uuidSchema,
  type PermissionCode,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { documents } from '../../db/schema/index.js';
import { AppError, notFoundError, validationError } from '../../lib/errors.js';
import { detectAllowedMimeType, type FileStorageAdapter } from '../../lib/storage.js';
import { parseBody, parseParam } from '../../middleware/validate.js';
import type { AuditService } from '../audit/audit.service.js';
import { assertLearnerAccessible } from '../auth/scope.js';
import { assertLearnerInScope } from '../learners/learners.helpers.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
});

const uploadTypeSchema = z.object({
  documentType: z.enum(DOCUMENT_TYPES),
});

export function createDocumentsRouter(
  db: DbClient,
  storage: FileStorageAdapter,
  auditService: AuditService,
  requireAuth: RequestHandler,
  requireCsrf: RequestHandler,
  requirePermission: (permission: PermissionCode) => RequestHandler,
) {
  const router = Router();

  const handleMulterUpload: RequestHandler = (req, res, next) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(
            new AppError(
              400,
              'VALIDATION_ERROR',
              'File exceeds the 5 MB maximum upload size.',
            ),
          );
          return;
        }
        next(validationError('Invalid file upload request.'));
        return;
      }
      if (err) {
        next(validationError('Could not process uploaded file.'));
        return;
      }
      next();
    });
  };

  router.post(
    '/learners/:learnerId/documents',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.DOCUMENT_UPLOAD),
    handleMulterUpload,
    async (req, res, next) => {
      try {
        const learnerId = parseParam(uuidSchema, req.params.learnerId, 'learnerId');
        const bodyParsed = uploadTypeSchema.safeParse(req.body);
        if (!bodyParsed.success) {
          throw validationError('Select a valid document type.', {
            documentType: 'Select a valid document type.',
          });
        }

        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
          throw validationError('Attach a PDF, JPEG, or PNG file.');
        }

        // Verify actual file content magic bytes (never trust client extension/MIME)
        const detectedMime = detectAllowedMimeType(file.buffer);
        if (!detectedMime) {
          throw validationError(
            'Unsupported or invalid file content. Upload a genuine PDF, JPEG, or PNG file.',
          );
        }

        await assertLearnerAccessible(db, req.auth!, learnerId);
        const learner = await assertLearnerInScope(db, learnerId, req.auth!.branchIds);
        const saved = await storage.save({
          buffer: file.buffer,
          mimeType: detectedMime,
          originalFilename: file.originalname,
        });

        const created = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(documents)
            .values({
              branchId: learner.branchId,
              learnerId,
              documentType: bodyParsed.data.documentType,
              originalFilename: saved.sanitizedFilename,
              storageKey: saved.storageKey,
              mimeType: detectedMime,
              sizeBytes: saved.sizeBytes,
              status: 'PENDING',
              uploadedByUserId: req.auth!.userId,
            })
            .returning({
              id: documents.id,
              branchId: documents.branchId,
              learnerId: documents.learnerId,
              documentType: documents.documentType,
              originalFilename: documents.originalFilename,
              mimeType: documents.mimeType,
              sizeBytes: documents.sizeBytes,
              status: documents.status,
              createdAt: documents.createdAt,
            });

          await auditService.record(
            {
              branchId: learner.branchId,
              actorUserId: req.auth!.userId,
              action: 'document.uploaded',
              targetType: 'document',
              targetId: row!.id,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              afterSummary: {
                learnerId,
                documentType: bodyParsed.data.documentType,
                mimeType: detectedMime,
                sizeBytes: saved.sizeBytes,
              },
            },
            tx,
          );

          return row!;
        });

        res.status(201).json({
          data: {
            ...created,
            reviewedByUserId: null,
            reviewedByName: null,
            reviewedAt: null,
            rejectionReason: null,
            createdAt: created.createdAt.toISOString(),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/documents/:documentId/download',
    requireAuth,
    requirePermission(PERMISSIONS.DOCUMENT_READ),
    async (req, res, next) => {
      try {
        const documentId = parseParam(uuidSchema, req.params.documentId, 'documentId');
        const [doc] = await db
          .select()
          .from(documents)
          .where(
            and(eq(documents.id, documentId), inArray(documents.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!doc) throw notFoundError('Document not found.');
        await assertLearnerAccessible(db, req.auth!, doc.learnerId);

        const buffer = await storage.read(doc.storageKey);
        await auditService.record({
          branchId: doc.branchId,
          actorUserId: req.auth!.userId,
          action: 'document.downloaded',
          targetType: 'document',
          targetId: doc.id,
          outcome: 'SUCCESS',
          requestId: req.requestId,
        });

        res.setHeader('Content-Type', doc.mimeType);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${doc.originalFilename.replace(/"/g, '_')}"`,
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.status(200).send(buffer);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/documents/:documentId/review',
    requireAuth,
    requireCsrf,
    requirePermission(PERMISSIONS.DOCUMENT_VERIFY),
    async (req, res, next) => {
      try {
        const documentId = parseParam(uuidSchema, req.params.documentId, 'documentId');
        const input = parseBody(reviewDocumentSchema, req);

        const [existing] = await db
          .select()
          .from(documents)
          .where(
            and(eq(documents.id, documentId), inArray(documents.branchId, req.auth!.branchIds)),
          )
          .limit(1);
        if (!existing) throw notFoundError('Document not found.');

        const reviewedAt = new Date();
        await db.transaction(async (tx) => {
          await tx
            .update(documents)
            .set({
              status: input.status,
              reviewedByUserId: req.auth!.userId,
              reviewedAt,
              rejectionReason: input.status === 'REJECTED' ? (input.rejectionReason ?? null) : null,
              updatedAt: reviewedAt,
            })
            .where(eq(documents.id, documentId));

          await auditService.record(
            {
              branchId: existing.branchId,
              actorUserId: req.auth!.userId,
              action: input.status === 'VERIFIED' ? 'document.verified' : 'document.rejected',
              targetType: 'document',
              targetId: documentId,
              outcome: 'SUCCESS',
              requestId: req.requestId,
              beforeSummary: { status: existing.status },
              afterSummary: {
                status: input.status,
                rejectionReason: input.status === 'REJECTED' ? input.rejectionReason : null,
              },
            },
            tx,
          );
        });

        res.status(200).json({
          data: {
            id: documentId,
            status: input.status,
            reviewedAt: reviewedAt.toISOString(),
            rejectionReason: input.status === 'REJECTED' ? (input.rejectionReason ?? null) : null,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
