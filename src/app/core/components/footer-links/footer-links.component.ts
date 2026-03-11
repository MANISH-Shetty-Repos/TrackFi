import { Component } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

@Component({
  selector: 'app-footer-links',
  imports: [MatIcon, MatIconButton],
  templateUrl: './footer-links.component.html',
  styleUrl: './footer-links.component.scss',
})
export class FooterLinksComponent {
  navigateToCorrectLink(type: 'linkedin' | 'github' | 'sourceCode'): void {
    const urls = {
      linkedin: 'https://linkedin.com/',
      github: 'https://github.com/',
      sourceCode: 'https://github.com/yourusername/my-expense-app',
    };

    window.open(urls[type], '_blank');
  }
}
