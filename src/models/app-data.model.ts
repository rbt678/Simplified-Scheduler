export interface Employee {
  id: string;
  name: string;
  color: string;
  textColor: string;
}

export interface Period {
  id: string;
  name: string;
}

export interface LeavePeriod {
  id: string;
  employeeId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
}

export type ScheduleType = 'WORK';

export interface ScheduleEntry {
  assignmentId: string;
  employeeId: string;
  type: ScheduleType;
  periodId?: string;
  recurringAssignmentId?: string;
}

export interface RecurringAssignment {
  id: string;
  employeeId: string;
  type: ScheduleType;
  dayOfWeek: number; // 0 = Sunday, 6 = Saturday
  periodId?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export interface Schedule {
  [date: string]: ScheduleEntry[]; // date format: YYYY-MM-DD
}

export interface Rule {
  id: string;
  type: 'MIN_WEEKLY_DAY_OFF';
  description: string;
  value: number;
  enabled: boolean;
}

export interface AppData {
    employees: Employee[];
    periods: Period[];
    schedule: Schedule;
    rules: Rule[];
    recurringAssignments: RecurringAssignment[];
    leavePeriods: LeavePeriod[];
}
