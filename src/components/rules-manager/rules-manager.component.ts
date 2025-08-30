import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StorageService } from '../../services/storage.service';
import { Rule } from '../../models/app-data.model';

@Component({
  selector: 'app-rules-manager',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './rules-manager.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RulesManagerComponent {
  storageService = inject(StorageService);
  rules = this.storageService.rules;
  
  isOpen = input.required<boolean>();
  close = output<void>();

  onClose() {
    this.close.emit();
  }

  updateRule(rule: Rule, event: Event) {
    const isChecked = (event.target as HTMLInputElement).checked;
    this.storageService.updateRule(rule.id, isChecked);
  }
}
