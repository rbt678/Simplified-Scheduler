import { Component, ChangeDetectionStrategy, inject, signal, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageService } from '../../services/storage.service';

@Component({
  selector: 'app-period-manager',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './period-manager.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeriodManagerComponent {
  storageService = inject(StorageService);
  periods = this.storageService.periods;
  
  isOpen = input.required<boolean>();
  close = output<void>();
  requestConfirmation = output<{ message: string, onConfirm: () => void }>();

  newPeriodName = signal('');

  addPeriod() {
    this.storageService.addPeriod(this.newPeriodName());
    this.newPeriodName.set('');
  }

  deletePeriod(id: string) {
    this.requestConfirmation.emit({
      message: 'Tem certeza que deseja excluir este turno? Todos os agendamentos para este turno serão removidos.',
      onConfirm: () => this.storageService.deletePeriod(id)
    });
  }

  onClose() {
    this.close.emit();
  }
}
