import { Component, ChangeDetectionStrategy, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Employee, LeavePeriod, Period, RecurringAssignment } from '../../models/app-data.model';
import { StorageService } from '../../services/storage.service';

@Component({
  selector: 'app-employee-schedule-manager',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './employee-schedule-manager.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeScheduleManagerComponent {
  storageService = inject(StorageService);
  
  isOpen = input.required<boolean>();
  employee = input<Employee | null>();
  close = output<void>();

  periods = this.storageService.periods;

  // Add Work Form state
  workDayOfWeek = signal(1); // Default to Monday
  workPeriodId = signal<string | undefined>(undefined);
  workEndDate = signal('');
  
  // Add Leave Form state
  leaveReason = signal('Férias');
  leaveStartDate = signal('');
  leaveEndDate = signal('');


  // Edit form state
  editingRA = signal<RecurringAssignment | null>(null);
  editDayOfWeek = signal(0);
  editPeriodId = signal<string | undefined>(undefined);
  editEndDate = signal('');

  employeeRecurringAssignments = computed<RecurringAssignment[]>(() => {
    const emp = this.employee();
    if (!emp) return [];
    return this.storageService.recurringAssignments()
      .filter(ra => ra.employeeId === emp.id)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  });

  employeeLeavePeriods = computed<LeavePeriod[]>(() => {
    const emp = this.employee();
    if (!emp) return [];
    return this.storageService.leavePeriods()
      .filter(lp => lp.employeeId === emp.id)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  });

  weekdays = [
    { name: 'Domingo', value: 0 },
    { name: 'Segunda-feira', value: 1 },
    { name: 'Terça-feira', value: 2 },
    { name: 'Quarta-feira', value: 3 },
    { name: 'Quinta-feira', value: 4 },
    { name: 'Sexta-feira', value: 5 },
    { name: 'Sábado', value: 6 },
  ];

  constructor() {
    // Set default period when periods load
    const allPeriods = this.storageService.periods();
    if(allPeriods.length > 0) {
      this.workPeriodId.set(allPeriods[0].id);
    }
  }

  private getNextDateForDayOfWeek(dayOfWeek: number): Date {
    const today = new Date();
    const resultDate = new Date(today.getTime());
    resultDate.setDate(today.getDate() + (dayOfWeek + 7 - today.getDay()) % 7);
     if (resultDate < today) { // if it's today but passed, go to next week
      resultDate.setDate(resultDate.getDate() + 7);
    }
    return resultDate;
  }

  private formatDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }


  getWeekdayName(dayValue: number): string {
    return this.weekdays.find(d => d.value === dayValue)?.name ?? '';
  }

  getPeriodById(id: string | undefined): Period | undefined {
    if (!id) return undefined;
    return this.periods().find(p => p.id === id);
  }

  formatDateForDisplay(dateString: string | undefined): string {
    if (!dateString) return '';
    const [year, month, day] = dateString.split('-');
    return `${day}/${month}/${year}`;
  }

  onClose() {
    this.close.emit();
  }

  addRecurringWork() {
    const emp = this.employee();
    const periodId = this.workPeriodId();
    if (!emp || !periodId) return;

    const startDate = this.formatDateKey(this.getNextDateForDayOfWeek(this.workDayOfWeek()));
    const endDate = this.workEndDate() ? this.workEndDate() : undefined;
    this.storageService.addRecurringAssignment(emp.id, 'WORK', this.workDayOfWeek(), startDate, periodId, endDate);
    this.workEndDate.set('');
  }

  addLeavePeriod() {
    const emp = this.employee();
    if (!emp) return;
    this.storageService.addLeavePeriod(
        emp.id,
        this.leaveStartDate(),
        this.leaveEndDate(),
        this.leaveReason()
    );
    // Reset form
    this.leaveReason.set('Férias');
    this.leaveStartDate.set('');
    this.leaveEndDate.set('');
  }

  deleteLeavePeriod(id: string) {
    this.storageService.deleteLeavePeriod(id);
  }

  deleteRecurringAssignment(id: string) {
    this.storageService.deleteRecurringAssignment(id);
  }
  
  // --- Edit Modal Logic ---
  openEditModal(assignment: RecurringAssignment) {
    this.editingRA.set(assignment);
    this.editDayOfWeek.set(assignment.dayOfWeek);
    this.editPeriodId.set(assignment.periodId);
    this.editEndDate.set(assignment.endDate || '');
  }

  closeEditModal() {
    this.editingRA.set(null);
  }

  saveRecurringAssignment() {
    const currentRA = this.editingRA();
    if (!currentRA) return;

    const updatedRA: RecurringAssignment = {
      ...currentRA,
      dayOfWeek: this.editDayOfWeek(),
      periodId: this.editPeriodId(),
      endDate: this.editEndDate() ? this.editEndDate() : undefined,
    };
    
    this.storageService.updateRecurringAssignment(updatedRA);
    this.closeEditModal();
  }
}