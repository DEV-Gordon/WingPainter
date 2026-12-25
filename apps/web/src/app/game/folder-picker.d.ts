/** Only in some browsers, and not in the types yet. */
interface Window {
  showDirectoryPicker?(options?: { id: string; mode: 'read' }): Promise<FileSystemDirectoryHandle>;
}
interface FileSystemHandle {
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>;
}
