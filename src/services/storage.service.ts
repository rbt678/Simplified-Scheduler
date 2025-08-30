import { Injectable, signal, computed, effect } from '@angular/core';
import { AppData, Employee, Period, Schedule, ScheduleEntry, ScheduleType, Rule, RecurringAssignment, LeavePeriod } from '../models/app-data.model';

const DEFAULT_DATA: AppData = {
  employees: [
    { id: 'emp1', name: 'Alice Souza', color: '#A7F3D0', textColor: '#047857' },
    { id: 'emp2', name: 'Beto Silva', color: '#BAE6FD', textColor: '#0369A1' },
    { id: 'emp3', name: 'Carlos Pereira', color: '#E9D5FF', textColor: '#6B21A8' },
  ],
  periods: [
    { id: 'p1', name: 'Manhã' },
    { id: 'p2', name: 'Tarde' },
    { id: 'p3', name: 'Noite' },
  ],
  schedule: {},
  rules: [
    { id: 'rule1', type: 'MIN_WEEKLY_DAY_OFF', description: 'Exigir pelo menos uma folga por semana', value: 1, enabled: true },
  ],
  recurringAssignments: [],
  leavePeriods: [],
};

@Injectable({
  providedIn: 'root',
})
export class StorageService {
  private readonly storageKey = 'simplifiedSchedulerData';
  private readonly colorPairs = [
    { bg: '#A7F3D0', text: '#047857' }, // green
    { bg: '#BAE6FD', text: '#0369A1' }, // sky
    { bg: '#E9D5FF', text: '#6B21A8' }, // purple
    { bg: '#FEF08A', text: '#854D0E' }, // yellow
    { bg: '#FECDD3', text: '#9F1239' }, // rose
    { bg: '#FBCFE8', text: '#9D2667' }, // pink
    { bg: '#DDD6FE', text: '#5B21B6' }, // violet
    { bg: '#D1FAE5', text: '#065F46' }, // emerald
  ];
  
  private data = signal<AppData>(this.loadData());

  employees = computed(() => this.data().employees);
  periods = computed(() => this.data().periods);
  schedule = computed(() => this.data().schedule);
  rules = computed(() => this.data().rules);
  recurringAssignments = computed(() => this.data().recurringAssignments);
  leavePeriods = computed(() => this.data().leavePeriods);

  constructor() {
    effect(() => {
      this.saveData(this.data());
    });
  }

  private loadData(): AppData {
    try {
      const storedData = localStorage.getItem(this.storageKey);
      if (storedData) {
        const parsed = JSON.parse(storedData);
        if (!parsed.rules) {
          parsed.rules = DEFAULT_DATA.rules;
        }
        if (!parsed.recurringAssignments) {
          parsed.recurringAssignments = DEFAULT_DATA.recurringAssignments;
        }
         if (!parsed.leavePeriods) {
          parsed.leavePeriods = DEFAULT_DATA.leavePeriods;
        }
        // Basic migration for startDate
        if (parsed.recurringAssignments && parsed.recurringAssignments.some((ra: RecurringAssignment) => !ra.startDate)) {
            parsed.recurringAssignments.forEach((ra: RecurringAssignment) => {
                if (!ra.startDate) {
                    ra.startDate = this.formatDateKey(new Date());
                }
            });
        }
        // Migration to add colors to existing employees
        if (parsed.employees && parsed.employees.some((e: Employee) => !e.color)) {
            parsed.employees.forEach((e: Employee, index: number) => {
                if (!e.color) {
                    const colorPair = this.colorPairs[index % this.colorPairs.length];
                    e.color = colorPair.bg;
                    e.textColor = colorPair.text;
                }
            });
        }
        // Migration to remove colors from periods
        if (parsed.periods && parsed.periods.some((p: any) => p.color)) {
            parsed.periods.forEach((p: any) => {
                delete p.color;
                delete p.textColor;
            });
        }
        return parsed;
      }
      return DEFAULT_DATA;
    } catch (e) {
      return DEFAULT_DATA;
    }
  }

  private saveData(data: AppData) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch (e) {
      // Silently fail
    }
  }

  // Employee Management
  addEmployee(name: string) {
    if (!name.trim()) return;
    const currentCount = this.data().employees.length;
    const colorPair = this.colorPairs[currentCount % this.colorPairs.length];
    const newEmployee: Employee = { 
      id: crypto.randomUUID(), 
      name,
      color: colorPair.bg,
      textColor: colorPair.text
    };
    this.data.update(d => ({ ...d, employees: [...d.employees, newEmployee] }));
  }

  updateEmployee(updatedEmployee: Employee) {
    this.data.update(d => ({
      ...d,
      employees: d.employees.map(e => e.id === updatedEmployee.id ? updatedEmployee : e)
    }));
  }

  deleteEmployee(id: string) {
    this.data.update(d => ({
      ...d,
      employees: d.employees.filter(e => e.id !== id),
      schedule: this.removeEmployeeAssignments(d.schedule, id),
      recurringAssignments: d.recurringAssignments.filter(ra => ra.employeeId !== id),
      leavePeriods: d.leavePeriods.filter(lp => lp.employeeId !== id),
    }));
  }
  
  // Period Management
  addPeriod(name: string) {
    if (!name.trim()) return;
    const newPeriod: Period = { id: crypto.randomUUID(), name };
    this.data.update(d => ({ ...d, periods: [...d.periods, newPeriod] }));
  }

  deletePeriod(id: string) {
    this.data.update(d => ({
       ...d,
       periods: d.periods.filter(p => p.id !== id),
       schedule: this.removePeriodAssignments(d.schedule, id),
       recurringAssignments: d.recurringAssignments.filter(ra => ra.periodId !== id),
    }));
  }
  
  // Schedule Management - Replaced with chain-based logic
  // assignSchedule is now effectively addRecurringAssignment

  // This removes an entry and handles chain logic
  deleteScheduleEntry(assignmentId: string, dateKey: string) {
      this.data.update(d => {
          const schedule = { ...d.schedule };
          const entry = schedule[dateKey]?.find(e => e.assignmentId === assignmentId);
          
          if (!entry) {
            return d;
          }

          if (!entry.recurringAssignmentId) { // Not part of a chain
            if(schedule[dateKey]) {
                schedule[dateKey] = schedule[dateKey].filter(e => e.assignmentId !== assignmentId);
                 if (schedule[dateKey].length === 0) {
                    delete schedule[dateKey];
                }
            }
            return { ...d, schedule };
          }
          
          const ra = d.recurringAssignments.find(r => r.id === entry.recurringAssignmentId);
          if (!ra) {
            return d;
          }

          // If deleting the head of the chain, delete the whole thing
          if (ra.startDate === dateKey) {
              return this.deleteRecurringAssignmentAndEntries(ra.id, d);
          } else { // If deleting in the middle, end the chain there
              const newRecurringAssignments = d.recurringAssignments.map(r => {
                  if (r.id === ra.id) {
                      const endDate = this.parseDateKey(dateKey);
                      endDate.setDate(endDate.getDate() - 1);
                      const updatedRA = { ...r, endDate: this.formatDateKey(endDate) };
                      return updatedRA;
                  }
                  return r;
              });

              // We need to re-evaluate the schedule based on the new end date
              const updatedData = { ...d, recurringAssignments: newRecurringAssignments };
              return this.rebuildSchedule(updatedData);
          }
      });
  }

  // Recurring Assignments
  addRecurringAssignment(employeeId: string, type: ScheduleType, dayOfWeek: number, startDate: string, periodId?: string, endDate?: string) {
    this.data.update(d => {
      const firstCollisionDate = this.findFirstCollisionDate(
          employeeId,
          dayOfWeek,
          startDate,
          endDate,
          d.schedule
      );

      let finalEndDate = endDate;

      if (firstCollisionDate) {
          let firstOccurrenceDate = this.parseDateKey(startDate);
          const dayDiff = (dayOfWeek - firstOccurrenceDate.getDay() + 7) % 7;
          firstOccurrenceDate.setDate(firstOccurrenceDate.getDate() + dayDiff);
          
          if (this.formatDateKey(firstCollisionDate) <= this.formatDateKey(firstOccurrenceDate)) {
              return d;
          }

          const newEndDate = new Date(firstCollisionDate.getTime());
          newEndDate.setDate(newEndDate.getDate() - 7);
          finalEndDate = this.formatDateKey(newEndDate);
      }
      
      const newRecurring: RecurringAssignment = {
        id: crypto.randomUUID(),
        employeeId,
        type,
        dayOfWeek,
        startDate,
        periodId,
        endDate: finalEndDate
      };

      const dataWithNewRA = { ...d, recurringAssignments: [...d.recurringAssignments, newRecurring] };
      return this.populateFromRecurringRule(newRecurring, dataWithNewRA);
    });
  }
  
  updateRecurringAssignment(updatedRA: RecurringAssignment) {
    this.data.update(d => {
      const updatedRAs = d.recurringAssignments.map(ra => ra.id === updatedRA.id ? updatedRA : ra);
      const dataWithUpdatedRA = { ...d, recurringAssignments: updatedRAs };
      return this.rebuildSchedule(dataWithUpdatedRA);
    });
  }

  mergeRecurringAssignments(draggedRAId: string, targetRAId: string) {
    this.data.update(d => {
      const draggedRA = d.recurringAssignments.find(ra => ra.id === draggedRAId);
      const targetRA = d.recurringAssignments.find(ra => ra.id === targetRAId);

      if (!draggedRA || !targetRA || draggedRAId === targetRAId) {
        return d;
      }

      // --- 1. Determine date boundaries of dragged & target RAs to find victims ---
      const draggedStartDate = this.parseDateKey(draggedRA.startDate);
      const targetStartDate = this.parseDateKey(targetRA.startDate);
      const earliestOverallStartDate = draggedStartDate < targetStartDate ? draggedStartDate : targetStartDate;

      let latestOverallEndDate: Date | null = null;
      if (!draggedRA.endDate || !targetRA.endDate) {
        latestOverallEndDate = null; // If either is perpetual, the temporary merged range is perpetual
      } else {
        const draggedEndDate = this.parseDateKey(draggedRA.endDate);
        const targetEndDate = this.parseDateKey(targetRA.endDate);
        latestOverallEndDate = draggedEndDate > targetEndDate ? draggedEndDate : targetEndDate;
      }
      
      // --- 2. Identify and collect victim chains that will be "swallowed" ---
      const victimRAs: RecurringAssignment[] = [];
      d.recurringAssignments
        .filter(ra =>
          ra.employeeId === targetRA.employeeId &&
          ra.id !== draggedRAId &&
          ra.id !== targetRAId
        )
        .forEach(otherRA => {
          const otherStart = this.parseDateKey(otherRA.startDate);
          if (otherStart >= earliestOverallStartDate) {
            if (latestOverallEndDate) { // If merged range is finite
              const otherEnd = otherRA.endDate ? this.parseDateKey(otherRA.endDate) : null;
              if (otherEnd && otherEnd <= latestOverallEndDate) {
                victimRAs.push(otherRA);
              }
            } else { // If merged range is perpetual, swallow any chain that starts after it.
              victimRAs.push(otherRA);
            }
          }
        });
      
      const victimIds = new Set(victimRAs.map(r => r.id));

      // --- 3. Calculate total occurrence count from all involved chains ---
      const allChainsToMerge = [draggedRA, targetRA, ...victimRAs];
      let totalCount: number | null = 0;

      for (const chain of allChainsToMerge) {
          const count = this.getOccurrenceCount(chain);
          if (count === null || totalCount === null) {
              totalCount = null; // If any chain is perpetual, the result is perpetual
              break;
          }
          totalCount += count;
      }
      

      // --- 4. Calculate the new end date based on the total occurrence count ---
      let newRuleEndDateString: string | undefined;
      const newRuleStartDateString = this.formatDateKey(earliestOverallStartDate);

      if (totalCount !== null) { // If the merged chain is finite
        let newRuleEndDate = this.parseDateKey(newRuleStartDateString);
        
        // Find the first occurrence date for the new rule (based on target's day of week)
        const dayDiff = (targetRA.dayOfWeek - newRuleEndDate.getDay() + 7) % 7;
        newRuleEndDate.setDate(newRuleEndDate.getDate() + dayDiff);
        
        // Add the remaining occurrences
        if (totalCount > 0) {
            newRuleEndDate.setDate(newRuleEndDate.getDate() + (totalCount - 1) * 7);
        }
        
        newRuleEndDateString = this.formatDateKey(newRuleEndDate);
      } else {
        newRuleEndDateString = undefined; // Merged chain is perpetual
      }

      // --- 5. Create the final merged recurring assignment ---
      const mergedRA: RecurringAssignment = {
        ...targetRA,
        startDate: newRuleStartDateString,
        endDate: newRuleEndDateString,
      };

      // --- 6. Create the new list of assignments ---
      const finalRecurringAssignments = d.recurringAssignments
        .filter(ra => ra.id !== draggedRAId && !victimIds.has(ra.id))
        .map(ra => ra.id === targetRAId ? mergedRA : ra);
      
      const dataWithMergedRAs = { ...d, recurringAssignments: finalRecurringAssignments };
      return this.rebuildSchedule(dataWithMergedRAs);
    });
  }
  
  handleMoveOrSplitDrop(draggedAssignmentId: string, originalDateKey: string, dropDateKey: string, dropPeriodId: string | null) {
      this.data.update(d => {
          const originalEntry = d.schedule[originalDateKey]?.find(e => e.assignmentId === draggedAssignmentId);
          if (!originalEntry || !originalEntry.recurringAssignmentId) {
            return d;
          }

          const ra = d.recurringAssignments.find(r => r.id === originalEntry.recurringAssignmentId);
          if (!ra) {
            return d;
          }

          const dropDate = this.parseDateKey(dropDateKey);
          const newDayOfWeek = dropDate.getDay();

          const recurringAssignments = d.recurringAssignments;

          // Case A: Moving the head of the chain
          if (ra.startDate === originalDateKey) {
              let newEndDateString: string | undefined = undefined;
              const occurrenceCount = this.getOccurrenceCount(ra);
          
              if (occurrenceCount !== null) { // Finite chain
                  let newEndDate = this.parseDateKey(dropDateKey);
                  // The first occurrence IS the drop date. The subsequent ones are every 7 days.
                  // We need to add (count - 1) weeks.
                  if (occurrenceCount > 0) {
                      newEndDate.setDate(newEndDate.getDate() + (occurrenceCount - 1) * 7);
                  }
                  
                  newEndDateString = this.formatDateKey(newEndDate);
              } else {
                  newEndDateString = undefined;
              }

              const updatedRA: RecurringAssignment = { 
                ...ra, 
                startDate: dropDateKey, 
                dayOfWeek: newDayOfWeek, 
                periodId: dropPeriodId ?? ra.periodId,
                endDate: newEndDateString
              };

              const finalRecurringAssignments = recurringAssignments.map(r => r.id === ra.id ? updatedRA : r);
              const dataWithUpdatedRA = { ...d, recurringAssignments: finalRecurringAssignments };
              return this.rebuildSchedule(dataWithUpdatedRA);
          } 
          // Case B: Splitting the chain
          else {
              // 1. End the old recurring assignment the week before the split point
              const oldRAEndDate = this.parseDateKey(originalDateKey);
              oldRAEndDate.setDate(oldRAEndDate.getDate() - 7);
              const updatedOldRA = { ...ra, endDate: this.formatDateKey(oldRAEndDate) };

              // 2. Create a new recurring assignment for the new chain.
              let newRAEndDateString: string | undefined;
              const remainingOccurrences = this.getRemainingOccurrenceCount(ra, originalDateKey);
          
              if (remainingOccurrences !== null) { // Finite chain
                  let newRAEndDate = this.parseDateKey(dropDateKey);
                  if (remainingOccurrences > 0) {
                      newRAEndDate.setDate(newRAEndDate.getDate() + (remainingOccurrences - 1) * 7);
                  }
                  newRAEndDateString = this.formatDateKey(newRAEndDate);
              } else {
                  newRAEndDateString = undefined;
              }
              
              const newRA: RecurringAssignment = {
                  id: crypto.randomUUID(),
                  employeeId: ra.employeeId,
                  type: ra.type,
                  dayOfWeek: newDayOfWeek,
                  startDate: dropDateKey,
                  periodId: dropPeriodId ?? ra.periodId,
                  endDate: newRAEndDateString
              };
              
              const finalRecurringAssignments = [...recurringAssignments.filter(r => r.id !== ra.id), updatedOldRA, newRA];
              const dataWithNewRAs = { ...d, recurringAssignments: finalRecurringAssignments };
              return this.rebuildSchedule(dataWithNewRAs);
          }
      });
  }

  deleteRecurringAssignment(id: string) {
    this.data.update(d => this.deleteRecurringAssignmentAndEntries(id, d));
  }

  // Leave Period Management
  addLeavePeriod(employeeId: string, startDate: string, endDate: string, reason: string) {
    if (!reason.trim() || !startDate || !endDate || startDate > endDate) return;
    const newLeavePeriod: LeavePeriod = { id: crypto.randomUUID(), employeeId, startDate, endDate, reason };
    this.data.update(d => ({ ...d, leavePeriods: [...d.leavePeriods, newLeavePeriod] }));
  }

  deleteLeavePeriod(id: string) {
    this.data.update(d => ({
      ...d,
      leavePeriods: d.leavePeriods.filter(lp => lp.id !== id),
    }));
  }


  private deleteRecurringAssignmentAndEntries(id: string, data: AppData): AppData {
      const newRecurringAssignments = data.recurringAssignments.filter(ra => ra.id !== id);
      
      const newSchedule = { ...data.schedule };

      for (const dateKey in newSchedule) {
        const updatedEntries = newSchedule[dateKey].filter(entry => entry.recurringAssignmentId !== id);
        if (updatedEntries.length > 0) {
          newSchedule[dateKey] = updatedEntries;
        } else {
          delete newSchedule[dateKey];
        }
      }
      return { ...data, recurringAssignments: newRecurringAssignments, schedule: newSchedule };
  }

  private rebuildSchedule(data: AppData): AppData {
      let newSchedule: Schedule = {};
      data.recurringAssignments.forEach(ra => {
          newSchedule = this.populateFromRecurringRule({ ...ra }, { ...data, schedule: newSchedule }).schedule;
      });

      return { ...data, schedule: newSchedule };
  }
  
  private populateFromRecurringRule(ra: RecurringAssignment, data: AppData): AppData {
      let newSchedule = { ...data.schedule };
      
      const loopEndDate = new Date();
      loopEndDate.setFullYear(loopEndDate.getFullYear() + 2);

      let recurrenceEndDate: Date | null = null;
      if (ra.endDate) {
          recurrenceEndDate = this.parseDateKey(ra.endDate);
          recurrenceEndDate.setHours(23, 59, 59);
      }

      let currentDate = this.parseDateKey(ra.startDate);
      const dayDiff = (ra.dayOfWeek - currentDate.getDay() + 7) % 7;
      currentDate.setDate(currentDate.getDate() + dayDiff);

      while (currentDate <= loopEndDate) {
          if (recurrenceEndDate && currentDate > recurrenceEndDate) {
              break;
          }

          const dateKey = this.formatDateKey(currentDate);
          const newEntry: ScheduleEntry = {
              assignmentId: crypto.randomUUID(),
              employeeId: ra.employeeId,
              type: ra.type,
              periodId: ra.periodId,
              recurringAssignmentId: ra.id
          };

          const daySchedule = newSchedule[dateKey] ? [...newSchedule[dateKey]] : [];
          const existingIndex = daySchedule.findIndex(entry => entry.employeeId === ra.employeeId);
          
          if (existingIndex > -1) {
              const existingEntry = daySchedule[existingIndex];
              const existingRA = data.recurringAssignments.find(r => r.id === existingEntry.recurringAssignmentId);
              
              if (!existingRA || this.parseDateKey(ra.startDate) >= this.parseDateKey(existingRA.startDate)) {
                daySchedule[existingIndex] = newEntry;
              }
          } else {
              daySchedule.push(newEntry);
          }
          newSchedule[dateKey] = daySchedule;
          
          currentDate.setDate(currentDate.getDate() + 7);
      }
      
      return { ...data, schedule: newSchedule };
  }
  
  private removeEmployeeAssignments(schedule: Schedule, employeeId: string): Schedule {
    const newSchedule = { ...schedule };
    for (const dateKey in newSchedule) {
      newSchedule[dateKey] = newSchedule[dateKey].filter(entry => entry.employeeId !== employeeId);
      if (newSchedule[dateKey].length === 0) {
        delete newSchedule[dateKey];
      }
    }
    return newSchedule;
  }

  private removePeriodAssignments(schedule: Schedule, periodId: string): Schedule {
    const newSchedule = { ...schedule };
    for (const dateKey in newSchedule) {
      newSchedule[dateKey] = newSchedule[dateKey].filter(entry => entry.periodId !== periodId);
      if (newSchedule[dateKey].length === 0) {
        delete newSchedule[dateKey];
      }
    }
    return newSchedule;
  }
  
  private getOccurrenceCount(ra: RecurringAssignment): number | null {
    if (!ra.endDate) {
        return null; // Represents infinity
    }
    const startDate = this.parseDateKey(ra.startDate);
    const endDate = this.parseDateKey(ra.endDate);
    
    let count = 0;
    let currentDate = new Date(startDate.getTime());

    // Find the first occurrence on or after startDate
    const dayDiff = (ra.dayOfWeek - currentDate.getDay() + 7) % 7;
    currentDate.setDate(currentDate.getDate() + dayDiff);

    if (currentDate > endDate) {
      return 0;
    }

    while (currentDate <= endDate) {
        count++;
        currentDate.setDate(currentDate.getDate() + 7);
    }
    return count;
  }

  private getRemainingOccurrenceCount(ra: RecurringAssignment, fromDateKey: string): number | null {
      if (!ra.endDate) {
          return null; // Represents infinity
      }
      
      const fromDate = this.parseDateKey(fromDateKey);
      const endDate = this.parseDateKey(ra.endDate);
      
      let count = 0;
      // fromDate is a valid occurrence date.
      let currentDate = new Date(fromDate.getTime());

      while (currentDate <= endDate) {
          count++;
          currentDate.setDate(currentDate.getDate() + 7);
      }
      return count;
  }

  private findFirstCollisionDate(
    employeeId: string,
    dayOfWeek: number,
    startDate: string,
    endDate: string | undefined,
    schedule: Schedule
  ): Date | null {
    const loopEndDate = new Date();
    loopEndDate.setFullYear(loopEndDate.getFullYear() + 2); // 2-year lookahead

    let recurrenceEndDate: Date | null = null;
    if (endDate) {
        recurrenceEndDate = this.parseDateKey(endDate);
        recurrenceEndDate.setHours(23, 59, 59);
    }

    let currentDate = this.parseDateKey(startDate);
    // Find first occurrence date
    const dayDiff = (dayOfWeek - currentDate.getDay() + 7) % 7;
    currentDate.setDate(currentDate.getDate() + dayDiff);

    while (currentDate <= loopEndDate) {
        if (recurrenceEndDate && currentDate > recurrenceEndDate) {
            break; 
        }

        const dateKey = this.formatDateKey(currentDate);
        
        if (schedule[dateKey]) {
            const hasConflict = schedule[dateKey].some(entry => entry.employeeId === employeeId);
            if (hasConflict) {
                return currentDate;
            }
        }
        currentDate.setDate(currentDate.getDate() + 7);
    }
    return null;
  }

  // Rules Management
  updateRule(ruleId: string, enabled: boolean) {
    this.data.update(d => ({
        ...d,
        rules: d.rules.map(r => r.id === ruleId ? { ...r, enabled } : r)
    }));
  }

  /**
   * Parses a 'YYYY-MM-DD' string into a Date object in the local timezone.
   * This is crucial to avoid UTC-based off-by-one-day errors.
   */
  private parseDateKey(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private formatDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}