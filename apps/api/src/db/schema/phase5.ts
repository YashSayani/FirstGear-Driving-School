import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './index.js';
import { instructors } from './phase2.js';
import { lessons, vehicles } from './phase3.js';

// ---------------------------------------------------------------------------
// Vehicle Documents & Expiry Tracking (FR-VEH-06)
// ---------------------------------------------------------------------------
export const vehicleDocuments = pgTable(
  'vehicle_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    documentType: varchar('document_type', { length: 32 }).notNull(),
    referenceNumber: varchar('reference_number', { length: 100 }),
    issuedDate: date('issued_date'),
    expiryDate: date('expiry_date').notNull(),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('vehicle_documents_branch_expiry_idx').on(table.branchId, table.expiryDate),
    index('vehicle_documents_vehicle_idx').on(table.vehicleId),
  ],
);

// ---------------------------------------------------------------------------
// Maintenance & Servicing Records (FR-VEH-07, FR-VEH-10)
// ---------------------------------------------------------------------------
export const maintenanceRecords = pgTable(
  'maintenance_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    maintenanceType: varchar('maintenance_type', { length: 32 }).notNull(),
    serviceDate: date('service_date').notNull(),
    description: text('description').notNull(),
    vendorName: varchar('vendor_name', { length: 120 }),
    odometerKm: integer('odometer_km'),
    costPaise: integer('cost_paise').notNull(),
    downtimeHours: integer('downtime_hours'),
    returnedToServiceAt: timestamp('returned_to_service_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('maintenance_records_vehicle_date_idx').on(table.vehicleId, table.serviceDate)],
);

// ---------------------------------------------------------------------------
// Fuel Records (FR-VEH-07, integer mL & integer paise — never floats)
// ---------------------------------------------------------------------------
export const fuelRecords = pgTable(
  'fuel_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    fueledDate: date('fueled_date').notNull(),
    litersMl: integer('liters_ml').notNull(),
    costPaise: integer('cost_paise').notNull(),
    odometerKm: integer('odometer_km'),
    stationName: varchar('station_name', { length: 120 }),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('fuel_records_vehicle_date_idx').on(table.vehicleId, table.fueledDate)],
);

// ---------------------------------------------------------------------------
// Incidents / Accidents / Breakdown Reports (FR-VEH-08)
// ---------------------------------------------------------------------------
export const vehicleIncidents = pgTable(
  'vehicle_incidents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    incidentType: varchar('incident_type', { length: 32 }).notNull(),
    severity: varchar('severity', { length: 16 }).notNull().default('MEDIUM'),
    status: varchar('status', { length: 24 }).notNull().default('OPEN'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    description: text('description').notNull(),
    resolutionNotes: text('resolution_notes'),
    reportedByUserId: uuid('reported_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('vehicle_incidents_vehicle_idx').on(table.vehicleId),
    index('vehicle_incidents_branch_status_idx').on(table.branchId, table.status),
  ],
);

// ---------------------------------------------------------------------------
// Traffic Fines (BR-10: default UNASSIGNED_UNDER_REVIEW; evidence required for attribution)
// ---------------------------------------------------------------------------
export const trafficFines = pgTable(
  'traffic_fines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    challanNumber: varchar('challan_number', { length: 80 }),
    fineDate: date('fine_date').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    attributionStatus: varchar('attribution_status', { length: 32 })
      .notNull()
      .default('UNASSIGNED_UNDER_REVIEW'),
    attributedInstructorId: uuid('attributed_instructor_id').references(() => instructors.id, {
      onDelete: 'set null',
    }),
    evidenceNotes: text('evidence_notes'),
    paymentStatus: varchar('payment_status', { length: 24 }).notNull().default('UNPAID'),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('traffic_fines_vehicle_idx').on(table.vehicleId),
    index('traffic_fines_branch_attr_idx').on(table.branchId, table.attributionStatus),
  ],
);
