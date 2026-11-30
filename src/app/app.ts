import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { LanguageMenu } from './ui/language-menu/language-menu';
import { LoadingBar } from './ui/loading-bar/loading-bar';
import { ThemeToggle } from './ui/theme-toggle/theme-toggle';

@Component({
  selector: 'dulo-root',
  imports: [RouterOutlet, LanguageMenu, LoadingBar, ThemeToggle],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  /**
   * The controls wait for the first page, so they don't show alone while the guards decide where
   * to go, nor before the setup intro covers the page. A guard's redirect cancels a navigation
   * and starts another, so only the end of one (or an error) counts.
   */
  protected readonly started = toSignal(
    inject(Router).events.pipe(
      filter((event) => event instanceof NavigationEnd || event instanceof NavigationError),
      take(1),
      map(() => true),
    ),
    { initialValue: false },
  );
}
