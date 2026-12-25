import { Pipe, type PipeTransform } from '@angular/core';
import { say } from './language';

/** `{{ 'Layers' | t }}`. Not pure, because the language can change with the same text. */
@Pipe({ name: 't', pure: false })
export class T implements PipeTransform {
  transform(text: string, ...values: readonly unknown[]): string {
    return say(text, ...values);
  }
}
