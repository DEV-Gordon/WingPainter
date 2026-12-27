/** Only in some browsers, and not in the types yet. */
interface Window {
  showDirectoryPicker?(options?: { id: string; mode: 'read' }): Promise<FileSystemDirectoryHandle>;
}
interface DataTransferItem {
  getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}
interface FileSystemHandle {
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>;
}
