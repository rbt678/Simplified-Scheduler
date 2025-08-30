import { Component, ChangeDetectionStrategy, inject, signal, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageService } from '../../services/storage.service';
import { Employee } from '../../models/app-data.model';

@Component({
  selector: 'app-employee-manager',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './employee-manager.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeManagerComponent {
  storageService = inject(StorageService);
  employees = this.storageService.employees;
  
  isOpen = input.required<boolean>();
  close = output<void>();
  requestConfirmation = output<{ message: string, onConfirm: () => void }>();

  newEmployeeName = signal('');

  readonly colorPairs = [
    { bg: '#A7F3D0', text: '#047857' }, // green
    { bg: '#BAE6FD', text: '#0369A1' }, // sky
    { bg: '#E9D5FF', text: '#6B21A8' }, // purple
    { bg: '#FEF08A', text: '#854D0E' }, // yellow
    { bg: '#FECDD3', text: '#9F1239' }, // rose
    { bg: '#FBCFE8', text: '#9D2667' }, // pink
    { bg: '#DDD6FE', text: '#5B21B6' }, // violet
    { bg: '#D1FAE5', text: '#065F46' }, // emerald
  ];

  addEmployee() {
    this.storageService.addEmployee(this.newEmployeeName());
    this.newEmployeeName.set('');
  }

  deleteEmployee(id: string) {
    this.requestConfirmation.emit({
      message: 'Tem certeza que deseja excluir este funcionário? Todos os seus agendamentos serão removidos.',
      onConfirm: () => this.storageService.deleteEmployee(id)
    });
  }

  changeEmployeeColor(employee: Employee, colorPair: { bg: string; text: string }) {
    const updatedEmployee: Employee = {
      ...employee,
      color: colorPair.bg,
      textColor: colorPair.text,
    };
    this.storageService.updateEmployee(updatedEmployee);
  }

  onClose() {
    this.close.emit();
  }
}
