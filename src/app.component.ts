import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { SchedulerComponent } from './components/scheduler/scheduler.component';
import { EmployeeManagerComponent } from './components/employee-manager/employee-manager.component';
import { PeriodManagerComponent } from './components/period-manager/period-manager.component';
import { RulesManagerComponent } from './components/rules-manager/rules-manager.component';
import { ConfirmationModalComponent } from './components/confirmation-modal/confirmation-modal.component';
import { EmployeeScheduleManagerComponent } from './components/employee-schedule-manager/employee-schedule-manager.component';
import { Employee } from './models/app-data.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    SchedulerComponent, 
    EmployeeManagerComponent, 
    PeriodManagerComponent, 
    RulesManagerComponent,
    ConfirmationModalComponent,
    EmployeeScheduleManagerComponent
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  isEmployeeManagerOpen = signal(false);
  isPeriodManagerOpen = signal(false);
  isRulesManagerOpen = signal(false);
  isEmployeeScheduleManagerOpen = signal(false);
  selectedEmployeeForSchedule = signal<Employee | null>(null);

  // State for the confirmation modal
  isConfirmationModalOpen = signal(false);
  confirmationMessage = signal('');
  private confirmationAction: (() => void) | null = null;

  openEmployeeManager() {
    this.isEmployeeManagerOpen.set(true);
  }

  openPeriodManager() {
    this.isPeriodManagerOpen.set(true);
  }

  openRulesManager() {
    this.isRulesManagerOpen.set(true);
  }

  handleManageEmployeeSchedule(event: { employee: Employee }) {
    this.selectedEmployeeForSchedule.set(event.employee);
    this.isEmployeeScheduleManagerOpen.set(true);
  }

  closeEmployeeScheduleManager() {
    this.isEmployeeScheduleManagerOpen.set(false);
    this.selectedEmployeeForSchedule.set(null);
  }

  handleConfirmationRequest({ message, onConfirm }: { message: string, onConfirm: () => void }) {
    this.confirmationMessage.set(message);
    this.confirmationAction = onConfirm;
    this.isConfirmationModalOpen.set(true);
  }

  onConfirm() {
    this.confirmationAction?.();
    this.closeConfirmationModal();
  }

  onCancelConfirmation() {
    this.closeConfirmationModal();
  }

  private closeConfirmationModal() {
    this.isConfirmationModalOpen.set(false);
    this.confirmationMessage.set('');
    this.confirmationAction = null;
  }
}
