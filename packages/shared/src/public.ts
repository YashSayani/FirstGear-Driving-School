import { z } from 'zod';

/**
 * Narrowly scoped public-safe DTOs & validation schemas for the unauthenticated
 * FirstGear landing page (`GET /api/v1/public/courses`, `POST /api/v1/public/enquiries`).
 * Never exposes internal branch IDs, user IDs, entitlement ledgers, or duplicate-lead status.
 */

export interface PublicCourseDTO {
  code: string;
  name: string;
  description: string | null;
  vehicleCategory: 'TWO_WHEELER' | 'CAR';
  basePricePaise: number;
  lessonDurationMinutes: number;
}

export interface PublicSiteInfoDTO {
  branchName: string;
  cityRegion: string;
  operatingHours: {
    start: string;
    end: string;
    timezone: string;
  };
  courses: PublicCourseDTO[];
}

// Strict Indian 10-digit mobile number (allows optional +91 prefix, spaces, or dashes)
const indianMobileRegex = /^(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;

export const publicEnquirySchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
    phone: z
      .string()
      .trim()
      .refine((v) => indianMobileRegex.test(v.replace(/\s+/g, ' ').trim()), {
        message: 'Enter a valid 10-digit Indian mobile number (starting with 6–9).',
      }),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Enter a valid email address.')
      .max(254)
      .optional()
      .or(z.literal('')),
    interestedCourseCode: z.string().trim().min(1).max(40).optional().or(z.literal('')),
    preferredContactTime: z.string().trim().max(80).optional().or(z.literal('')),
    message: z.string().trim().max(1000).optional().or(z.literal('')),
    consentGiven: z.literal(true, {
      error: 'Please confirm that FirstGear may contact you regarding this enquiry.',
    }),
    /** Invisible anti-spam honeypot field — legitimate browsers always leave it empty. */
    website: z.string().max(200).optional(),
  })
  .strict();

export type PublicEnquiryInput = z.infer<typeof publicEnquirySchema>;
