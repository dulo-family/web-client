import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoadingBar } from './ui/loading-bar/loading-bar';

@Component({
  selector: 'dulo-root',
  imports: [RouterOutlet, LoadingBar],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
