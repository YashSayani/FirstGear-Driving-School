import type { PublicCourseDTO } from '@firstgear/shared';

/**
 * Centrally configurable public-site content for FirstGear Driving School.
 * Strictly contains verified project information — no invented phone numbers,
 * email addresses, founding years, certifications, awards, or guaranteed-pass claims.
 */

export const PUBLIC_SITE_DEFAULTS = {
  brandName: 'FirstGear',
  branchName: 'FirstGear Pune Main',
  cityRegion: 'Pune, Maharashtra',
  operatingHours: {
    start: '06:00',
    end: '20:00',
    timezone: 'Asia/Kolkata',
  },
  // Verified baseline from FirstGear_Driving_School_PRD.md §5 & seed.ts (used only if API is unreachable)
  fallbackCourses: [
    {
      code: 'TWO-WHEELER',
      name: 'Two-Wheeler',
      description: '10 scooter riding lessons of 30 minutes and a road-signs class.',
      vehicleCategory: 'TWO_WHEELER',
      basePricePaise: 350000,
      lessonDurationMinutes: 30,
    },
    {
      code: 'CAR-LEARNER',
      name: 'Car Learner',
      description:
        '20 dual-control car lessons (45 min), home pick-up, theory classes, and 4 simulator sessions.',
      vehicleCategory: 'CAR',
      basePricePaise: 750000,
      lessonDurationMinutes: 45,
    },
    {
      code: 'CAR-LICENCE',
      name: 'Car + Licence',
      description:
        'Everything in Car Learner plus licence form help, RTO test booking, and school car on test day.',
      vehicleCategory: 'CAR',
      basePricePaise: 1050000,
      lessonDurationMinutes: 45,
    },
    {
      code: 'REFRESHER',
      name: 'Refresher',
      description: 'One-hour lesson for an existing licence holder (per lesson).',
      vehicleCategory: 'CAR',
      basePricePaise: 70000,
      lessonDurationMinutes: 60,
    },
  ] satisfies PublicCourseDTO[],
};

export const PUBLIC_FEATURES = [
  {
    id: 'structured-courses',
    title: 'Structured Driving Courses',
    description:
      'Clear course tracks for two-wheeler riders, first-time car learners, licence assistance, and refresher practice.',
  },
  {
    id: 'instructor-led',
    title: 'Instructor-Led Guidance',
    description:
      'Practical lessons delivered by qualified instructors with session-by-session topics and progress feedback.',
  },
  {
    id: 'two-and-four',
    title: 'Two-Wheeler & Four-Wheeler Options',
    description:
      'Separate training tracks covering scooter riding as well as dual-control car driving.',
  },
  {
    id: 'organized-scheduling',
    title: 'Organized Lesson Scheduling',
    description:
      'Conflict-free booking across configured morning and evening operating hours (IST) with clear reminders.',
  },
  {
    id: 'learner-focused',
    title: 'Learner-Focused Experience',
    description:
      'Track your booked lessons, session balance, theory practice, and progress updates in one place after enrolment.',
  },
  {
    id: 'admin-support',
    title: 'Dedicated Front-Desk Support',
    description:
      'Enquiry follow-ups, document verification, transparent receipts, and RTO milestone tracking for eligible plans.',
  },
] as const;

export const PUBLIC_STEPS = [
  {
    step: '01',
    title: 'Explore Courses',
    description: 'Review the available two-wheeler, car learner, licence-assistance, and refresher options.',
  },
  {
    step: '02',
    title: 'Submit an Enquiry',
    description: 'Share your name, mobile number, preferred course, and convenient time to talk.',
  },
  {
    step: '03',
    title: 'Connect With FirstGear',
    description: 'Our front-desk team reaches out to confirm availability, documents, and next steps.',
  },
  {
    step: '04',
    title: 'Begin Your Learning Journey',
    description: 'Complete enrolment and schedule your practical lessons once confirmed by the school.',
  },
] as const;

export const PUBLIC_FAQS = [
  {
    id: 'faq-courses',
    question: 'Which courses are available?',
    answer:
      'FirstGear offers four configured courses: Two-Wheeler, Car Learner, Car + Licence, and Refresher. Pricing and lesson durations shown on this page reflect the active school configuration.',
  },
  {
    id: 'faq-categories',
    question: 'Can I enquire about both two-wheeler and four-wheeler lessons?',
    answer:
      'Yes. We offer dedicated training for both two-wheelers (scooters) and four-wheelers (cars). Select your preferred course in the enquiry form below or mention it in your message.',
  },
  {
    id: 'faq-register',
    question: 'How can I register for a course?',
    answer:
      'Submit an enquiry using the form on this page. Our front-desk team will contact you to confirm course selection, required documents, payment details, and enrolment.',
  },
  {
    id: 'faq-schedule',
    question: 'How are lessons scheduled?',
    answer:
      'Lessons are scheduled within configured school operating hours (currently 6:00 AM–8:00 PM IST). Availability is checked against instructor shifts, vehicle readiness, and school holidays so bookings never overlap.',
  },
  {
    id: 'faq-reschedule',
    question: 'Can I cancel or reschedule a lesson?',
    answer:
      'Cancelling 3 hours or more before a lesson uses zero sessions; cancelling later uses one session. Rescheduling requests are handled by the front desk subject to slot availability. Policies on late rescheduling remain under review by school management.',
  },
  {
    id: 'faq-documents',
    question: 'What documents are required?',
    answer:
      'Exact document requirements depend on your chosen course and learner-licence status. Our team will share the checklist (such as identity proof, address proof, and photographs where applicable) when confirming your enrolment.',
  },
  {
    id: 'faq-contact',
    question: 'How do I contact the driving school?',
    answer:
      'Use the enquiry form on this page with your mobile number and preferred contact time. Direct branch phone numbers and email addresses are not published here until finalized by the school owner.',
  },
] as const;

export function formatOperatingHour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? '0');
  const m = Number(mStr ?? '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}:00 ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}
