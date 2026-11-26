export enum Role {
  Worker = 'worker',
  Reviewer = 'reviewer',
  Admin = 'admin',
}

export enum UserStatus {
  Active = 'active',
  Suspended = 'suspended',
}

export enum ProjectType {
  Rating = 'rating',
  Comparison = 'comparison',
  Classification = 'classification',
}

export enum ProjectStatus {
  Draft = 'draft',
  Active = 'active',
  Paused = 'paused',
}

export enum TaskStatus {
  Open = 'open',
  InReview = 'in_review',
  Done = 'done',
}

export enum SubmissionStatus {
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
}

export enum LedgerType {
  TaskEarning = 'task_earning',
  Payout = 'payout',
  PayoutReversal = 'payout_reversal',
  Adjustment = 'adjustment',
}

export enum PayoutStatus {
  Pending = 'pending',
  Paid = 'paid',
  Rejected = 'rejected',
}
