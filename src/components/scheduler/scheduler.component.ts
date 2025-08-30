import { Component, ChangeDetectionStrategy, inject, signal, computed, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageService } from '../../services/storage.service';
import { Employee, Period, ScheduleEntry, ScheduleType, RecurringAssignment } from '../../models/app-data.model';

interface CalendarDay {
  date: Date;
  isCurrentMonth: boolean;
}

type ViewCategory = { type: 'WORK', id: string, name: string };

@Component({
  selector: 'app-scheduler',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './scheduler.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchedulerComponent {
  storageService = inject(StorageService);
  employees = this.storageService.employees;
  periods = this.storageService.periods;
  schedule = this.storageService.schedule;
  leavePeriods = this.storageService.leavePeriods;

  manageEmployeeSchedule = output<{ message: string, onConfirm: () => void, employee: Employee }>();
  requestConfirmation = output<{ message: string, onConfirm: () => void }>();

  currentDate = signal(new Date());
  
  // State for the assignment modal
  selectedDate = signal<Date | null>(null);
  selectedEmployeeId = signal<string | null>(null);
  selectedCategory = signal<ViewCategory | null>(null);
  
  isAssignmentModalOpen = computed(() => !!this.selectedDate() && !!this.selectedCategory());

  // Drag and Drop state
  draggedData = signal<{ assignment: ScheduleEntry, originalDate: Date } | null>(null);
  dropZone = signal<{ date: Date, category: ViewCategory } | null>(null);
  mergeTarget = signal<ScheduleEntry | null>(null);
  isDropBlocked = signal<boolean>(false);
  draggedChainPreviews = signal<{ date: Date; isConflict: boolean }[]>([]);

  viewCategories = computed<ViewCategory[]>(() => {
    return this.periods().map(p => ({ type: 'WORK' as const, id: p.id, name: p.name }));
  });

  monthDays = computed<CalendarDay[]>(() => {
    const date = this.currentDate();
    const year = date.getFullYear();
    const month = date.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const days: CalendarDay[] = [];
    const startDayOfWeek = firstDayOfMonth.getDay(); 
    
    // Days from previous month
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
        days.push({ date: new Date(year, month - 1, prevMonthLastDay - i), isCurrentMonth: false });
    }

    // Days of current month
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
        days.push({ date: new Date(year, month, i), isCurrentMonth: true });
    }

    // Days from next month to fill the grid
    const endDayOfWeek = lastDayOfMonth.getDay();
    if(endDayOfWeek < 6) { 
      for (let i = 1; i <= 6 - endDayOfWeek; i++) {
          days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
      }
    }

    return days;
  });

  weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  getEmployee = (id: string): Employee | undefined => this.employees().find(e => e.id === id);
  getPeriod = (id: string): Period | undefined => this.periods().find(p => p.id === id);

  getScheduleForDay(date: Date, category: ViewCategory): ScheduleEntry[] {
    const dateKey = this.formatDateKey(date);
    const daySchedule = this.schedule()[dateKey] || [];
    return daySchedule.filter(e => e.type === 'WORK' && e.periodId === category.id);
  }

  previousMonth = () => this.currentDate.update(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  nextMonth = () => this.currentDate.update(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  goToToday = () => this.currentDate.set(new Date());

  isToday(date: Date): boolean {
    const today = new Date();
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear();
  }

  openAssignmentModal = (day: CalendarDay, category: ViewCategory) => {
    if (!day.isCurrentMonth) return;
    this.selectedDate.set(day.date);
    this.selectedCategory.set(category);
    this.selectedEmployeeId.set(null);
  }

  closeAssignmentModal = () => {
    this.selectedDate.set(null);
    this.selectedCategory.set(null);
    this.selectedEmployeeId.set(null);
  }
  
  assignSchedule() {
    const date = this.selectedDate();
    const employeeId = this.selectedEmployeeId();
    const category = this.selectedCategory();
    
    if (date && employeeId && category) {
        const type: ScheduleType = 'WORK';
        const periodId = category.id;

        // Calculate end date 15 days from now
        const startDate = new Date(date);
        const endDate = new Date(startDate);
        endDate.setDate(startDate.getDate() + 15);

        this.storageService.addRecurringAssignment(
            employeeId, 
            type, 
            date.getDay(), 
            this.formatDateKey(startDate), 
            periodId,
            this.formatDateKey(endDate)
        );
        this.closeAssignmentModal();
    }
  }

  removeAssignment(date: Date, assignment: ScheduleEntry) {
     const dateKey = this.formatDateKey(date);
     const ra = this.storageService.recurringAssignments().find(r => r.id === assignment.recurringAssignmentId);
     if (ra && ra.startDate === dateKey) {
       this.requestConfirmation.emit({
         message: 'Isso excluirá toda a série de agendamentos recorrentes. Tem certeza?',
         onConfirm: () => this.storageService.deleteScheduleEntry(assignment.assignmentId, dateKey)
       });
     } else {
       this.requestConfirmation.emit({
         message: 'Isso encerrará esta série de agendamentos recorrentes a partir desta data. Tem certeza?',
         onConfirm: () => this.storageService.deleteScheduleEntry(assignment.assignmentId, dateKey)
       });
     }
  }
  
  formatDateKey = (date: Date): string => `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
  
  private parseDateKey(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  getUnassignedEmployees = (date: Date): Employee[] => {
    const dateKey = this.formatDateKey(date);
    const daySchedule = this.schedule()[dateKey] || [];
    const scheduledIds = new Set(daySchedule.map(s => s.employeeId));
    return this.employees().filter(e => !scheduledIds.has(e.id));
  }

  getEmployeeLeaveReasonForDay(employeeId: string, date: Date): string | undefined {
    const dateKey = this.formatDateKey(date);
    const leave = this.leavePeriods().find(lp =>
        lp.employeeId === employeeId &&
        lp.startDate <= dateKey &&
        lp.endDate >= dateKey
    );
    return leave?.reason;
  }


  private generateProjectedChainDates(
    ra: RecurringAssignment,
    originalDateKey: string,
    dropDate: Date
  ): Date[] {
    const projectedDates: Date[] = [];
    let newChainStartDate: Date;
    let newChainEndDate: Date | null = null;
    const originalDate = this.parseDateKey(originalDateKey);

    if (ra.startDate === originalDateKey) { // Moving head of chain
      newChainStartDate = dropDate;
      if (ra.endDate) {
        const originalStartDate = this.parseDateKey(ra.startDate);
        const originalEndDate = this.parseDateKey(ra.endDate);
        const durationMs = originalEndDate.getTime() - originalStartDate.getTime();
        newChainEndDate = new Date(newChainStartDate.getTime() + durationMs);
      }
    } else { // Splitting chain
      newChainStartDate = dropDate;
      if (ra.endDate) {
        const originalEndDate = this.parseDateKey(ra.endDate);
        const remainingDurationMs = originalEndDate.getTime() - originalDate.getTime();
        newChainEndDate = new Date(newChainStartDate.getTime() + remainingDurationMs);
      }
    }

    const loopLimit = new Date(newChainStartDate);
    loopLimit.setFullYear(loopLimit.getFullYear() + 2);
    let currentDate = new Date(newChainStartDate.getTime());
    const newChainDayOfWeek = dropDate.getDay();

    while (currentDate <= loopLimit) {
      if (newChainEndDate && currentDate > newChainEndDate) break;

      if (currentDate.getDay() === newChainDayOfWeek) {
        projectedDates.push(new Date(currentDate.getTime()));
      }
      currentDate.setDate(currentDate.getDate() + 7);
    }
    return projectedDates;
  }

  private findFirstConflictInChain(
    draggedAssignment: ScheduleEntry,
    originalDate: Date,
    dropDate: Date
  ): Date | null {
    const raId = draggedAssignment.recurringAssignmentId;
    const employeeId = draggedAssignment.employeeId;
    const ra = this.storageService.recurringAssignments().find(r => r.id === raId);

    if (!ra) {
      const dateKey = this.formatDateKey(dropDate);
      const daySchedule = this.schedule()[dateKey] || [];
      const hasConflict = daySchedule.some(entry => entry.employeeId === employeeId);
      return hasConflict ? dropDate : null;
    }
  
    let newChainStartDate: Date;
    let newChainEndDate: Date | null = null;
    const newChainDayOfWeek = dropDate.getDay();
    const originalDateKey = this.formatDateKey(originalDate);
  
    if (ra.startDate === originalDateKey) {
      newChainStartDate = dropDate;
      if (ra.endDate) {
        const originalStartDate = this.parseDateKey(ra.startDate);
        const originalEndDate = this.parseDateKey(ra.endDate);
        const durationMs = originalEndDate.getTime() - originalStartDate.getTime();
        newChainEndDate = new Date(newChainStartDate.getTime() + durationMs);
      }
    } 
    else {
      newChainStartDate = dropDate;
      if (ra.endDate) {
        const originalEndDate = this.parseDateKey(ra.endDate);
        const remainingDurationMs = originalEndDate.getTime() - originalDate.getTime();
        newChainEndDate = new Date(newChainStartDate.getTime() + remainingDurationMs);
      }
    }
  
    const loopLimit = new Date(newChainStartDate);
    loopLimit.setFullYear(loopLimit.getFullYear() + 2); // Prevent infinite loops
    let currentDate = new Date(newChainStartDate.getTime());
  
    while (currentDate <= loopLimit) {
      if (newChainEndDate && currentDate > newChainEndDate) break;
  
      if (currentDate.getDay() === newChainDayOfWeek) {
        const dateKey = this.formatDateKey(currentDate);
        const daySchedule = this.schedule()[dateKey] || [];
        
        const conflictingEntry = daySchedule.find(entry => 
            entry.employeeId === employeeId && 
            entry.recurringAssignmentId !== raId 
        );
  
        if (conflictingEntry) return currentDate;
      }
      currentDate.setDate(currentDate.getDate() + 7);
    }
  
    return null;
  }

  // Drag and Drop Handlers
  onDragStart(event: DragEvent, assignment: ScheduleEntry, originalDate: Date) {
    this.draggedData.set({ assignment, originalDate });
    event.dataTransfer!.effectAllowed = 'move';
    event.dataTransfer!.setData('text/plain', assignment.assignmentId);
  }

  onDragOver(event: DragEvent, day: CalendarDay, category: ViewCategory) {
    event.preventDefault();
    if (!day.isCurrentMonth) return;
    
    const dragged = this.draggedData();
    if (!dragged) return;

    // Set drop zone for visual feedback, reset merge target
    this.dropZone.set({ date: day.date, category });
    this.mergeTarget.set(null);

    const draggedRA = this.storageService.recurringAssignments().find(r => r.id === dragged.assignment.recurringAssignmentId);
    const isDraggedHead = draggedRA && this.formatDateKey(dragged.originalDate) === draggedRA.startDate;

    // Check for potential merge target in the destination cell
    const daySchedule = this.getScheduleForDay(day.date, category);
    const potentialTargetEntry = daySchedule.find(entry => 
        entry.employeeId === dragged.assignment.employeeId && 
        entry.recurringAssignmentId !== dragged.assignment.recurringAssignmentId
    );

    // MERGE CONDITION
    if (isDraggedHead && potentialTargetEntry) {
        this.mergeTarget.set(potentialTargetEntry);
        this.isDropBlocked.set(false); // Merging is not blocked
        this.draggedChainPreviews.set([]);
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        return; // End here for merge case
    }
    
    // --- Continue with existing MOVE/SPLIT logic ---
    const isOriginalDay = this.formatDateKey(day.date) === this.formatDateKey(dragged.originalDate);
    
    if (isOriginalDay) {
        this.isDropBlocked.set(false);
        this.draggedChainPreviews.set([]);
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        return;
    }
    
    const conflictDate = this.findFirstConflictInChain(
        dragged.assignment,
        dragged.originalDate,
        day.date
    );

    const hasConflict = !!conflictDate;
    this.isDropBlocked.set(hasConflict);

    if (draggedRA) {
        const projectedDates = this.generateProjectedChainDates(
            draggedRA,
            this.formatDateKey(dragged.originalDate),
            day.date
        );

        const conflictDateKey = conflictDate ? this.formatDateKey(conflictDate) : null;
        this.draggedChainPreviews.set(projectedDates
            .filter(pDate => this.formatDateKey(pDate) !== this.formatDateKey(day.date))
            .map(d => ({
                date: d,
                isConflict: this.formatDateKey(d) === conflictDateKey,
            }))
        );
    } else {
        this.draggedChainPreviews.set([]);
    }

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = hasConflict ? 'none' : 'move';
    }
  }

  onDragLeave() {
    this.dropZone.set(null);
    this.isDropBlocked.set(false);
    this.draggedChainPreviews.set([]);
    this.mergeTarget.set(null);
  }

  onDrop(event: DragEvent, day: CalendarDay, category: ViewCategory) {
    event.preventDefault();
    const dragged = this.draggedData();
    const mergeTarget = this.mergeTarget();

    // Do not drop if blocked, unless it's a valid merge operation
    if (!dragged || !day.isCurrentMonth || (this.isDropBlocked() && !mergeTarget)) {
      this.clearDragState();
      return;
    }

    // HANDLE MERGE
    if (mergeTarget && dragged.assignment.recurringAssignmentId && mergeTarget.recurringAssignmentId) {
      this.storageService.mergeRecurringAssignments(
        dragged.assignment.recurringAssignmentId, 
        mergeTarget.recurringAssignmentId
      );
      this.clearDragState();
      return;
    }
    
    // HANDLE MOVE/SPLIT
    const dropPeriodId = category.id;
    this.storageService.handleMoveOrSplitDrop(
      dragged.assignment.assignmentId,
      this.formatDateKey(dragged.originalDate),
      this.formatDateKey(day.date),
      dropPeriodId
    );

    this.clearDragState();
  }
  
  isDropZoneActive(day: CalendarDay, categoryId: string): boolean {
    const zone = this.dropZone();
    if (!zone) return false;
    
    return this.formatDateKey(day.date) === this.formatDateKey(zone.date) && categoryId === zone.category.id;
  }
  
  isMergeTargetActive(): boolean {
      return !!this.mergeTarget();
  }

  getDropHint(): string {
    if (this.isMergeTargetActive()) {
        return 'Juntar com esta série';
    }

    const dragged = this.draggedData();
    const zone = this.dropZone();
    if (!dragged || !zone) return '';

    const ra = this.storageService.recurringAssignments().find(r => r.id === dragged.assignment.recurringAssignmentId);
    if (!ra) return 'Mover aqui';

    if (this.formatDateKey(dragged.originalDate) === ra.startDate) {
      return `Mover toda a série para ${this.weekdays[zone.date.getDay()]}s`;
    } else {
      return `Dividir e iniciar nova série aqui`;
    }
  }

  clearDragState() {
    this.draggedData.set(null);
    this.dropZone.set(null);
    this.isDropBlocked.set(false);
    this.draggedChainPreviews.set([]);
    this.mergeTarget.set(null);
  }

  getPreviewInfo(date: Date): { isConflict: boolean } | undefined {
    const dateKey = this.formatDateKey(date);
    return this.draggedChainPreviews().find(p => this.formatDateKey(p.date) === dateKey);
  }

  openEmployeeManager(employee: Employee, assignment: ScheduleEntry) {
     const ra = this.storageService.recurringAssignments().find(r => r.id === assignment.recurringAssignmentId);
     this.manageEmployeeSchedule.emit({
        message: `Você está prestes a gerenciar as recorrências para ${employee.name}.`,
        onConfirm: () => {},
        employee
     });
  }
}