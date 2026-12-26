import { z } from 'zod';
import { uuidSchema } from './schemas.js';

export const VEHICLE_DOCUMENT_TYPES = [
  'INSURANCE',
  'PUC',
  'REGISTRATION',
  'FITNESS',
  'PERMIT',
  'OTHER',
] as const;
export type VehicleDocumentType = (typeof VEHICLE_DOCUMENT_TYPES)[number];

export const EXPIRY_STATES = ['VALID', 'EXPIRING_SOON', 'EXPIRED'] as const;
export type ExpiryState = (typeof EXPIRY_STATES)[number];

export const MAINTENANCE_TYPES = [
  'SERVICE',
  'REPAIR',
  'BREAKDOWN',
  'INSPECTION',
  'OTHER',
] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const INCIDENT_TYPES = [
  'BREAKDOWN_REPORT',
  'ACCIDENT',
  'DAMAGE',
  'SAFETY_CONCERN',
  'OTHER',
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const FINE_ATTRIBUTION_STATUSES = [
  'UNASSIGNED_UNDER_REVIEW',
  'ATTRIBUTED',
  'DISPUTED',
] as const;
export type FineAttributionStatus = (typeof FINE_ATTRIBUTION_STATUSES)[number];

export const FINE_PAYMENT_STATUSES = ['UNPAID', 'PAID', 'DISPUTED', 'WAIVED'] as const;
export type FinePaymentStatus = (typeof FINE_PAYMENT_STATUSES)[number];

export interface VehicleDocumentDTO {
  id: string;
  vehicleId: string;
  documentType: VehicleDocumentType;
  referenceNumber: string | null;
  issuedDate: string | null;
  expiryDate: string;
  expiryState: ExpiryState;
  daysUntilExpiry: number;
  notes: string | null;
  createdAt: string;
}

export interface MaintenanceRecordDTO {
  id: string;
  vehicleId: string;
  maintenanceType: MaintenanceType;
  serviceDate: string;
  description: string;
  vendorName: string | null;
  odometerKm: number | null;
  costPaise: number;
  downtimeHours: number | null;
  returnedToServiceAt: string | null;
  createdAt: string;
}

export interface FuelRecordDTO {
  id: string;
  vehicleId: string;
  fueledDate: string;
  litersMl: number; // integer millilitres (e.g. 25500 = 25.5 L)
  costPaise: number;
  odometerKm: number | null;
  stationName: string | null;
  notes: string | null;
  createdAt: string;
}

export interface VehicleIncidentDTO {
  id: string;
  vehicleId: string;
  lessonId: string | null;
  incidentType: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  occurredAt: string;
  description: string;
  resolutionNotes: string | null;
  reportedByName: string | null;
  createdAt: string;
}

export interface TrafficFineDTO {
  id: string;
  vehicleId: string;
  lessonId: string | null;
  challanNumber: string | null;
  fineDate: string;
  amountPaise: number;
  attributionStatus: FineAttributionStatus;
  attributedInstructorId: string | null;
  attributedInstructorName: string | null;
  evidenceNotes: string | null;
  paymentStatus: FinePaymentStatus;
  notes: string | null;
  createdAt: string;
}

export interface VehicleOperatingCostSummaryDTO {
  maintenanceCostPaise: number;
  fuelCostPaise: number;
  finesCostPaise: number;
  totalOperatingCostPaise: number;
  totalDowntimeHours: number;
  totalFuelMl: number;
  expiringDocumentsCount: number;
  expiredDocumentsCount: number;
  openIncidentsCount: number;
  unassignedFinesCount: number;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.');

export const createVehicleDocumentSchema = z
  .object({
    documentType: z.enum(VEHICLE_DOCUMENT_TYPES),
    referenceNumber: z.string().trim().max(100).optional().nullable(),
    issuedDate: isoDate.optional().nullable(),
    expiryDate: isoDate,
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const createMaintenanceRecordSchema = z
  .object({
    maintenanceType: z.enum(MAINTENANCE_TYPES),
    serviceDate: isoDate,
    description: z.string().trim().min(3, 'Describe the service or repair.').max(600),
    vendorName: z.string().trim().max(120).optional().nullable(),
    odometerKm: z.number().int().min(0).max(2_000_000).optional().nullable(),
    costPaise: z.number().int('Cost must be integer paise.').min(0).max(100_000_000),
    downtimeHours: z.number().int().min(0).max(10_000).optional().nullable(),
    markReturnedToService: z.boolean().optional(),
  })
  .strict();

export const createFuelRecordSchema = z
  .object({
    fueledDate: isoDate,
    litersMl: z.number().int('Fuel volume must be integer mL.').min(100).max(500_000),
    costPaise: z.number().int('Cost must be integer paise.').min(0).max(10_000_000),
    odometerKm: z.number().int().min(0).max(2_000_000).optional().nullable(),
    stationName: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const createIncidentSchema = z
  .object({
    incidentType: z.enum(INCIDENT_TYPES),
    severity: z.enum(INCIDENT_SEVERITIES).default('MEDIUM'),
    occurredAt: z.string().datetime({ offset: true }).optional(),
    lessonId: uuidSchema.optional().nullable(),
    description: z.string().trim().min(5, 'Describe what happened.').max(1000),
  })
  .strict();

export const createTrafficFineSchema = z
  .object({
    challanNumber: z.string().trim().max(80).optional().nullable(),
    fineDate: isoDate,
    amountPaise: z.number().int('Amount must be integer paise.').min(1).max(100_000_000),
    lessonId: uuidSchema.optional().nullable(),
    attributionStatus: z.enum(FINE_ATTRIBUTION_STATUSES).default('UNASSIGNED_UNDER_REVIEW'),
    attributedInstructorId: uuidSchema.optional().nullable(),
    evidenceNotes: z.string().trim().max(600).optional().nullable(),
    paymentStatus: z.enum(FINE_PAYMENT_STATUSES).default('UNPAID'),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict()
  .refine(
    (d) =>
      d.attributionStatus !== 'ATTRIBUTED' ||
      (Boolean(d.attributedInstructorId) && Boolean(d.evidenceNotes?.trim())),
    {
      message:
        'BR-10: Attributing a fine to an instructor requires both the instructor and supporting evidence.',
      path: ['evidenceNotes'],
    },
  );

export const updateTrafficFineSchema = z
  .object({
    attributionStatus: z.enum(FINE_ATTRIBUTION_STATUSES).optional(),
    attributedInstructorId: uuidSchema.optional().nullable(),
    evidenceNotes: z.string().trim().max(600).optional().nullable(),
    paymentStatus: z.enum(FINE_PAYMENT_STATUSES).optional(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict()
  .refine(
    (d) =>
      d.attributionStatus !== 'ATTRIBUTED' ||
      (Boolean(d.attributedInstructorId) && Boolean(d.evidenceNotes?.trim())),
    {
      message:
        'BR-10: Attributing a fine to an instructor requires both the instructor and supporting evidence.',
      path: ['evidenceNotes'],
    },
  );
