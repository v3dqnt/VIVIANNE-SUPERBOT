/** Where the assistant keeps things on the phone. A write replaces the whole file or nothing. */
export type Disk = {
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
};
