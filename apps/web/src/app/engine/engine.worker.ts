import { serveEngine } from '@wingpainter/engine';

const scope = self as unknown as DedicatedWorkerGlobalScope;

serveEngine(
  {
    send: (message, transfer = []) => scope.postMessage(message, { transfer }),
    listen: (receive) => scope.addEventListener('message', (event) => receive(event.data)),
  },
  () => new Promise((resolve) => setTimeout(resolve)),
);
