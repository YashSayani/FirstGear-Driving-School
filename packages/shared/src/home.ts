import type { LessonDTO } from './phase3.js';
import type { LessonRecordDTO } from './phase4.js';

export interface HomeSessionBalanceDTO {
  entitlementType: string;
  purchased: number;
  consumed: number;
  available: number;
}

export interface LearnerHomeDTO {
  enrolled: boolean;
  learner: {
    id: string;
    learnerCode: string;
    fullName: string;
  } | null;
  nextLesson: LessonDTO | null;
  enrolmentCount: number;
  balances: HomeSessionBalanceDTO[];
  pendingDocumentsCount: number;
  rejectedDocumentsCount: number;
  outstandingBalancePaise: number;
  licenceStatus: string | null;
  licenceExpiryDate: string | null;
  licenceStepIndex: number; // 0..5
  canSelfBook: boolean;
}

export interface ParentLinkedChildDTO {
  learnerId: string;
  learnerCode: string;
  fullName: string;
  relationship: string;
  canViewSchedule: boolean;
  canViewProgress: boolean;
  canViewPayments: boolean;
}

export interface ParentHomeDTO {
  status: 'OK' | 'NO_ACTIVE_LINK';
  children: ParentLinkedChildDTO[];
  selectedChild: ParentLinkedChildDTO | null;
  nextLesson: LessonDTO | null;
  attendance: {
    completed: number;
    noShow: number;
    disrupted: number;
    recorded: number;
  } | null;
  recentProgress: LessonRecordDTO[];
  sessionBalances: HomeSessionBalanceDTO[];
  payments: {
    billedPaise: number;
    paidPaise: number;
    outstandingPaise: number;
  } | null;
}

export interface InstructorHomeDTO {
  todayDateIst: string;
  instructorFound: boolean;
  nextLesson: (LessonDTO & { lastPracticeNotes: string | null }) | null;
  todayLessons: LessonDTO[];
}

export interface FrontDeskHomeDTO {
  todayDateIst: string;
  todayLessons: LessonDTO[];
  followUpsDueCount: number;
  followUpsDue: Array<{
    id: string;
    fullName: string;
    phone: string;
    status: string;
    followUpDate: string | null;
  }>;
  pendingDocumentsCount: number;
  paymentsDueCount: number;
  paymentsDueAmountPaise: number;
  unassignedLessonsCount: number;
  disruptedPendingReviewCount: number;
}
