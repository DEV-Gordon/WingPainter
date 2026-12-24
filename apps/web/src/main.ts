import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { App } from './app/app';
import { PlatformCatalog, StaticPlatformCatalog } from './app/catalogue/platform-catalog';
import { DexieProjectStore } from './app/projects/dexie-store';
import { ProjectStore } from './app/projects/project-store';
import { routes } from './app/routes';

bootstrapApplication(App, {
  providers: [
    provideBrowserGlobalErrorListeners(),
    /* Addresses after #, so that any static host serves them. */
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    { provide: PlatformCatalog, useClass: StaticPlatformCatalog },
    { provide: ProjectStore, useClass: DexieProjectStore },
  ],
}).catch((error: unknown) => console.error(error));
